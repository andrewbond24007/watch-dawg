// Freshness: does each figure still look current, given how often its publisher puts out a new one?
//
// "A source answered" (status.sources) is not the same as "the figure is up to date": a source can answer
// happily with last month's number long after this month's was due. So every series gets an expected rhythm,
// and anything past it is marked late, shown with an "overdue" tag in the app and listed under Health → sources.
//
// Two kinds of rule:
//  - age: the figure's period (or trade date) is older than a publisher would normally leave it
//    (calendar days, or weekdays for daily market data);
//  - release: the data names its next release time (`next`), that time has passed, and no new figure has
//    turned up since. That needs memory of when each figure last changed, kept in status.json as `track`.
//
// `at` is the publisher's usual time of day (and time zone): while a figure is due or overdue, the release
// watcher checks for it every few minutes around that time each weekday until it appears.

const DAY = 864e5;
const LON = 'Europe/London', NY = 'America/New_York';

// health metrics: default rhythm by frequency, with publisher-specific lags on top
const H_FREQ = { D: { bd: 3 }, W: { max: 10 }, M: { max: 80 }, Q: { max: 250 }, H: { max: 240 } };
const H_RULES = {
  us_rate: { max: 9 } /* Thursdays: watched through Freddie Mac's `next` time */, off_occ: { max: 12 },
  us_hpi: { max: 125, at: ['09:00', NY] },
  uk_hpi: { max: 115, at: ['09:30', LON] }, uk_yield: { max: 115 }, ni_yield: { max: 150 }, ni_rent: { max: 150 },
  uk_rent: { max: 85, at: ['07:00', LON] },
  uk_tx: { max: 95, at: ['09:30', LON] }, ni_tx: { max: 95, at: ['09:30', LON] },
  uk_2y: { max: 100, at: ['09:30', LON] }, uk_appr: { max: 100, at: ['09:30', LON] },
  ie_rate: { max: 100, at: ['09:00', LON] }, ea_rate: { max: 100, at: ['09:00', LON] },
  ie_hpi: { max: 110, at: ['11:00', LON] }, ie_tx: { max: 110, at: ['11:00', LON] },
  off_dq: { max: 70 },
  us_dq: { max: 250 }, us_cre_dq: { max: 250 }, us_cre_px: { max: 290 }, es_hpi: { max: 290 }, pt_hpi: { max: 290 }, it_hpi: { max: 290 }, gr_hpi: { max: 290 },
};
const R_RULES = { // rates.json items (yields daily; the rest also carry `next`)
  yields: { bd: 3 }, mortgages: { max: 100 }, inflation: { max: 75 },
};
const R_AT = { us30m: ['12:00', NY], us15m: ['12:00', NY], IUMBV34: ['09:30', LON], IUMBV42: ['09:30', LON] };

// weekdays missing: after `ymd` and before today (today's figure can't be in yet; weekends don't count)
export function weekdaysSince(ymd, now) {
  let n = 0;
  const end = Math.floor(now / DAY) * DAY;
  for (let t = Date.parse(ymd.slice(0, 10) + 'T12:00:00Z') + DAY; t < end; t += DAY) { const w = new Date(t).getUTCDay(); if (w && w < 6) n++; }
  return n;
}
const dateOnly = (d) => String(d || '').slice(0, 10);
const fmt = (t) => new Date(t).toISOString().slice(0, 10);

