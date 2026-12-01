// Release watcher: runs after each scheduled full refresh (GitHub Actions) and keeps the figures current
// until the next run takes over.
//  - quick pass (rates, odds, news, today's CDS trades) every 10 minutes;
//  - around each publication time in lib/releases.mjs, a targeted pass of just the job that fetches it,
//    every 2-5 minutes, until the new figure shows up (compared before and after) or the window closes;
//  - the run normally ends 50 minutes after it started, but stays on (up to ~2h45) while a release is due in
//    the next 90 minutes, because GitHub may not start the next run in time.
// Each pass is scripts/pass.sh (refresh, then commit to the data branch). watch.json tells the app (Health →
// sources) what is being watched.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { windows } from '../lib/releases.mjs';
import { FOMC, MPC, ECBM, US_CPI, EA_HICP } from '../netlify/functions/rates.mjs';
import { SCHEDULE, HEALTH } from '../netlify/functions/calendar.mjs';

const MIN = 60e3;
const dir = process.argv[2] || 'data-branch';
const read = (f, d = null) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return d; } };
const START = (+process.env.JOB_START || Date.now() / 1000) * 1000;
const BASE_END = START + (+process.env.WATCH_BASE_MIN || 50) * MIN;
const HARD_END = START + (+process.env.WATCH_MAX_MIN || 165) * MIN;
const QUICK = 10 * MIN, AHEAD = 90 * MIN;
const lists = { FOMC, MPC, ECBM, US_CPI, EA_HICP, SCHEDULE, HEALTH };
const hhmm = (t) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });

// a fingerprint of the figures a window is waiting for: when it changes, the release has been picked up
export function sigOf(spec, rd = read) {
  if (!spec) return null;
  return spec.split(';').map((p) => {
    if (p.startsWith('h:')) {
      const ids = p.slice(2).split(','), out = [];
      for (const s of rd('health.json', {}).sections || []) for (const r of s.regions || []) for (const m of r.metrics || []) if (m && ids.includes(m.id)) out.push([m.id, m.date, m.value]);
      return JSON.stringify(out);
    }
    if (p.startsWith('r:')) {
      const [, grp, ids] = p.split(':');
      return JSON.stringify((rd('rates.json', {})[grp] || []).filter((x) => ids.split(',').includes(x.id)).map((x) => [x.id, x.date, x.value, x.lo, x.hi]));
    }
    if (p === 'radar') return JSON.stringify((rd('radar.json', {}).signals || []).map((x) => [x.id, x.date, x.value]));
    if (p === 'liq') return String(rd('liquidity.json', {}).date);
    if (p === 'eia') return String(rd('eia.json', {}).rows?.[0]?.period);
    return '';
  }).join('|');
}

function pass(env, label) {
  const t = Date.now();
  const r = spawnSync('bash', ['scripts/pass.sh', label], { env: { ...process.env, FAST: '', ONLY: '', NOSCORE: '', BLS_FORCE: '', ...env }, stdio: 'inherit', timeout: 15 * MIN });
  console.log(`[watch] pass${label} finished in ${Math.round((Date.now() - t) / 1000)}s (exit ${r.status})`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (import.meta.url === `file://${process.argv[1]}`) {
  const st = new Map(); // window id -> { sig0, last, done }
  let lastQuick = Date.now();
  for (;;) {
    const now = Date.now();
    const ctx = { lists, rates: read('rates.json', {}), fresh: read('status.json', {})?.fresh || {} };
    const wins = windows(now - 60 * MIN, now + 3 * 60 * MIN, ctx);
    const open = (w) => !st.get(w.id)?.done;
    // tell the app what's being watched
    const active = wins.filter((w) => w.from <= now && now < w.to && open(w));
    fs.writeFileSync(path.join(dir, 'watch.json'), JSON.stringify({ at: new Date(now).toISOString(), until: new Date(Math.min(HARD_END, Math.max(BASE_END, ...wins.filter(open).filter((w) => w.from <= now + AHEAD).map((w) => w.to)))).toISOString(),
      active: active.filter((w) => !w.once).map((w) => ({ name: w.name, at: new Date(w.at).toISOString(), to: new Date(w.to).toISOString() })),
      next: windows(now, now + 48 * 60 * MIN, ctx).filter((w) => w.from > now && !w.once).slice(0, 5).map((w) => ({ name: w.name, at: new Date(w.at).toISOString() })),
      got: [...st.entries()].filter(([, v]) => v.got).map(([, v]) => v.got).slice(-5) }));
    const due = active.filter((w) => now - (st.get(w.id)?.last || 0) >= w.every - 20e3);
    if (due.length) {
      for (const w of due) if (!st.has(w.id)) st.set(w.id, { sig0: sigOf(w.sig), last: 0 });
      const jobs = [...new Set(due.flatMap((w) => w.jobs))];
      const env = { ONLY: jobs.join(','), NOSCORE: '1', ...(due.some((w) => /uscpi/.test(w.sig || '')) ? { BLS_FORCE: '1' } : {}) };
      console.log(`[watch] ${hhmm(now)} release check: ${due.map((w) => w.name).join(' · ')} → ${jobs.join(', ')}`);
      pass(env, ` (release: ${due.map((w) => w.name).join(', ').slice(0, 80)})`);
      for (const w of due) {
        const s = st.get(w.id); s.last = Date.now();
        if (w.once) { s.done = true; continue; }
        const sig = sigOf(w.sig);
        if (w.sig && sig !== s.sig0) { s.done = true; s.got = { name: w.name, at: new Date().toISOString(), after: Math.max(0, Math.round((Date.now() - w.at) / MIN)) }; console.log(`[watch] picked up ${w.name}, ${s.got.after} min after release`); }
      }
    } else if (now - lastQuick >= QUICK) {
      pass({ FAST: '1' }, ' (quick)'); lastQuick = Date.now();
    }
    const t = Date.now();
    if (t >= HARD_END) { console.log('[watch] time limit reached'); break; }
    if (t >= BASE_END && !wins.some((w) => open(w) && w.to > t && w.from <= t + AHEAD)) { console.log('[watch] nothing due soon; the next scheduled run takes over'); break; }
    // sleep until the next thing to do
    const nextPoll = Math.min(...wins.filter((w) => open(w) && w.to > t).map((w) => Math.max(w.from, (st.get(w.id)?.last || 0) + w.every)), lastQuick + QUICK);
    await sleep(Math.max(15e3, Math.min(nextPoll - t, 5 * MIN)));
  }
}
