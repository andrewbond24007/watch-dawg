// WatchDawg on Cloudflare (Workers with static assets), moved from Vercel in Dec 2026.
// - the app's pages and scripts are static assets;
// - /data/<file> is the prebuilt data on the GitHub data branch, written by the refresh workflow;
// - /.netlify/functions/<name> (the path the app uses) runs the light live functions here. The heavy ones (health,
//   house maps, nowcast, news, the full rates build) are already built on GitHub every few minutes, so their saved
//   copies are served instead: that keeps well inside Cloudflare's free CPU allowance.
// Keys (FINNHUB_KEY, BLS_KEY, BEA_KEY, FRED_KEY) are Worker secrets; with nodejs_compat they appear in process.env.
import actuals from '../netlify/functions/actuals.mjs';
import assetNews from '../netlify/functions/asset-news.mjs';
import calendar from '../netlify/functions/calendar.mjs';
import candles from '../netlify/functions/candles.mjs';
import quotes from '../netlify/functions/quotes.mjs';
import rates from '../netlify/functions/rates.mjs';
import reaction from '../netlify/functions/reaction.mjs';
import td from '../netlify/functions/td.mjs';
import newsLive from '../netlify/functions/news-live.mjs';

// news-live: the newest Telegram posts (war monitors, market squawks) and BBC World, read live so breaking news
// shows within a minute even when the GitHub refresh of the full feed (news.json) is hours late
const FN = { actuals, 'asset-news': assetNews, calendar, candles, quotes, rates, reaction, td, 'news-live': newsLive };
const SAVED = { health: () => 'health.json', nowcast: () => 'nowcast.json', news: () => 'news.json', housemap: (u) => `housemap-${(u.searchParams.get('area') || 'uk').replace(/[^a-z]/g, '')}.json`, rates: () => 'rates.json' };
const RAW = 'https://raw.githubusercontent.com/andrewbond24007/watch-dawg/data/';

async function data(file) {
  if (!/^[\w.-]+\.json$/.test(file)) return new Response('not found', { status: 404 });
  let r = await fetch(RAW + file, { cf: { cacheTtl: 60, cacheEverything: true } });
  if (r.status === 404 && file === 'news.json') r = await fetch(RAW + 'news-archive.json', { cf: { cacheTtl: 60, cacheEverything: true } }); // until the refresh first writes it
  return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' } });
}

// shared edge cache for function answers that say they may be cached (netlify-cdn-cache-control / cdn-cache-control)
async function cachedRun(fn, req, ctx) {
  const cache = caches.default, key = new Request(req.url, { method: 'GET' });
  const hit = await cache.match(key); if (hit) return hit;
  let res = await fn(req);
  res = new Response(res.body, res);
  const cdn = res.headers.get('netlify-cdn-cache-control') || res.headers.get('cdn-cache-control') || '';
  const s = +((/s-maxage=(\d+)/.exec(cdn) || [])[1] || 0);
  ['netlify-cdn-cache-control', 'netlify-vary', 'cdn-cache-control', 'vercel-cdn-cache-control'].forEach((h) => res.headers.delete(h));
  if (s > 0 && res.ok) { const c = res.clone(); c.headers.set('cache-control', `public, max-age=${s}`); ctx.waitUntil(cache.put(key, c)); }
  return res;
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.pathname.startsWith('/data/')) return data(u.pathname.slice(6));
    const m = /^\/(?:\.netlify\/functions|api)\/([a-z-]+)\/?$/.exec(u.pathname);
    if (m) {
      const name = m[1];
      if (SAVED[name] && !(name === 'rates' && u.searchParams.get('decision'))) return data(SAVED[name](u));
      const fn = FN[name]; if (!fn) return new Response(JSON.stringify({ error: 'unknown function' }), { status: 404, headers: { 'content-type': 'application/json' } });
      try { return await cachedRun(fn, req, ctx); }
      catch (e) { return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 500, headers: { 'content-type': 'application/json' } }); }
    }
    return env.ASSETS.fetch(req);
  },
};
