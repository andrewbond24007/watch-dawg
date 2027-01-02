// WatchDawg news feed.
// 1) Fast "squawk" posts from public Telegram channels (Walter Bloomberg and Watcher
//    Guru mirror their X posts; FinancialJuice and others add macro and crypto flash news).
// 2) Headlines from publishers' public RSS feeds (CNBC, MarketWatch, FT, BBC, Reuters
//    and Bloomberg via Google News, CoinDesk, The Block, HousingWire, Bisnow and more).
// No API keys. Everything is from the last 48 hours, newest first, near-duplicates removed.
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; WatchDawg/1.0)', 'Accept-Language': 'en' };
const get = (u, ms = 9000) => fetch(u, { headers: UA, signal: AbortSignal.timeout(ms) }).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); });

// channel: pages of history to read (each page is about 20 posts), category hint
// (WalterBloomberg was dropped in Nov 2026: Telegram marked it as a fake channel and stopped showing its posts)
// World (added Jan 2027): fast war and geopolitics monitors. Their posts are unverified first reports, so the app
// only calls a story "major" once several separate sources carry it. Chosen for speed and English text; state
// outlets and the most one-sided channels are left out. Al Jazeera English and Mannie Fabian (Times of Israel's
// military correspondent) add named newsrooms from both sides.
export const WORLD = ['warmonitors', 'clashreport', 'rnintel', 'GeoPWatch', 'manniefabian', 'AJENews_Official', 'OSINTdefender'];
export const CHANNELS = [
  ['WatcherGuru', 2], ['financialjuice', 3],
  ['marketfeed', 1], ['unfolded', 1, 'crypto'], ['bwenews', 1, 'crypto'], ['cointelegraph', 1, 'crypto'],
  ...WORLD.map((c) => [c, 2, 'world']),
];
const GN = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:2d')}&hl=en-GB&gl=GB&ceid=GB:en`;
// [source name, url, category hint]
export const FEEDS = [
  ['CNBC', 'https://www.cnbc.com/id/100003114/device/rss/rss.html'],
  ['CNBC', 'https://www.cnbc.com/id/15839069/device/rss/rss.html', 'stocks'],
  ['CNBC', 'https://www.cnbc.com/id/20910258/device/rss/rss.html', 'economy'],
  ['MarketWatch', 'https://feeds.content.dowjones.io/public/rss/mw_topstories'],
  ['Financial Times', 'https://www.ft.com/markets?format=rss'],
  ['BBC', 'https://feeds.bbci.co.uk/news/business/rss.xml'],
  ['Investing.com', 'https://www.investing.com/rss/news.rss'],
  ['Nasdaq', 'https://www.nasdaq.com/feed/rssoutbound?category=Markets', 'stocks'],
  ['Seeking Alpha', 'https://seekingalpha.com/market_currents.xml', 'stocks'],
  ['Business Insider', 'https://markets.businessinsider.com/rss/news'],
  ['ForexLive', 'https://www.forexlive.com/feed/news', 'economy'],
  ['Reuters', GN('site:reuters.com (markets OR stocks OR economy OR Fed OR gold OR bitcoin)')],
  ['Bloomberg', GN('site:bloomberg.com (markets OR stocks OR economy OR Fed OR gold OR bitcoin)')],
  ['Kitco', GN('site:kitco.com gold OR silver'), 'metals'],
  ['CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/', 'crypto'],
  ['The Block', 'https://www.theblock.co/rss.xml', 'crypto'],
  ['Decrypt', 'https://decrypt.co/feed', 'crypto'],
  ['HousingWire', 'https://www.housingwire.com/feed/', 'property'],
  ['Bisnow', 'https://www.bisnow.com/rss', 'property'],
];
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…', lrm: '', rlm: '', zwj: '', zwnj: '' };
export const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);

