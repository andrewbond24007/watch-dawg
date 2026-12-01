// Release-aware schedule: when each figure the app shows is published, and which refresh job picks it up.
//
// The regular refresh runs on GitHub's scheduler, which starts runs every 75-90 minutes in practice, so a
// figure published at 9:30 could take well over an hour to appear. Instead, the release watcher
// (scripts/watch.mjs) asks windows() what is due, and around each publication time it runs just the job that
// fetches it, every 2-5 minutes, until the new figure shows up (or the window closes).
//
// Three sources of release times:
//  1. exact dates typed in elsewhere (Fed/BoE/ECB meetings, US CPI, euro flash inflation, housing calendar,
//     US data calendar) and `next` times named in the data itself (Freddie Mac, UK CPI);
//  2. fixed weekly slots (jobless claims and the Fed's balance sheet on Thursdays, EIA crude on Wednesdays);
//  3. anything the freshness check says is due or overdue that has a usual time of day (HMRC, CSO, ECB
//     mortgage rates, Land Registry...): checked at that time every weekday until it turns up.
//
// Each window: { id, name, at, from, to, every, jobs, sig, once }. `sig` names what to compare before and
// after (see sigOf in scripts/watch.mjs); `once` windows run a single pass (used to refresh the AI notes a
// few minutes after a big release).

const MIN = 60e3, DAY = 864e5;
export const NY = 'America/New_York', LON = 'Europe/London';

// offset of a time zone at an instant (ms to add to UTC to get local wall time)
function tzOffset(t, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000;
}
// wall-clock time in a zone -> instant
export function zoned(ymd, hm, tz) {
  const guess = Date.parse(`${ymd}T${hm}:00Z`);
  return guess - tzOffset(guess - tzOffset(guess, tz), tz);
}
// local date (YYYY-MM-DD) and weekday of an instant in a zone
export function localDay(t, tz) {
  const ymd = new Date(t + tzOffset(t, tz)).toISOString().slice(0, 10);
  return { ymd, dow: new Date(ymd + 'T12:00:00Z').getUTCDay() };
}
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);

// what each housing-calendar entry changes (entries not listed only feed the calendar)
const HEALTH_MAP = [
  [/mortgage approvals/i, ['health', 'rates'], 'h:uk_appr,uk_2y'],
  [/UK house price index/i, ['health'], 'h:uk_hpi,uk_yield,ni_yield'],
];
// US data calendar: the jobs report moves the recession radar (unemployment, Sahm rule); every big release
// gets the AI notes rewritten shortly after
const SCHED_MAP = [[/non-farm payrolls/i, ['radar'], 'radar']];

function mk(name, at, o) {
  const from = at + (o.lead ?? -2) * MIN, to = at + (o.span ?? 30) * MIN;
  return { id: `${o.key || name}@${new Date(at).toISOString()}`, name, at, from, to, every: (o.every ?? 3) * MIN, jobs: o.jobs, sig: o.sig || null, once: !!o.once };
}
const aiAfter = (name, at) => mk(`AI notes after ${name}`, at + 12 * MIN, { key: 'ai:' + name, lead: 0, span: 30, jobs: ['ai'], once: true });

