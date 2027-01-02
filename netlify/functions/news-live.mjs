// WatchDawg live news layer, run on Cloudflare each time the app asks (the answer is shared for 20 seconds).
// The full feed (news.json) is built by the GitHub refresh, and GitHub sometimes starts that only every few hours,
// so breaking news could sit unseen. This layer reads the newest posts of the fast Telegram channels (war and
// geopolitics monitors plus the market squawks) and BBC World headlines straight away; the app merges them with
// the full feed and groups reports of the same event into one story.
// Light on CPU (Cloudflare's free plan allows about 10 ms a call): only the last posts of each page are read, and
// at most BUDGET sources are fetched per call. The others come from this copy's memory of its last read, which
// is at most a minute or so old.
import { WORLD, cleanPost, parseRss, norm } from './news.mjs';

export const LIVE = [...WORLD.filter((c) => c !== 'OSINTdefender').map((c) => [c, 'world']), ['marketfeed'], ['WatcherGuru'], ['financialjuice'], ['bwenews', 'crypto']];
export const LIVE_RSS = [['BBC', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'world']];
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; WatchDawg/1.0)', 'Accept-Language': 'en' };
const get = (u) => fetch(u, { headers: UA, signal: AbortSignal.timeout(6000) }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
const FRESH = 25e3, BUDGET = 8, KEEP = 12 * 3600e3;

// the newest n posts of a t.me/s/<channel> page (a page holds about 20) (posts run oldest to newest, so it reads back from the end)
const MARK = '<div class="tgme_widget_message_wrap';
const attr = (h, key, from, to) => { const i = h.indexOf(key, from); if (i < 0 || i > to) return null; const a = i + key.length; return h.slice(a, h.indexOf('"', a)); };
export function tgLatest(html, ch, cat, n = 20) {
  const out = []; let end = html.length, i;
  while (out.length < n && end > 0 && (i = html.lastIndexOf(MARK, end - 1)) >= 0) {
    const post = attr(html, 'data-post="', i, end), time = attr(html, 'datetime="', i, end), s = html.indexOf('tgme_widget_message_text', i);
    if (post && time && s > 0 && s < end) {
      const a = html.indexOf('>', s) + 1, text = cleanPost(html.slice(a, html.indexOf('</div>', a)));
      const pi = html.indexOf('tgme_widget_message_photo_wrap', i), img = pi > 0 && pi < end ? (/background-image:url\('([^']+)'\)/.exec(html.slice(pi, pi + 600)) || [])[1] || null : null;
      if (text) out.push({ id: post, src: ch, kind: 'post', time: new Date(time).toISOString(), text, img, link: 'https://t.me/' + post, live: 1, ...(cat ? { cats: [cat] } : {}) });
    }
    end = i;
  }
  return out;
}

const MEM = new Map(); // source -> { at, items, err }
export const _mem = MEM; // for tests
export default async function newsLive() {
  const now = Date.now();
  const srcs = [
    ...LIVE.map(([c, cat]) => ({ key: c, run: () => get('https://t.me/s/' + c).then((h) => tgLatest(h, c, cat)) })),
    ...LIVE_RSS.map(([s, u, cat]) => ({ key: s, run: () => get(u).then((x) => parseRss(x, s, cat).slice(0, 25).map((p) => ({ ...p, live: 1 }))) })),
  ];
  const at = (s) => MEM.get(s.key)?.at || 0;
  // the oldest reads first. Ties (a fresh copy of the Worker has no memory, and Cloudflare starts new copies
  // often) go in an order that moves on every 25 seconds, so fresh copies don't all read the same 8 sources;
  // the app keeps what each answer brings, so within a minute or so it has every source
  const rot = (Math.floor(now / FRESH) * BUDGET) % srcs.length, pos = (s) => (srcs.indexOf(s) - rot + srcs.length) % srcs.length;
  const due = srcs.filter((s) => now - at(s) >= FRESH).sort((a, b) => at(a) - at(b) || pos(a) - pos(b)).slice(0, BUDGET);
  await Promise.all(due.map((s) => s.run()
    .then((items) => MEM.set(s.key, { at: Date.now(), items }))
    .catch((e) => MEM.set(s.key, { items: MEM.get(s.key)?.items || [], at: Date.now(), err: String(e.message || e) }))));
  const items = [], sources = {}, seen = new Set();
  for (const s of srcs) {
    const m = MEM.get(s.key);
    sources[s.key] = m ? { age: Math.round((now - m.at) / 1000), n: m.items.length, ...(m.err ? { err: m.err } : {}) } : null;
    for (const p of m?.items || []) {
      const t = Date.parse(p.time), k = p.src + '|' + norm(p.text);
      if (now - t > KEEP || t > now + 300e3 || seen.has(k)) continue;
      seen.add(k); items.push(p);
    }
  }
  items.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  return new Response(JSON.stringify({ items, sources, fetched: new Date(now).toISOString() }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=15', 'cdn-cache-control': 'public, s-maxage=20', 'access-control-allow-origin': '*' },
  });
}
