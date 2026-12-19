// Scheduled refresh (GitHub Actions, every 30 minutes): builds the Health, map and nowcast data,
// extends the history and records which sources are working. Output goes to the `data` branch,
// which the app reads through /data/... so it opens instantly instead of waiting on live sources.
import fs from 'node:fs';
import path from 'node:path';
import health from '../netlify/functions/health.mjs';
import housemap from '../netlify/functions/housemap.mjs';
import nowcast from '../netlify/functions/nowcast.mjs';
import rates, { FOMC, MPC, ECBM, US_CPI, EA_HICP } from '../netlify/functions/rates.mjs';
import { SCHEDULE, HEALTH } from '../netlify/functions/calendar.mjs';
import news, { parseRss } from '../netlify/functions/news.mjs';
import { CDS_NAMES, extractCds, mergeCds } from '../lib/cds.mjs';
import { mergeArchive } from '../lib/newsarchive.mjs';
import { earnings } from '../lib/earnings.mjs';
import { fetchRadar } from '../lib/radar.mjs';
import { fetchLiquidity, yahooDaily } from '../lib/liquidity.mjs';
import { fetchStables } from '../lib/stables.mjs';
import { fetchCapex } from '../lib/capex.mjs';
import { fetchVol, VOL_SYMS } from '../lib/vol.mjs';
import { pickModel, generateAny, buildPrompt, hashOf } from '../lib/gemini.mjs';
import calendarFn from '../netlify/functions/calendar.mjs';
// everything the AI layer is allowed to talk about, compacted
const VOL_NAMES = { 'BTC-USD': 'Bitcoin', 'ETH-USD': 'Ethereum', 'SOL-USD': 'Solana', '^GSPC': 'S&P 500', '^NDX': 'Nasdaq 100', NVDA: 'Nvidia', ANT: 'Anthropic', TSLA: 'Tesla', AAPL: 'Apple', GOOGL: 'Alphabet', TSM: 'TSMC', 'GC=F': 'Gold', 'SI=F': 'Silver', 'PA=F': 'Palladium', 'PL=F': 'Platinum', 'HG=F': 'Copper' };
async function aiInputs(V) {
  const ldn = (d) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const markets = V ? VOL_SYMS.filter((s) => V.chg?.[s]).map((s) => ({ sym: s, name: VOL_NAMES[s], pct: V.chg[s].pct, price: V.chg[s].price, z: V.sd[s] ? +(Math.abs(V.chg[s].pct) / V.sd[s]).toFixed(1) : null })) : [];
  const unusual = markets.filter((m) => m.z != null && m.z >= 2 && Math.abs(m.pct) >= 0.5).map((m) => m.sym);
  const arch = read('news-archive.json', { items: [] }).items, seen = new Set(), headlines = [];
  const TOP = /^(Reuters|Bloomberg|Financial Times|CNBC|MarketWatch|financialjuice|marketfeed|WatcherGuru|ForexLive|CoinDesk|Kitco|BBC)$/;
  for (const p of arch) {
    if (Date.now() - Date.parse(p.time) > 14 * 3600e3) continue;
    const src = p.src && p.src !== 'news' ? p.src : p.source; if (!TOP.test(src || '')) continue;
    const t = String(p.text || '').split('\n')[0].replace(/\s+/g, ' ').trim().slice(0, 170), k = t.toLowerCase().slice(0, 60);
    if (t.length < 25 || seen.has(k)) continue; seen.add(k); headlines.push(`[${src}] ${t}`); if (headlines.length >= 70) break;
  }
  const R = read('rates.json', {}), rates = { banks: (R.banks || []).map((b) => ({ bank: b.name, rate: b.lo != null ? `${b.lo}-${b.hi}%` : b.value + '%', next: b.next ? ldn(b.next) : null, odds: b.poly?.[0] ? { hike: b.poly[0].hike, hold: b.poly[0].hold, cut: b.poly[0].cut } : null })),
    inflation: (R.inflation || []).map((i) => ({ name: i.name || i.id, value: i.value, month: i.date?.slice(0, 7), next: i.next ? ldn(i.next) : null })), yields: (R.yields || []).map((y) => ({ name: y.name || y.id, value: y.value })), mortgages: (R.mortgages || []).map((m) => ({ name: m.name || m.id, value: m.value })) };
  const rad = read('radar.json', null), liq = read('liquidity.json', null), stb = read('stablecoins.json', null);
  const risk = { radar: rad && { score: rad.score, label: rad.label, m3: rad.m3, signals: rad.signals.map((x) => ({ name: x.short, value: x.value, light: x.light })) }, liquidity: liq && { net_bn: liq.net, chg_3m_bn: liq.w13, trend: liq.trend }, stablecoins: stb && { total_bn: stb.total, chg_30d_bn: stb.d30, trend: stb.trend } };
  const H = read('health.json', { sections: [] }), sec = (id) => H.sections.find((x) => x.id === id);
  const cds = read('cds.json', { names: {} }), cap = read('capex.json', null);
  const ai = { shares: (sec('ai')?.regions || []).map((r) => r.why), capex: cap && { quarter: cap.latest, total_bn: cap.latestTotal, yoy_pct: cap.yoy, last12m_bn: cap.ttm },
    cds_bp: Object.fromEntries(Object.entries(cds.names).filter(([, v]) => v.daily?.length).map(([k, v]) => { const d = v.daily, l = d.at(-1), m = d.find((x) => Date.parse(x[0]) >= Date.parse(l[0]) - 31 * 864e5); return [v.label || k, { now: l[1], month_ago: m?.[1] }]; })) };
  const hs = sec('housing'), uk = hs?.regions.find((r) => r.id === 'uk');
  const housing = uk ? { summary: uk.why, figures: (uk.metrics || []).filter((m) => !m.hidden).map((m) => ({ name: m.label, value: m.value, unit: m.unit, date: m.date })) } : null;
  const M = read('news-mood.json', { days: {} }).days, td = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
  const mood = { today: M[td]?.s, yesterday: Object.entries(M).filter(([d]) => d < td).sort().at(-1)?.[1]?.s };
  let ev = [];
  try { ev = (await (await calendarFn()).json()).events || []; } catch (e) { /* no calendar this time */ }
  let acts = {};
  try { acts = await fetch(`${BASE}/.netlify/functions/actuals?r=ai${Math.floor(Date.now() / 36e5)}`, { signal: AbortSignal.timeout(30000) }).then((r) => r.json()); } catch (e) { /* optional */ }
  const now = Date.now();
  const releases = ev.filter((e) => Date.parse(e.date) < now && now - Date.parse(e.date) < 48 * 3600e3 && (e.actual || e.result || e.earn?.act != null)).map((e) => ({ title: e.title, when: ldn(e.date), actual: e.actual || e.result || (e.earn ? `EPS ${e.earn.act}` : ''), forecast: e.forecast || (e.earn?.est != null ? `EPS ${e.earn.est}` : ''), previous: e.previous || '' }));
  const official = Object.fromEntries(Object.entries(acts).filter(([k, v]) => v && typeof v === 'object' && v.p && v.v != null).map(([k, v]) => [k, `${v.v} (${v.p})`]));
  if (Object.keys(official).length) rates.latest_us_data = official; // background figures, not new releases
  const upcoming = ev.filter((e) => Date.parse(e.date) > now && Date.parse(e.date) - now < 7 * 864e5 && (e.key || e.earn || /crude/i.test(e.title))).slice(0, 14).map((e) => ({ title: e.title, when: ldn(e.date), forecast: e.forecast || '' }));
  return { now: ldn(now), markets, unusual, headlines, rates, risk, ai, housing, mood, releases, upcoming };
}
import { DEFAULT_KEY as TD_DEFAULT_KEY } from '../netlify/functions/td.mjs';
import { updateMood, dayMood, londonDay, calScore } from '../lib/sentiment.mjs';
// daily % change of the S&P 500 (by New York trading day) and bitcoin (by UTC day), keyed by date
async function marketMoves() {
  const out = {};
  for (const [k, sym] of [['spx', '^GSPC'], ['btc', 'BTC-USD']]) {
    const j = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=6mo&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) }).then((r) => r.json());
    const r = j.chart.result[0], ts = r.timestamp, c = r.indicators.quote[0].close, tz = k === 'spx' ? 'America/New_York' : 'UTC';
    let prev = null;
    ts.forEach((t, i) => { if (c[i] == null) return; const d = new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: tz }); if (prev != null) (out[d] ||= {})[k] = +((c[i] / prev - 1) * 100).toFixed(2); prev = c[i]; });
  }
  return out;
}
// days before the archive began: score each from that day's market headlines on Google News (a few days per run)
async function backfillMood(mood) {
  const todo = [];
  for (let i = 1; i <= 120 && todo.length < 40; i++) { const d = londonDay(new Date(Date.now() - i * 864e5).toISOString()); if (!mood.days[d]) todo.push(d); }
  for (const d of todo) {
    const next = new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10), items = [];
    for (const q of ['stocks OR "stock market" OR "Wall Street"', 'bitcoin OR crypto OR markets OR Fed']) {
      try {
        const x = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(`${q} after:${d} before:${next}`)}&hl=en-US&gl=US&ceid=US:en`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) }).then((r) => r.text());
        for (const p of parseRss(x, 'Google News')) if (londonDay(p.time) === d) items.push(p);
      } catch (e) { /* try again next run */ }
      await new Promise((r) => setTimeout(r, 300));
    }
    if (items.length >= 15) mood.days[d] = { ...dayMood(items), src: 'search' };
  }
}
import { DTCC_NAMES, dtccUrl, parseCsv, printsFrom, buildDaily } from '../lib/dtcc.mjs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
// one day's DTCC credit trades, only the rows naming a tracked company (the files hold every credit swap)
const DTCC_RX = /oracle|coreweave|meta platforms|amazon|microsoft|alphabet|google|broadcom|nvidia|advanced micro|space exploration|6EC42L|239FAV|0C27GT|1C248K|6D76CM|0C5448/i;
async function dtccDay(ymd) {
  const r = await fetch(dtccUrl(ymd), { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(60000) });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.slice(0, 2).toString() !== 'PK') return null;
  const f = path.join(os.tmpdir(), `dtcc-${ymd}.zip`); fs.writeFileSync(f, buf);
  try {
    const text = execFileSync('unzip', ['-p', f], { maxBuffer: 1 << 30 }).toString();
    const lines = text.split('\n'); const keep = [lines[0], ...lines.slice(1).filter((l) => DTCC_RX.test(l))];
    return parseCsv(keep.join('\n'));
  } finally { fs.rmSync(f, { force: true }); }
}
import { appendHistory, mergeHistory, updateStatus, keepMissing, SOURCE_NAMES } from '../lib/history.mjs';
import { freshness } from '../lib/freshness.mjs';
import { fcClient } from '../lib/firecrawl.mjs';

const dir = process.argv[2] || 'data-branch';
fs.mkdirSync(dir, { recursive: true });
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return d; } };
const write = (f, o) => fs.writeFileSync(path.join(dir, f), JSON.stringify(o));
// Sources are fetched by the live app on Vercel (some, like Land Registry, refuse GitHub's servers);
// if Vercel can't be reached the same code runs here instead.
const BASE = process.env.APP_URL || 'https://watch-dawg.andrewbond24007.workers.dev';
// Everything is built here on GitHub (free, no limit for a public repo). Asking the app's Vercel functions to build
// it instead used up Vercel's free 4 hours of CPU a month (health alone took ~11 s a time) and paused the app on
// 19 Dec 2026. REMOTE_FIRST=1 brings the old behaviour back for a test.
const call = async (fn, url, remotePath) => {
  if (remotePath && process.env.REMOTE_FIRST === '1') {
    try {
      // news is shared through the edge cache (it calls Google, which throttles repeat callers); the rest are fetched fresh
      const bust = /functions\/news/.test(remotePath) ? '' : `${remotePath.includes('?') ? '&' : '?'}t=${Date.now()}`;
      const r = await fetch(`${BASE}${remotePath}${bust}`, { signal: AbortSignal.timeout(60000) });
      if (r.ok) return await r.json();
      console.warn(`remote ${remotePath} -> ${r.status}, building here instead`);
    } catch (e) { console.warn(`remote ${remotePath} failed (${e.message}), building here instead`); }
  }
  const r = await fn(new Request(url)); return r.json();
};

// FAST=1: the quick pass run between full refreshes (rates, odds, news and today's CDS trades only)
// ONLY=job,job: a targeted pass run by the release watcher (scripts/watch.mjs) around a publication time
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const FAST = process.env.FAST === '1' || !!ONLY;
const QUICK_JOBS = ['rates', 'news', 'cds'];
const run = (job) => (ONLY ? ONLY.has(job) : !FAST || QUICK_JOBS.includes(job));
const hist = read('history.json', {});
const newsKeys = [];
const errors = {};
const t0 = Date.now();

// Firecrawl (free plan, capped well below it; see lib/firecrawl.mjs): a safety net for page-read sources and a daily
// news check of CDS levels. Only when FIRECRAWL_KEY is set, and only in full refreshes.
const FCX = process.env.FIRECRAWL_KEY && !FAST ? fcClient(process.env.FIRECRAWL_KEY, read('firecrawl.json', {})) : null;
globalThis.__firecrawl = FCX;
if (run('health')) {
// health: built without history, history extended, then merged back in
try {
  const h = await call(health, 'https://watchdawg.local/?nohist=1', '/.netlify/functions/health?nohist=1');
  if (!Array.isArray(h.sections)) throw new Error('no sections');
  const nErr = Object.keys(h.errors || {}).length;
  if (nErr > 10 && fs.existsSync(path.join(dir, 'health.json'))) { Object.assign(errors, h.errors); throw new Error(`${nErr} sources failed; keeping the last good copy`); }
  const added = appendHistory(h, hist);
  mergeHistory(h, hist);
  h.built = 'scheduled';
  // a figure that a flaky source leaves out this time keeps its last published value (it only changes when
  // the source publishes a new one), so the app doesn't flicker between showing and hiding it
  const kept = keepMissing(h, read('health.json', null));
  if (kept) console.log(`kept ${kept} figure(s) a source left out this time`);
  write('health.json', h);
  Object.assign(errors, h.errors || {});
  console.log(`health ok, ${added} new history points, errors: ${JSON.stringify(h.errors)}`);
} catch (e) { errors.health = String(e.message || e); console.error('health failed', e); }
}
if (run('maps')) {

// maps one at a time (Land Registry rate-limits bursts)
for (const a of ['uk', 'ni', 'us', 'ie', 'med']) {
  try {
    const m = await call(housemap, `https://watchdawg.local/?area=${a}`, `/.netlify/functions/housemap?area=${a}`);
    if (m.error) throw new Error(m.error);
    write(`housemap-${a}.json`, m);
  } catch (e) { errors[`map:${a}`] = String(e.message || e); }
}
}
if (run('nowcast')) {
try { const n = await call(nowcast, 'https://watchdawg.local/', '/.netlify/functions/nowcast'); if (n.error) throw new Error(n.error); write('nowcast.json', n); }
catch (e) { errors.nowcast = String(e.message || e); }

}