// post text from a Telegram preview's HTML: channel sign-offs, ads and "subscribe" lines are dropped, and a post
// with no words of its own (only a link or a video) gives '' so it is skipped
export function cleanPost(rawHtml) {
  const t = decode(rawHtml.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .split('\n').filter((l) => !/rainbet|casino|sportsbook|tap the link for more|^\s*(subscribe|follow|join)\b.*@|^\s*@\w+\s*$|^\s*read:\s*https?:/i.test(l)).join('\n')
    .replace(/\s*@GeoPWatch\s*$/i, '').replace(/\n\s*\.\s*\n/g, '\n').replace(/\n{3,}/g, '\n\n')
    .replace(/\s*(\$[A-Z]+)?\|FJ\s*$/, '').replace(/\s*READ MORE\s*$/, '').trim();
  return t.replace(/https?:\/\/\S+|\b[\w.-]+\.(com|io|co)\/\S*/g, '').replace(/[^A-Za-z]/g, '').length >= 8 ? t : '';
}
export function parseTg(html, ch, cat) {
  return html.split('<div class="tgme_widget_message_wrap').slice(1).map((p) => {
    const post = (p.match(/data-post="([^"]+)"/) || [])[1];
    const time = (p.match(/<time[^>]*datetime="([^"]+)"/) || [])[1];
    const raw = (p.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '';
    const img = (p.match(/tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)/) || [])[1] || null;
    const text = cleanPost(raw);
    if (!post || !time || !text) return null;
    return { id: post, src: ch, kind: 'post', time: new Date(time).toISOString(), text, img, link: 'https://t.me/' + post, ...(cat ? { cats: [cat] } : {}) };
  }).filter(Boolean);
}
export function parseRss(xml, source, cat) {
  const blocks = xml.split(/<item[\s>]|<entry[\s>]/).slice(1);
  return blocks.map((b) => {
    const tag = (t) => { const m = b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? decode(m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').replace(/<[^>]+>/g, '')).trim() : ''; };
    let title = tag('title'), src = source;
    let link = tag('link') || (b.match(/<link[^>]*href="([^"]+)"/) || [])[1] || '';
    const when = tag('pubDate') || tag('dc:date') || tag('published') || tag('updated');
    const t = Date.parse(when);
    if (!title || !link || !t) return null;
    // Google News appends " - Publisher" and carries a <source> tag
    const gs = tag('source');
    if (gs) { src = gs.replace(/^Reuters.*$/, 'Reuters').replace(/^Bloomberg.*$/, 'Bloomberg'); title = title.replace(/\s+-\s+[^-]+$/, ''); }
    const img = (b.match(/<media:(?:content|thumbnail)[^>]*url="([^"]+)"/) || b.match(/<enclosure[^>]*url="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i) || [])[1] || null;
    return { id: 'rss:' + link, src: 'news', kind: 'headline', source: src, time: new Date(t).toISOString(), text: title, img: img ? decode(img) : null, link, ...(cat ? { cats: [cat] } : {}) };
  }).filter(Boolean);
}
export const norm = (s) => s.toLowerCase().replace(/^(breaking|just in)[:\s]*/i, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 70);

async function channel([ch, pages, cat]) {
  let out = [], url = 'https://t.me/s/' + ch;
  for (let i = 0; i < pages; i++) {
    const got = parseTg(await get(url), ch, cat);
    if (!got.length) break;
    out = out.concat(got);
    const min = Math.min(...got.map((p) => +p.id.split('/')[1]).filter(Boolean));
    if (!isFinite(min)) break;
    url = `https://t.me/s/${ch}?before=${min}`;
  }
  return out;
}

// Google News throttles busy callers now and then. A blank answer is retried once with US settings, and if that
// is blank too the publisher's stories from the week-long archive (saved by the scheduled refresh) are used
let ARCH = null;
const archive = async () => {
  if (ARCH && Date.now() - ARCH.at < 10 * 60e3) return ARCH.items;
  const j = await fetch('https://raw.githubusercontent.com/andrewbond24007/watch-dawg/data/news-archive.json', { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  ARCH = { at: Date.now(), items: j?.items || ARCH?.items || [] }; return ARCH.items;
};
async function feed(s, u, cat) {
  let r = await get(u).then((x) => parseRss(x, s, cat)).catch(() => []);
  if (r.length || !u.includes('news.google.com')) return { r };
  await new Promise((z) => setTimeout(z, 600));
  r = await get(u.replace('hl=en-GB&gl=GB&ceid=GB:en', 'hl=en-US&gl=US&ceid=US:en')).then((x) => parseRss(x, s, cat)).catch(() => []);
  if (r.length) return { r };
  return { r: (await archive()).filter((p) => p.source === s), saved: true };
}
export default async () => {
  const since = Date.now() - 48 * 3600e3, status = {}, saved = [];
  const jobs = [
    ...CHANNELS.map((c) => channel(c).then((r) => (status[c[0]] = r.length, r)).catch(() => (status[c[0]] = 0, []))),
    ...FEEDS.map(([s, u, cat]) => feed(s, u, cat).then(({ r, saved: sv }) => { if (sv) saved.push(s); else status[s] = (status[s] || 0) + r.length; status[s] ||= 0; return r; })),
  ];
  const all = (await Promise.all(jobs)).flat().filter((p) => Date.parse(p.time) >= since && Date.parse(p.time) <= Date.now() + 300e3);
  // newest first; squawk posts win ties so the fastest version of a story is kept
  all.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  // no single publisher may crowd out the rest: at most 30 headlines each (squawk channels are uncapped)
  const seen = new Map(), items = [], per = {};
  for (const p of all) {
    if (p.kind === 'headline') { per[p.source] = (per[p.source] || 0) + 1; if (per[p.source] > 30) continue; }
    const k = norm(p.text);
    if (seen.has(k)) { const q = seen.get(k); if (p.cats) q.cats = [...new Set([...(q.cats || []), ...p.cats])]; continue; }
    seen.set(k, p); items.push(p);
  }
  const out = items.slice(0, 500);
  return new Response(JSON.stringify({ items: out, sources: status, fromArchive: saved, fetched: new Date().toISOString() }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60', 'netlify-cdn-cache-control': 'public, s-maxage=90, stale-while-revalidate=300', 'cdn-cache-control': 'public, s-maxage=90, stale-while-revalidate=300', 'access-control-allow-origin': '*' },
  });
};
