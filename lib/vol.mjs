// How much each asset normally moves in a day: the standard deviation of its daily % changes over the last 90
// trading days (Yahoo daily closes). The app uses it to tell an unusual move from an ordinary one: bitcoin up 2%
// is a normal day, gold up 2% isn't.
export const VOL_SYMS = ['BTC-USD', 'ETH-USD', 'SOL-USD', '^GSPC', '^NDX', 'NVDA', 'ANT', 'TSLA', 'AAPL', 'GOOGL', 'TSM', 'GC=F', 'SI=F', 'PA=F', 'PL=F', 'HG=F'];
export function dailySd(closes, n = 90) {
  const c = closes.filter((x) => x != null && x > 0), r = [];
  for (let i = 1; i < c.length; i++) r.push((c[i] / c[i - 1] - 1) * 100);
  const w = r.slice(-n); if (w.length < 20) return null;
  const m = w.reduce((a, v) => a + v, 0) / w.length;
  return +Math.sqrt(w.reduce((a, v) => a + (v - m) ** 2, 0) / (w.length - 1)).toFixed(3);
}
export async function fetchVol() {
  const sd = {}, chg = {};
  await Promise.all(VOL_SYMS.map(async (s) => {
    try {
      const j = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=6mo&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) }).then((r) => r.json());
      const c = j.chart.result[0].indicators.quote[0].close.filter((x) => x != null), v = dailySd(c); if (v) sd[s] = v;
      // the latest day's move too (used by the AI brief); today's live price where Yahoo has one
      const live = j.chart.result[0].meta?.regularMarketPrice, last = live || c.at(-1), prev = live ? c.at(-2) : c.at(-2);
      if (last && prev) chg[s] = { pct: +((last / prev - 1) * 100).toFixed(2), price: +(+last).toFixed(2) };
    } catch (e) { /* that asset falls back to a fixed threshold */ }
  }));
  if (Object.keys(sd).length < 8) throw new Error(`only ${Object.keys(sd).length} assets`);
  return { updated: new Date().toISOString(), sd, chg };
}