// rates and money: central banks, Fed futures, yields, mortgages, inflation
if (run('rates')) try {
  // US CPI (BLS) only when a release is due or the copy is over 8 hours old: its keyless API allows ~25 calls a day
  const prevR = read('rates.json', null), pUs = (prevR?.inflation || []).filter((i) => i.id === 'uscpi' || i.id === 'uscore');
  const blsDue = !pUs.length || !prevR.blsAt || Date.now() - Date.parse(prevR.blsAt) > (process.env.BLS_KEY ? 2 : 8) * 3600e3 || pUs.some((i) => i.next && Date.parse(i.next) < Date.now()) || process.env.BLS_FORCE === '1';
  const q = blsDue ? '' : '?nobls=1';
  // with a BLS key here, rates are built on this machine so the key is used (the live site may not have it)
  const r = await call(rates, 'https://watchdawg.local/' + q, process.env.BLS_KEY ? null : '/.netlify/functions/rates' + q);
  if (!r.inflation?.some((i) => i.id === 'uscpi') && pUs.length) {
    r.inflation = [...pUs, ...(r.inflation || [])]; r.blsAt = prevR.blsAt;
    const fed = r.banks?.find((b) => b.id === 'fed'), c = pUs.find((i) => i.id === 'uscpi');
    if (fed && c) fed.real = +((fed.effective ?? fed.value) - c.value).toFixed(2);
  }
  for (const e of r.errors || []) { const [k, ...m] = String(e).split(': '); errors['rates:' + k] = m.join(': ') || e; }
  if (!r.banks?.length) throw new Error('no central-bank data');
  write('rates.json', r);
} catch (e) { errors['rates:all'] = String(e.message || e); }

