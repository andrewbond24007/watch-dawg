// WatchDawg price helper: fetches Yahoo Finance quotes server-side for symbols
// the free Twelve Data plan doesn't cover (silver, palladium, new listings).
export default async (req) => {
  const url = new URL(req.url);
  const syms = (url.searchParams.get('s') || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 25);
  // ?spark=1 adds today's 5-minute closes, thinned to 24 points (the Home Screen widget draws them)
  const wantSpark = url.searchParams.get('spark') === '1';
  // ?candles=1 adds the last 24 hourly candles, each [open, high, low, close] (the Home Screen widget draws them)
  const wantCandles = url.searchParams.get('candles') === '1';
  const hourly = async (s) => {
    try {
      const h = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=2d&interval=60m&includePrePost=true`,
        { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WatchDawg/1.0)' }, signal: AbortSignal.timeout(8000) }).then((r) => r.json());
      const q = h?.chart?.result?.[0]?.indicators?.quote?.[0] || {};
      const r4 = (x) => +(+x).toFixed(4);
      return (q.close || []).map((c, i) => [q.open?.[i], q.high?.[i], q.low?.[i], c])
        .filter((b) => b.every((x) => x != null && x > 0)).slice(-24).map((b) => b.map(r4));
    } catch (e) { return []; }
  };
  const thin = (a, n) => (a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.round(i * (a.length - 1) / (n - 1))]));
  const out = {};
  // New York date and minutes of a unix time
  const et = (t) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
    return { ymd: `${p.year}-${p.month}-${p.day}`, mins: +p.hour * 60 + +p.minute }; };
  const nextYmd = (ymd) => new Date(Date.parse(ymd + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
  await Promise.all(syms.map(async (s) => {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=1d&interval=5m&includePrePost=true`,
        { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WatchDawg/1.0)' } });
      const j = await r.json();
      const res = j?.chart?.result?.[0];
      const m = res?.meta;
      if (!m || m.regularMarketPrice == null) { out[s] = { error: j?.chart?.error?.description || 'no data' }; return; }
      // Yahoo's meta.regularMarketPrice can pick up overnight (Blue Ocean ATS) trades, so the
      // regular-session price comes from daily bars, which only hold regular-session trading
      let price = m.regularMarketPrice, prev = m.chartPreviousClose ?? m.previousClose ?? null, daily = [];
      try {
        const d = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=5d&interval=1d`,
          { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WatchDawg/1.0)' }, signal: AbortSignal.timeout(8000) }).then((r) => r.json());
        const dr = d?.chart?.result?.[0], dts = dr?.timestamp || [];
        daily = (dr?.indicators?.quote?.[0]?.close || []).map((c, i) => [dts[i], c]).filter(([t, c]) => t && c != null).map(([t, c]) => [et(t).ymd, c]);
        const dc = daily.map((x) => x[1]);
        if (dc.length >= 2) { price = dc[dc.length - 1]; prev = dc[dc.length - 2]; }
      } catch (e) { /* keep the meta values */ }
      const closes = (res.indicators?.quote?.[0]?.close || []).filter(x => x != null);
      const last = closes.length ? closes[closes.length - 1] : price;
      // extended hours: if the latest trade is outside the regular session, report it against the regular close
      const ts = res.timestamp || [], cl = res.indicators?.quote?.[0]?.close || [];
      let li = cl.length - 1; while (li >= 0 && cl[li] == null) li--;
      const tp = m.currentTradingPeriod || {}, lt = li >= 0 ? ts[li] : null;
      const sess = lt == null || !tp.regular ? null : lt >= tp.regular.end ? 'post' : lt < tp.regular.start ? 'pre' : 'regular';
      const ext = sess === 'post' || sess === 'pre' ? { session: sess, price: +cl[li].toFixed(4), chg: price ? +((cl[li] / price - 1) * 100).toFixed(2) : null, time: lt } : null;
      // the latest trade in any session (pre-market, core, after hours, the 9pm-4am night session), and its change
      // since the previous trading day's close. Under 23/5 a trading day runs from 8pm the evening before (the 8-9pm
      // break separates them), so a night trade at 10pm Tuesday counts towards Wednesday.
      let now = null;
      { const cands = [[lt, li >= 0 ? cl[li] : null], [m.regularMarketTime, m.regularMarketPrice]].filter(([t, v]) => t && v != null).sort((a, b) => b[0] - a[0]);
        if (cands.length) {
          const [t, v] = cands[0], e = et(t), day = e.mins >= 1200 ? nextYmd(e.ymd) : e.ymd;
          const ref = [...daily].reverse().find(([d]) => d < day)?.[1] ?? (day > (daily.at(-1)?.[0] || '') ? price : prev);
          const sessNow = e.mins >= 1200 || e.mins < 240 ? 'night' : e.mins < 570 ? 'pre' : tp.regular && t >= tp.regular.end ? 'post' : 'regular';
          now = { price: +(+v).toFixed(4), time: t, session: sessNow, ref: ref != null ? +(+ref).toFixed(4) : null, pct: ref ? +((v / ref - 1) * 100).toFixed(2) : null };
        } }
      out[s] = {
        price, prev, last, ext, now,
        pct: prev ? (price / prev - 1) * 100 : null,
        lastPct: prev ? (last / prev - 1) * 100 : null,
        state: m.marketState || null,
        time: m.regularMarketTime || null,
        ...(wantSpark ? { spark: thin(closes, 24).map((x) => +x.toFixed(4)) } : {}),
        ...(wantCandles ? { candles: await hourly(s) } : {}),
      };
    } catch (e) { out[s] = { error: String(e).slice(0, 120) }; }
  }));
  return new Response(JSON.stringify(out), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*', 'netlify-vary': 'query' },
  });
};