// every series the app shows, with its date and rule
export function series(files) {
  const out = [];
  const add = (key, name, tab, date, rule, extra = {}) => { if (date) out.push({ key, name, tab, date: dateOnly(date), ...rule, ...extra }); };
  for (const s of files.health?.sections || []) for (const r of s.regions || []) for (const m of r.metrics || []) {
    if (!m || m.hidden || !m.date) continue;
    const rule = { ...(H_FREQ[m.freq] || H_FREQ.M), ...(H_RULES[m.id] || {}) };
    add('h:' + m.id, `${r.name}: ${m.short || m.label}`, s.id === 'ai' ? 'AI bubble' : s.title || 'Health', m.date, rule, { src: m.src });
  }
  const R = files.rates || {};
  for (const [grp, rule] of Object.entries(R_RULES)) for (const x of R[grp] || []) {
    add(`r:${grp}:${x.id}`, x.name || x.label || x.id, 'Macro', x.date, { ...rule, ...(R_AT[x.id] ? { at: R_AT[x.id] } : {}) }, { next: x.next || null, src: x.src });
  }
  for (const [id, n] of Object.entries(files.cds?.names || {})) {
    const last = (n.daily || []).at(-1);
    // a traded level more than twice or under half a level reported in the news in the last two weeks is a misreading
    const news = (n.points || []).filter((p) => p.bp && Math.abs(Date.parse(p.date) - Date.parse(last?.[0] || 0)) <= 14 * DAY).at(-1);
    const off = last && news && (last[1] > news.bp * 2 || last[1] < news.bp / 2) ? `reads ${Math.round(last[1])} bp; the news put it at ${Math.round(news.bp)} bp on ${news.date}` : null;
    if (last) add('cds:' + id, `CDS: ${n.label || id}`, 'AI bubble', last[0], { bd: 2, note: 'no 5-year trades reported', ...(off ? { off } : {}) });
  }
  const eia = files.eia?.rows?.[0]; if (eia) add('eia', 'US crude inventories (EIA)', 'News', eia.period, { max: 13, at: ['10:30', NY] });
  const rh = files.radar?.history?.at(-1); if (rh) add('radar', 'Recession radar', 'Macro', rh[0], { bd: 4 });
  if (files.liquidity?.date) add('liquidity', 'Liquidity tracker (Fed balance sheet)', 'Macro', files.liquidity.date, { max: 10, at: ['16:30', NY] });
  if (files.stablecoins?.date) add('stablecoins', 'Stablecoin supply', 'Macro', files.stablecoins.date, { max: 3 });
  if (files.capex?.latest) {
    const [y, q] = files.capex.latest.split('-Q').map(Number), end = Date.UTC(y, q * 3, 0); // last day of that quarter
    add('capex', 'Big tech AI spending', 'AI bubble', files.capex.latest, { dueAt: end + 142 * DAY }); // the next quarter's filings, about 50 days after it ends
  }
  if (files.earnings?.updated) add('earnings', 'Earnings dates', 'News', files.earnings.updated, { max: 2 });
  return out;
}

// state of one series: ok | due (expected about now) | late (overdue), plus when it became late
export function judge(s, track, now) {
  const t = track || {};
  if (s.off) return { state: 'late', since: null, why: s.off };
  // a release time named by the data has passed, and nothing new has appeared since
  if (t.rel && Date.parse(t.rel) <= now && !(Date.parse(t.at) >= Date.parse(t.rel))) {
    const grace = 3 * 3600e3, rel = Date.parse(t.rel);
    return now - rel > grace ? { state: 'late', since: new Date(rel + grace).toISOString(), why: `due ${fmt(rel)}` } : { state: 'due', why: 'released, waiting for it' };
  }
  if (s.dueAt) return now > s.dueAt ? { state: 'late', since: new Date(s.dueAt).toISOString(), why: 'next quarter overdue' } : { state: 'ok' };
  if (s.bd != null) {
    const n = weekdaysSince(s.date, now);
    return n > s.bd ? { state: 'late', since: null, why: `${n} weekdays without an update` } : n === s.bd ? { state: 'due' } : { state: 'ok' };
  }
  if (s.max != null) {
    const age = (now - Date.parse(s.date)) / DAY, lateAt = Date.parse(s.date) + s.max * DAY;
    const dueFrom = s.max - (s.max >= 60 ? 10 : s.max >= 9 ? 3 : 1); // the stretch when the next one is expected
    return age > s.max ? { state: 'late', since: new Date(lateAt).toISOString(), why: 'next figure overdue' } : age > dueFrom ? { state: 'due' } : { state: 'ok' };
  }
  return { state: 'ok' };
}

// update the per-series memory (when each figure last changed, and any release it is waiting on)
export function updateTrack(prev = {}, list, now) {
  const track = {};
  for (const s of list) {
    const p = prev[s.key];
    let t;
    if (!p) t = { d: s.date, at: new Date(Math.min(now, (Date.parse(s.date) || now) + DAY)).toISOString() }; // first sight: assume it is recent news
    else if (p.d === s.date) t = { ...p };
    else { t = { d: s.date, at: new Date(now).toISOString() }; if (p.rel && Date.parse(p.rel) > now) t.rel = p.rel; } // a new figure: any awaited release is met
    if (s.next) {
      const passed = t.rel && Date.parse(t.rel) <= now && !(Date.parse(t.at) >= Date.parse(t.rel));
      if (!passed) t.rel = s.next; // keep waiting on a release that has passed but hasn't shown up
    }
    track[s.key] = t;
  }
  return track;
}

// everything at once: returns { track, fresh } for status.json
export function freshness(files, prevTrack, now = Date.now()) {
  const list = series(files);
  const track = updateTrack(prevTrack, list, now);
  const fresh = {};
  for (const s of list) {
    const j = judge(s, track[s.key], now);
    fresh[s.key] = { name: s.name, tab: s.tab, date: s.date, state: j.state, ...(j.since ? { since: j.since } : {}), ...(j.why ? { why: s.note && j.state === 'late' && !s.off ? s.note : j.why } : {}), ...(s.at ? { at: s.at } : {}) };
  }
  return { track, fresh };
}