// AI credit risk: 5-year CDS levels quoted in the news (app feed + a Google News search per company)
if (run('news') || run('cds')) try {
  const found = [], seen = new Set();
  const take = (p, title) => { for (const f of extractCds(title)) { const k = f.id + f.bp + p.time.slice(0, 13); if (seen.has(k)) continue; seen.add(k); found.push({ ...f, date: p.time, title, link: p.link, source: p.source || p.src }); } };
  const feed = run('news') ? await call(news, 'https://watchdawg.local/', '/.netlify/functions/news').catch(() => ({ items: [] })) : { items: [] };
  // a week of stories for the News tab (every pass, so fast Telegram channels don't slip past between runs)
  if (feed.items?.length) {
    // the latest feed on its own (small), which the app reads in place of calling the news function
    write('news.json', { updated: new Date().toISOString(), items: feed.items, sources: feed.sources || {} });
    const a = mergeArchive(read('news-archive.json', null), feed.items); write('news-archive.json', a);
    // daily news mood (bullish/bearish, 0-100) for the News tab calendar
    // FinBERT readings of the headlines (scored by scripts/finbert.py after each pass)
    const mood = updateMood(read('news-mood.json', null), a.items, Date.now(), read('finbert.json', { s: {} }).s || {});
    if (!FAST) await backfillMood(mood);
    // what markets actually did each day, to set beside the score
    try { const mv = await marketMoves(); for (const [d, m] of Object.entries(mv)) if (mood.days[d]) mood.days[d].mkt = m; } catch (e) { console.warn('market moves:', e.message); }
    for (const m of Object.values(mood.days)) { if (m.sLex == null) m.sLex = m.s; m.s = calScore(m, mood.cal); } // backfilled days on the same scale
    write('news-mood.json', mood);
    console.log(`news archive: ${a.items.length} stories; mood today ${mood.days[londonDay(new Date().toISOString())]?.s ?? '-'}, ${Object.keys(mood.days).length} days`);
  }
  for (const p of FAST ? [] : feed.items || []) take(p, p.text);
  // news feeds that returned nothing (blocked, renamed or closed) show up in the source checks
  if (!FAST) for (const [k, n] of Object.entries(feed.sources || {})) { newsKeys.push('news:' + k); if (!n) errors['news:' + k] = 'no posts returned'; }
  if (!FAST) await Promise.all(CDS_NAMES.map(async ([, label]) => {
    // two searches per company over the last month; headlines and the related-coverage snippets are both read
    for (const q0 of [`"${label}" ("credit default swap" OR "credit-default swap" OR "default swaps") when:30d`, `"${label}" CDS (bps OR "basis points") when:30d`]) {
      try {
        const x = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q0)}&hl=en-US&gl=US&ceid=US:en`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) }).then((r) => r.text());
        for (const p of parseRss(x, 'Google News')) take(p, p.text);
        for (const it of x.split('<item>').slice(1)) {
          const when = (it.match(/<pubDate>([^<]+)/) || [])[1], link = (it.match(/<link>([^<]+)/) || [])[1];
          const desc = ((it.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
          if (!when || !desc) continue;
          for (const a of desc.split(/<li>/)) { const tt = a.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); if (tt) take({ time: new Date(when).toISOString(), link, source: 'Google News' }, tt); }
        }
      } catch (e) { /* one search failing is fine */ }
    }
  }));
  // Firecrawl news check: each day, the two companies whose last news-reported level is oldest get a web search
  // (title and snippet of the past week's results), so every name keeps a recent level to check the trades against
  if (FCX) {
    const prev = read('cds.json', null), lastNews = (id) => (prev?.names?.[id]?.points || []).map((p) => p.date).sort().at(-1) || '';
    const pick = [...CDS_NAMES].sort((a, b) => lastNews(a[0]).localeCompare(lastNews(b[0]))).slice(0, 2);
    for (const [id, label] of pick) {
      try {
        const res = await FCX.search('cds:' + id, `"${label}" credit default swap spread basis points`, { limit: 5, tbs: 'qdr:w' });
        for (const r of res || []) take({ time: new Date().toISOString(), link: r.url, source: 'Firecrawl search' }, `${r.title}. ${r.description}`);
      } catch (e) { console.warn(`Firecrawl CDS ${label}: ${e.message}`); }
    }
  }
  // first time only: fill in the past year from monthly Google News searches, so the charts have history
  const prevCds = read('cds.json', null);
  if (!FAST && !prevCds?.backfilled) {
    const months = []; for (let i = 13; i >= 1; i--) { const a = new Date(); a.setUTCDate(1); a.setUTCMonth(a.getUTCMonth() - i); const b = new Date(a); b.setUTCMonth(b.getUTCMonth() + 1); months.push([a.toISOString().slice(0, 10), b.toISOString().slice(0, 10)]); }
    for (const [, label] of CDS_NAMES) {
      for (const [a, b] of months) {
        const q = encodeURIComponent(`"${label}" ("credit default swap" OR "credit-default swap" OR CDS) (bps OR "basis points" OR "percentage points") after:${a} before:${b}`);
        try {
          const x = await fetch(`https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) }).then((r) => r.text());
          for (const p of parseRss(x, 'Google News')) take(p, p.text);
        } catch (e) { /* skip a month */ }
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }
  const cds = mergeCds(prevCds, found);
  if (!prevCds?.backfilled) cds.backfilled = new Date().toISOString();
  // traded levels from DTCC's public swap tape: one file per day; the last few days are re-read each run (late
  // reports), and the past year is filled in a chunk per run so no single run takes long
  if (run('cds')) try {
    const days = read('cds-trades.json', {}); // raw daily prints, kept apart so the app's file stays small
    const want = [];
    for (let i = 0; i < 380; i++) { const d = new Date(Date.now() - i * 864e5); if (d.getUTCDay() % 6 === 0) continue; const ymd = d.toISOString().slice(0, 10); if (i < 4 || !(ymd in days) || (i < 130 && !days[ymd]?._t)) want.push(ymd); } // _t: read with other maturities kept
    const todo = want.slice(0, FAST ? 2 : 30);
    let got = 0;
    for (let i = 0; i < todo.length; i += 5) {
      await Promise.all(todo.slice(i, i + 5).map(async (ymd) => {
        try {
          const rows = await dtccDay(ymd);
          if (rows) { days[ymd] = printsFrom(rows); got++; } else if (Date.now() - Date.parse(ymd) > 4 * 864e5) days[ymd] = { _t: 1 }; // holiday: no file
        } catch (e) { console.warn(`DTCC ${ymd}: ${e.message}`); }
      }));
    }
    write('cds-trades.json', days);
    const anchors = Object.fromEntries(Object.entries(cds.names).map(([id, v]) => [id, v.points || []]));
    const daily = buildDaily(days, anchors);
    for (const [id, s] of Object.entries(daily)) { const label = (DTCC_NAMES.find((x) => x[0] === id) || [])[1]; (cds.names[id] ||= { label, points: [] }).daily = s; }
    cds.dtccAt = new Date().toISOString();
    console.log(`CDS: DTCC ${got}/${todo.length} days read, ${Object.keys(days).length} stored, ${Object.keys(daily).length} companies with traded levels`);
  } catch (e) { errors['cds:dtcc'] = String(e.message || e); }
  write('cds.json', cds);
  console.log(`CDS: ${found.length} quotes found, ${Object.keys(cds.names).length} companies tracked`);
} catch (e) { errors['cds'] = String(e.message || e); }

