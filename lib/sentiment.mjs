// News mood: how bullish or bearish a day's market news was, 0 (very bearish) to 100 (very bullish).
// Each headline or post is read for market words: moves ("surges", "plunges"), outcomes ("beats", "misses",
// "record high", "bankruptcy") and policy ("rate cut", "hike", "tariffs"). A rise in something bad for markets
// (inflation, yields, unemployment, oil...) counts as bearish. The day's score is the bullish share of all those
// signals, pulled gently towards 50 when there are few of them.
const UP = /\b(surg(e|es|ed|ing)|soar(s|ed|ing)?|rall(y|ies|ied|ying)|jump(s|ed|ing)?|climb(s|ed|ing)?|gain(s|ed|ing)?|ris(e|es|ing)|rose|rebound(s|ed|ing)?|spik(e|es|ed|ing)|advanc(e|es|ed|ing)|higher|up \d|boost(s|ed)?|skyrocket(s|ed)?|rocket(s|ed)?|pump(s|ed)?|recover(s|ed|ing|y)?|green)\b/i;
const DOWN = /\b(plung(e|es|ed|ing)|tumbl(e|es|ed|ing)|slump(s|ed|ing)?|sink(s|ing)?|sank|fall(s|ing)?|fell|drop(s|ped|ping)?|slid(e|es|ing)?|declin(e|es|ed|ing)|lower|down \d|crash(es|ed|ing)?|dump(s|ed|ing)?|slip(s|ped|ping)?|tank(s|ed|ing)?|sell-?off|selloff|rout|retreat(s|ed|ing)?|red)\b/i;
// things that are bad for markets when they go up (so "yields rise" is bearish)
const BAD_UP = /\b(inflation|cpi|pce|prices? paid|yields?|treasury yields|unemployment|jobless|claims|layoffs?|job cuts|oil|crude|vix|volatility|spreads?|cds|default swaps|delinquenc(y|ies)|foreclosures?|bankruptc(y|ies)|debt|deficit|tariffs?|mortgage rates|dollar index|short interest|liquidations?|outflows?)\b/i;
const BULL = [
  [/\b(record high|all-time high|ath|new high|best (day|week|month))\b/i, 2], [/\b(beats?|beat estimates|tops? estimates|better than expected|above expectations|blowout)\b/i, 2],
  [/\b(rate cuts?|cuts? (\w+ ){0,2}rates?|lowers? (\w+ ){0,2}(interest )?rates?|dovish|easing|stimulus|qe)\b/i, 2], [/\b(upgrades?d?|raises? (guidance|forecast|outlook|target)|buyback)\b/i, 1.5],
  [/\b(ceasefire|peace (deal|talks)|trade deal|agreement reached|truce)\b/i, 1.5], [/\b(approv(al|es|ed)|etf inflows|inflows)\b/i, 1],
  [/\b(bullish|optimis(m|tic)|strong demand|soft landing|cool(s|ed|ing)? inflation|inflation (eases|cools|slows))\b/i, 1.5],
];
const BEAR = [
  [/\b(crash(es|ed)?|plunge|rout|bloodbath|capitulation|meltdown|panic)\b/i, 2], [/\b(miss(es|ed)? (estimates|expectations)|worse than expected|below expectations|profit warning|warns?)\b/i, 2],
  [/\b(rate hikes?|hikes? (\w+ ){0,2}rates?|raises? (\w+ ){0,2}(interest )?rates?|hawkish|tightening)\b/i, 2], [/\b(downgrades?d?|cuts? (guidance|forecast|outlook)|lowers? (guidance|forecast|target))\b/i, 1.5],
  [/\b(recession|stagflation|default(s|ed)?|bankrupt(cy|cies)?|insolven(t|cy)|bailout|contagion|bank run)\b/i, 2],
  [/\b(war|invasion|missile|strikes? on|attack(s|ed)?|sanctions?|escalat(es|ed|ion))\b/i, 1.5], [/\b(tariffs?|trade war|export (ban|controls))\b/i, 1.5],
  [/\b(layoffs?|job cuts|fraud|probe|lawsuit|sues|hack(ed)?|exploit(ed)?|liquidat(ed|ions?)|outflows|bearish|fears?|worries|concerns?|turmoil|bubble)\b/i, 1],
];
// one item -> signed score (positive = bullish), capped at ±3
export function itemScore(text) {
  const t = String(text || '').replace(/\s+/g, ' ');
  let s = 0;
  for (const [rx, w] of BULL) if (rx.test(t)) s += w;
  for (const [rx, w] of BEAR) if (rx.test(t)) s -= w;
  const mu = UP.exec(t), md = DOWN.exec(t);
  if (!!mu !== !!md) {
    // the thing that moved is the subject just before the move word ("yields rise", "bitcoin plunges")
    const m = mu || md, before = t.slice(Math.max(0, m.index - 40), m.index), bad = BAD_UP.test(before);
    s += (mu ? 1 : -1) * (bad ? -1 : 1);
  }
  return Math.max(-3, Math.min(3, s));
}
const norm = (t) => String(t || '').toLowerCase().replace(/https?:\S+/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
export const londonDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
export const moodLabel = (s) => (s < 25 ? 'Very bearish' : s < 45 ? 'Bearish' : s <= 55 ? 'Neutral' : s <= 75 ? 'Bullish' : 'Very bullish');
// how much one item counts: wire services and fast market squawks more, stories about markets, central banks
// and the assets the app tracks more, clickbait ("if the market crashes...", "stocks to buy") hardly at all
const SRC_W = { Reuters: 1.5, Bloomberg: 1.5, 'Financial Times': 1.4, CNBC: 1.3, MarketWatch: 1.2, financialjuice: 1.3, marketfeed: 1.2, WatcherGuru: 1.1, ForexLive: 1.2 };
const RELEVANT = /\b(stocks?|shares|markets?|wall street|s&p|nasdaq|dow|ftse|nikkei|bitcoin|btc|crypto|ether(eum)?|gold|silver|oil|crude|treasur(y|ies)|yields?|bonds?|dollar|fed|fomc|ecb|bank of england|rates?|inflation|cpi|jobs|payrolls|gdp|recession|tariffs?|earnings|nvidia|tesla|apple|alphabet|google|tsmc|oracle|coreweave|broadcom|amd|microsoft|amazon|meta)\b/i;
const CLICKBAIT = /\b(if the (stock )?market crash(es)?|stocks? to buy|should you buy|prediction:|hand over fist|i think it'?s a buy|dividend stocks|what history (says|reveals)|millionaire|retire|(director|ceo|cfo|officer|vp) (buys|sells))\b/i;
export function itemWeight(p, text) {
  const src = p.src && p.src !== 'news' ? p.src : p.source;
  let w = SRC_W[src] || 1;
  if (RELEVANT.test(text)) w *= 1.4;
  if (CLICKBAIT.test(text)) w *= 0.2;
  return w;
}
const share = (b, r) => Math.round((100 * (b + 6)) / (b + r + 12));
export const fbKey = (t) => norm(String(t || '').split('\n')[0]);
// FinBERT's reading of one headline [positive, negative, neutral] -> signed lean (0 when it isn't sure)
export const fbLean = (x) => (!x ? null : Math.max(x[0], x[1]) < 0.5 ? 0 : (x[0] - x[1]) * 2);
// items of one day (+ FinBERT scores by headline) -> lexicon and FinBERT readings, top bullish/bearish headlines
export function dayMood(items, fb = {}) {
  const seen = new Set(), lex = [], fin = [];
  let fbN = 0;
  for (const p of items) {
    const first = String(p.text || '').split('\n')[0], k = norm(first);
    if (!k || seen.has(k)) continue; seen.add(k);
    const w = itemWeight(p, first), raw = itemScore(first), row = { t: first.slice(0, 160), l: p.link || '' };
    if (raw) lex.push({ ...row, v: raw * w });
    const f = fbLean(fb[k]);
    if (f != null) { fbN++; if (f) fin.push({ ...row, v: f * w }); }
  }
  const sum = (a, sign) => a.filter((x) => (sign > 0 ? x.v > 0 : x.v < 0)).reduce((t, x) => t + Math.abs(x.v), 0);
  const b = sum(lex, 1), r = sum(lex, -1), fb_b = sum(fin, 1), fb_r = sum(fin, -1);
  const sLex = share(b, r), useFb = seen.size && fbN / seen.size >= 0.5, sFb = useFb ? share(fb_b, fb_r) : null;
  const pick = useFb ? fin : lex, top = (arr) => arr.slice(0, 3).map(({ t, l }) => ({ t, l }));
  return { s: sLex, sLex, sFb, n: seen.size, k: pick.length, fbN, b: +(useFb ? fb_b : b).toFixed(1), r: +(useFb ? fb_r : r).toFixed(1),
    up: top(pick.filter((x) => x.v > 0).sort((x, y) => y.v - x.v)), dn: top(pick.filter((x) => x.v < 0).sort((x, y) => x.v - y.v)) };
}
const corr = (a, b) => { const n = a.length; if (n < 5) return null; const ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return sa && sb ? sab / Math.sqrt(sa * sb) : null; };
// self-tuning, re-run weekly: (1) how much to trust FinBERT vs the word list, by which has tracked the S&P's daily
// moves better; (2) rescale so a typical day reads 50 (news leans negative on average, which made most days "bearish")
export function tuneMood(days, now = Date.now()) {
  const ds = Object.values(days).filter((m) => m.mkt?.spx != null && Math.abs(m.mkt.spx) >= 0.2 && !m.live);
  const both = ds.filter((m) => m.sFb != null);
  const cLex = corr(ds.map((m) => m.sLex ?? m.s), ds.map((m) => m.mkt.spx)), cFb = both.length >= 10 ? corr(both.map((m) => m.sFb), both.map((m) => m.mkt.spx)) : null;
  // FinBERT starts at 70% (it reads whole headlines); with 10+ days of evidence the weights follow the track record
  let w = 0.7;
  if (cFb != null && cLex != null) { const a = Math.max(cFb, 0.02), b = Math.max(cLex, 0.02); w = Math.min(0.9, Math.max(0.1, a / (a + b))); }
  const raws = Object.values(days).filter((m) => !m.live).map((m) => rawOf(m, w)).slice(-150);
  const mean = raws.length >= 30 ? raws.reduce((s, v) => s + v, 0) / raws.length : 50;
  const sd = raws.length >= 30 ? Math.sqrt(raws.reduce((s, v) => s + (v - mean) ** 2, 0) / raws.length) || 10 : 15;
  return { w: +w.toFixed(2), mean: +mean.toFixed(1), sd: +sd.toFixed(1), n: raws.length, cLex: cLex == null ? null : +cLex.toFixed(2), cFb: cFb == null ? null : +cFb.toFixed(2), fbDays: both.length, at: new Date(now).toISOString() };
}
const rawOf = (m, w) => (m.sFb != null ? w * m.sFb + (1 - w) * (m.sLex ?? m.s) : (m.sLex ?? m.s));
// calibrated score: 50 = a typical day, about 35/65 one standard deviation either side
export const calScore = (m, cal) => Math.round(Math.max(0, Math.min(100, 50 + ((rawOf(m, cal.w) - cal.mean) / cal.sd) * 15)));
export const MOOD_VERSION = 3;
export function updateMood(prev, archiveItems, now = Date.now(), fb = {}) {
  // v1 scores were rescored from scratch; later versions keep past days (they are recomputed from stored readings)
  const days = (prev?.v || 0) >= 2 ? { ...(prev?.days || {}) } : Object.fromEntries(Object.entries(prev?.days || {}).filter(([, m]) => m.src !== 'search').map(([d, m]) => [d, { ...m, n: 0 }])), by = {};
  for (const d of Object.keys(days)) if (days[d].sLex == null) days[d].sLex = days[d].s; // older days: word-list reading only
  for (const p of archiveItems || []) (by[londonDay(p.time)] ||= []).push(p);
  const today = londonDay(new Date(now).toISOString());
  for (const [d, items] of Object.entries(by)) {
    const m = dayMood(items, fb), old = days[d];
    // a past day from the full feed replaces a search-based backfill, and only grows
    if (!old || d === today || old.src === 'search' || m.n >= old.n || (m.sFb != null && old.sFb == null)) days[d] = { ...m, src: 'feed', ...(old?.mkt ? { mkt: old.mkt } : {}), ...(d === today ? { live: true } : {}) };
  }
  for (const d of Object.keys(days)) { if (d !== today) delete days[d].live; }
  const cut = londonDay(new Date(now - 400 * 864e5).toISOString());
  for (const d of Object.keys(days)) if (d < cut) delete days[d];
  // weekly re-tune, then every day's score is set on the current scale
  const cal = prev?.cal && now - Date.parse(prev.cal.at) < 7 * 864e5 && prev.v === MOOD_VERSION ? prev.cal : tuneMood(days, now);
  for (const m of Object.values(days)) m.s = calScore(m, cal);
  return { v: MOOD_VERSION, updated: new Date(now).toISOString(), cal, days };
}