// all windows that overlap [t0, t1]
export function windows(t0, t1, ctx = {}) {
  const L = ctx.lists || {}, out = [];
  const keep = (w) => { if (w.to >= t0 && w.from <= t1) out.push(w); };
  const iso = (d) => Date.parse(d);
  // 1. exact dates
  for (const d of L.FOMC || []) { const at = iso(d); keep(mk('Fed rate decision', at, { jobs: ['rates'], sig: 'r:banks:fed', every: 2, span: 25 })); keep(aiAfter('Fed decision', at)); }
  for (const d of L.MPC || []) { const at = iso(d); keep(mk('Bank of England rate decision', at, { jobs: ['rates'], sig: 'r:banks:boe', every: 2, span: 25 })); keep(aiAfter('BoE decision', at)); }
  for (const d of L.ECBM || []) { const at = iso(d); keep(mk('ECB rate decision', at, { jobs: ['rates'], sig: 'r:banks:ecb', every: 2, span: 25 })); keep(aiAfter('ECB decision', at)); }
  for (const d of L.US_CPI || []) { const at = iso(d); keep(mk('US CPI inflation', at, { jobs: ['rates'], sig: 'r:inflation:uscpi,uscore', every: 2, lead: -1, span: 30 })); keep(aiAfter('US CPI', at)); }
  for (const d of L.EA_HICP || []) { const at = iso(d); keep(mk('Euro-area flash inflation', at, { jobs: ['rates'], sig: 'r:inflation:eahicp', every: 3, lead: 0, span: 60 })); }
  const short = (t) => t.replace(/\s*\(.*\)$/, '');
  for (const e of L.HEALTH || []) {
    const m = HEALTH_MAP.find(([rx]) => rx.test(e.title)); if (!m) continue;
    keep(mk(short(e.title), iso(e.date), { jobs: m[1], sig: m[2], every: 3, span: 40 }));
  }
  for (const e of L.SCHEDULE || []) {
    const at = iso(e.date), m = SCHED_MAP.find(([rx]) => rx.test(e.title));
    if (m) keep(mk(short(e.title), at, { jobs: m[1], sig: m[2], every: 5, lead: 5, span: 75 }));
    if (e.key) keep(aiAfter(short(e.title), at));
  }
  // `next` times named in the data (Freddie Mac's weekly rate, UK CPI)
  const R = ctx.rates || {};
  for (const x of R.mortgages || []) if (x.id === 'us30m' && x.next) keep(mk('Freddie Mac mortgage rate', iso(x.next), { jobs: ['rates', 'health'], sig: 'r:mortgages:us30m', every: 3, span: 45 }));
  for (const x of R.inflation || []) if (x.id === 'ukcpi' && x.next) { const at = iso(x.next); keep(mk('UK CPI inflation', at, { jobs: ['rates'], sig: 'r:inflation:ukcpi', every: 2, lead: -1, span: 40 })); keep(aiAfter('UK CPI', at)); }
  // 2. fixed weekly slots, each local day in range
  const days = new Set();
  for (let t = t0 - DAY; t <= t1 + DAY; t += DAY) days.add(localDay(t, NY).ymd);
  for (const ymd of days) {
    const dow = new Date(ymd + 'T12:00:00Z').getUTCDay();
    if (dow === 4) keep(mk('US jobless claims', zoned(ymd, '08:30', NY), { key: 'claims', jobs: ['radar'], sig: 'radar', every: 5, lead: 3, span: 60 }));
    if (dow === 4) keep(mk('Fed balance sheet (H.4.1)', zoned(ymd, '16:30', NY), { key: 'h41', jobs: ['radar'], sig: 'liq', every: 5, lead: 0, span: 60 }));
    if (dow === 3) keep(mk('EIA crude inventories', zoned(ymd, '10:30', NY), { key: 'eia', jobs: ['eia'], sig: 'eia', every: 3, lead: 0, span: 45 }));
  }
  // 3. due or overdue figures with a usual publishing time: that time, every weekday, until they turn up
  const JOB = (k) => k.startsWith('h:') ? ['health'] : k.startsWith('r:') ? ['rates'] : k === 'eia' ? ['eia'] : k === 'liquidity' ? ['radar'] : null;
  const SIG = (k) => k === 'liquidity' ? 'liq' : k;
  const byTime = new Map();
  for (const [k, f] of Object.entries(ctx.fresh || {})) {
    if (!f.at || (f.state !== 'due' && f.state !== 'late') || !JOB(k)) continue;
    const [hm, tz] = f.at;
    for (let t = t0 - DAY; t <= t1 + DAY; t += DAY) {
      const { ymd, dow } = localDay(t, tz); if (!dow || dow === 6) continue;
      const at = zoned(ymd, hm, tz), id = `${hm}|${tz}|${ymd}`;
      const g = byTime.get(id) || { at, keys: [], names: [], jobs: new Set() };
      if (!g.keys.includes(k)) { g.keys.push(k); g.names.push(f.name); JOB(k).forEach((j) => g.jobs.add(j)); g.late ||= f.state === 'late'; }
      byTime.set(id, g);
    }
  }
  for (const g of byTime.values()) {
    // a single pass per job covers every figure at that time; compare them all
    const sig = g.keys.map(SIG).join(';');
    keep(mk(`${g.late ? 'Overdue' : 'Expected'}: ${g.names.slice(0, 3).join(', ')}${g.names.length > 3 ? ` +${g.names.length - 3}` : ''}`, g.at, { key: 'due:' + g.keys.join(','), jobs: [...g.jobs], sig, every: 3, span: 30 }));
  }
  // identical windows (same jobs, same time) from two sources are merged
  const seen = new Map();
  for (const w of out.sort((a, b) => a.from - b.from)) {
    const k = w.jobs.join(',') + '@' + w.at + (w.once ? 'once' : '');
    const o = seen.get(k);
    if (o) { o.name += ` · ${w.name}`; o.sig = [o.sig, w.sig].filter(Boolean).join(';'); o.to = Math.max(o.to, w.to); continue; }
    seen.set(k, w);
  }
  return [...seen.values()];
}