// earnings dates and results for the tracked stocks (Twelve Data, the app's own key): about 100 of the
// day's 800 credits, so only the first full refresh after 06:00 and 18:00 UTC
const prevEarn = read('earnings.json', null);
const earnDue = (ONLY ? ONLY.has('earnings') : !FAST) && (!!ONLY || !prevEarn || ((prevEarn.stocks || []).length < 5 && !!process.env.FINNHUB_KEY) || Date.now() - Date.parse(prevEarn.updated) > 11 * 3600e3);
if (earnDue) {
  try {
    const list = await earnings(process.env.TD_KEY || TD_DEFAULT_KEY, process.env.FINNHUB_KEY);
    // keep stocks a source couldn't answer for from the last good copy
    for (const old of prevEarn?.stocks || []) if (!list.some((x) => x.sym === old.sym)) list.push(old);
    write('earnings.json', { updated: new Date().toISOString(), stocks: list });
    console.log('earnings:', list.map((p) => `${p.sym} next ${p.next || '?'}`).join(', '));
  } catch (e) { errors.earnings = String(e.message || e); console.warn('earnings:', e.message); }
}
// EIA weekly crude inventories for Big events. EIA's API answers repeat queries from a stale cache and fresh ones
// slowly (up to a minute), so: full refreshes only, a generous timeout, and only a newer week replaces the saved one
const eiaPrev = read('eia.json', null), eiaDue = run('eia') && !!process.env.EIA_KEY;
if (eiaDue) {
  try {
    const u = `https://api.eia.gov/v2/petroleum/stoc/wstk/data/?api_key=${encodeURIComponent(process.env.EIA_KEY)}&frequency=weekly&data[0]=value&facets[series][]=WCESTUS1&sort[0][column]=period&sort[0][direction]=desc&offset=0&length=5`;
    const j = await fetch(u, { signal: AbortSignal.timeout(90000) }).then((r) => r.json());
    const rows = (j?.response?.data || []).map((x) => ({ period: x.period, value: x.value })).sort((a, b) => b.period.localeCompare(a.period)).slice(0, 4);
    if (!rows.length) throw new Error('no rows');
    if (!eiaPrev?.rows?.length || rows[0].period >= eiaPrev.rows[0].period) write('eia.json', { updated: new Date().toISOString(), rows });
  } catch (e) { errors.eia = String(e.message || e); }
}
// recession radar for the Rates tab: six FRED warning signals (daily to monthly data, so full refreshes only)
const radarDue = run('radar') && !!process.env.FRED_KEY;
if (radarDue) {
  try { const r = await fetchRadar(process.env.FRED_KEY); write('radar.json', r); console.log(`radar: ${r.score} ${r.label}, ${r.signals.map((x) => `${x.id} ${x.score}`).join(', ')}`); }
  catch (e) { errors.radar = String(e.message || e); }
}
// liquidity tracker for the Rates tab (FRED weekly data plus S&P and bitcoin history), full refreshes only
if (radarDue) {
  try { const L = await fetchLiquidity(process.env.FRED_KEY); write('liquidity.json', L); console.log(`liquidity: net $${L.net}bn (${L.date}), 13w ${L.w13}, ${L.trend}`); }
  catch (e) { errors.liquidity = String(e.message || e); }
}
// stablecoin supply (DefiLlama, no key) for Macro → Risk, with bitcoin alongside; full refreshes only (daily data)
if (run('stables')) {
  try { const btc = await yahooDaily('BTC-USD').catch(() => []), S = await fetchStables(btc); write('stablecoins.json', S); console.log(`stablecoins: $${S.total}bn, 30d ${S.d30}, ${S.trend}`); }
  catch (e) { errors.stablecoins = String(e.message || e); }
}
// big tech's AI spending (quarterly capex as filed with the SEC, via Finnhub) for Health → AI bubble; every 6 hours is plenty
const capPrev = read('capex.json', null), capDue = run('capex') && !!process.env.FINNHUB_KEY && (!capPrev || capPrev.v !== 3 || Date.now() - Date.parse(capPrev.updated) > 6 * 3600e3);
if (capDue) {
  try { const C = await fetchCapex(process.env.FINNHUB_KEY); write('capex.json', C); console.log(`capex: ${C.latest} $${C.latestTotal}bn, y/y ${C.yoy}%, 12m $${C.ttm}bn${C.missing ? ' (missing ' + C.missing.join(', ') + ')' : ''}`); }
  catch (e) { errors.capex = String(e.message || e); }
}
// each asset's normal daily move, for unusual-move flags on Markets (daily data, full refreshes)
let VOLD = null;
if (run('vol')) { try { VOLD = await fetchVol(); write('vol.json', VOLD); } catch (e) { errors.vol = String(e.message || e); } }
else VOLD = read('vol.json', null);
// Gemini's plain-English layer (brief, takeaways, release explainers, unusual moves): full refreshes, at most
// every 50 minutes, one call
const aiPrev = read('ai.json', null), aiDue = run('ai') && !!process.env.GEMINI_KEY && (!aiPrev || Date.now() - Date.parse(aiPrev.updated) > (ONLY ? 10 : 50) * 60e3);
if (aiDue) {
  try {
    const inp = await aiInputs(VOLD);
    const h = hashOf({ ...inp, now: undefined });
    if (aiPrev && aiPrev.hash === h) console.log('ai: inputs unchanged');
    else {
      const models = await pickModel(process.env.GEMINI_KEY), prompt = buildPrompt(inp); console.log(`ai: ${models.join(', ')}, prompt ${prompt.length} chars`);
      const t0 = Date.now(), { model, out } = await generateAny(process.env.GEMINI_KEY, models, prompt); console.log(`ai: ${model} answered in ${Math.round((Date.now() - t0) / 1000)}s`);
      write('ai.json', { updated: new Date().toISOString(), model, hash: h, ...out });
      console.log(`ai: ${model} — ${String(out.brief?.headline || '').slice(0, 100)}`);
    }
  } catch (e) { errors.gemini = String(e.message || e); console.warn('ai:', e.message); }
}
if (run('health')) write('history.json', hist);
// release dates that are typed in by hand: warn (through the source checks) when a list is about to run out
const schedKeys = [];
for (const [k, list] of Object.entries({ 'schedule:us_releases': SCHEDULE.map((e) => e.date), 'schedule:health': HEALTH.map((e) => e.date), 'schedule:fomc': FOMC, 'schedule:mpc': MPC, 'schedule:ecb': ECBM, 'schedule:us_cpi': US_CPI, 'schedule:ea_hicp': EA_HICP })) {
  schedKeys.push(k);
  const last = Math.max(...list.map((d) => Date.parse(d)));
  if (last - Date.now() < 40 * 864e5) errors[k] = `dates run out on ${new Date(last).toISOString().slice(0, 10)}: add the next ones`;
}
// the data branch is only read through raw GitHub links: tell Vercel never to deploy it (each deploy counts
// towards the free plan's 100 a day)
fs.writeFileSync(path.join(dir, 'vercel.json'), JSON.stringify({ git: { deploymentEnabled: false } }));
if (FCX) { const st = FCX.state(); write('firecrawl.json', st); console.log(`Firecrawl: ${st.used} credits used in ${st.month}`); }
// only the sources this pass actually tried are marked working or failing
const JOB_OF = { nowcast: 'nowcast', earnings: 'earnings', eia: 'eia', radar: 'radar', liquidity: 'radar', stablecoins: 'stables', capex: 'capex', vol: 'vol', gemini: 'ai' };
const jobOf = (k) => k.startsWith('rates:') ? 'rates' : k.startsWith('cds') ? 'cds' : k.startsWith('news:') ? 'news' : k.startsWith('map:') ? 'maps' : JOB_OF[k] || 'health';
const tried = (k) => (k.startsWith('schedule:') ? !FAST : run(jobOf(k))) && (k !== 'earnings' || earnDue) && (k !== 'eia' || eiaDue) && (!['radar', 'liquidity'].includes(k) || radarDue) && (k !== 'capex' || capDue) && (k !== 'gemini' || aiDue);
const prevStatus = read('status.json', {});
const status = updateStatus(prevStatus, errors, [...Object.keys(SOURCE_NAMES), ...newsKeys, ...schedKeys].filter(tried));
// freshness: is each figure as recent as its publisher's rhythm says it should be (see lib/freshness.mjs)
try {
  const files = Object.fromEntries(['health', 'rates', 'cds', 'eia', 'radar', 'liquidity', 'stablecoins', 'capex', 'earnings'].map((f) => [f, read(f + '.json', null)]));
  const { track, fresh } = freshness(files, prevStatus.track || {}, Date.now());
  status.track = track; status.fresh = fresh;
  const late = Object.entries(fresh).filter(([, v]) => v.state === 'late');
  if (late.length) console.log(`overdue: ${late.map(([k, v]) => `${k} (${v.date})`).join(', ')}`);
} catch (e) { console.warn('freshness:', e.message); status.track = prevStatus.track; status.fresh = prevStatus.fresh; }
// what the release watcher is looking out for (written by scripts/watch.mjs)
status.watch = read('watch.json', null);
status.seconds = Math.round((Date.now() - t0) / 1000);
write('status.json', status);
const down = Object.entries(status.sources).filter(([, v]) => !v.ok);
console.log(`done in ${status.seconds}s; ${down.length} source(s) down: ${down.map(([k]) => k).join(', ') || 'none'}`);
