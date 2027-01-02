// story grouping and major headlines from js/news.js, run on the Iran posts of 2 Jan 2027 (01:44 UK time)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const code = fs.readFileSync(new URL('../js/news.js', import.meta.url), 'utf8');
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/iran-2027-01-02.json', import.meta.url), 'utf8'));
const WORLD = new Set(['warmonitors', 'clashreport', 'rnintel', 'GeoPWatch', 'manniefabian', 'AJENews_Official']);

function load(iso) {
  const Real = Date, fixed = Real.parse(iso);
  class D extends Real { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } }
  const el = () => ({ addEventListener() {}, innerHTML: '', textContent: '', hidden: false, querySelectorAll: () => [] });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return new Function('Date', '$', 'store', 'window', 'document', 'esc',
    `${code}; return { buildThreads, findMajors, importance, inCat, storyCard, splitTag, hText, firstLine, mergeNews, NEWS };`)(D, el, { get: (k, d) => d, set() {} }, { addEventListener() {} }, { querySelector: () => null }, esc);
}
const posts = fx.items.map((p) => ({ ...p, kind: 'post', link: 'https://t.me/' + p.id, ...(WORLD.has(p.src) ? { cats: ['world'] } : {}) }));
// ordinary market news from the same evening, so the war posts are not the whole pool
const h = (i, source, text, mins) => ({ id: 'rss:' + i, src: 'news', kind: 'headline', source, text, link: 'https://x/' + i, time: new Date(Date.parse(fx.now) - mins * 60e3).toISOString() });
const market = [
  h(1, 'CNBC', 'Stock futures slip as investors weigh the new year outlook', 50), h(2, 'Reuters', 'Gold steadies near record as dollar eases', 70),
  h(3, 'MarketWatch', 'Tesla deliveries preview: what Wall Street expects', 90), h(4, 'CoinDesk', 'Ether ETFs log fifth day of outflows', 120),
  h(5, 'Bloomberg', 'Japan markets closed for New Year holiday', 200), h(6, 'Financial Times', 'UK house prices end 2026 higher, Nationwide says', 300),
];

test('tonight: the Iran strikes and missile salvos become major headlines, each from 3+ sources', () => {
  const a = load(fx.now), th = a.buildThreads([...posts, ...market]);
  const maj = th.filter((t) => t.major);
  assert.ok(maj.length >= 3, `majors: ${maj.length}`);
  assert.ok(maj.every((t) => t.src3 >= 3));
  const heads = maj.map((t) => a.firstLine(a.hText(t.head)));
  assert.ok(heads.some((x) => /missile/i.test(x) && /israel/i.test(x)), heads.join(' | '));
  assert.ok(heads.some((x) => /kuwait/i.test(x)), heads.join(' | '));
  assert.ok(heads.some((x) => /(strikes?|struck)\b/i.test(x) && /iran/i.test(x) && !/missile/i.test(x)), heads.join(' | ')); // the US/Israeli strikes on Iran
  // headlines lose the emoji prefixes ("🇺🇸🇮🇷🇮🇱⚡- Renewed…")
  assert.ok(heads.every((x) => /^[A-Z"“]/.test(x)), heads.join(' | '));
  // no ordinary market story is major
  assert.ok(!maj.some((t) => t.all.some((p) => p.src === 'news')));
  // majors outrank the market news
  const imp = (t) => a.importance(t), top = Math.max(...th.filter((t) => !t.major).map(imp));
  assert.ok(maj.every((t) => imp(t) > top));
});
test('a major card shows the source count, the newest reports and the unconfirmed label', () => {
  const a = load(fx.now), t = a.buildThreads(posts).filter((x) => x.major).sort((x, y) => y.src3 - x.src3)[0];
  const html = a.storyCard(t);
  assert.match(html, /class="sc[^"]* major"/); assert.match(html, new RegExp(`Major · ${t.src3} sources`));
  assert.match(html, /<ul class="devs">/);
  // this one includes Market Feed and Mannie Fabian, so it is not only war monitors
  assert.doesNotMatch(html, /Unconfirmed/);
});
test('a story carried only by war monitors is marked unconfirmed', () => {
  const a = load(fx.now);
  const only = posts.filter((p) => ['rnintel', 'GeoPWatch', 'warmonitors', 'clashreport'].includes(p.src));
  const t = a.buildThreads([...only, ...market]).find((x) => x.major && /kuwait/i.test(a.hText(x.head)));
  assert.ok(t); assert.match(a.storyCard(t), /Unconfirmed/);
});
test('an hour later with no new reports, nothing is major any more', () => {
  const a = load('2027-01-02T04:00:00Z');
  assert.equal(a.buildThreads([...posts, ...market]).filter((t) => t.major).length, 0);
});
test('majors only look at the last 3 hours: an old story sharing a name (Trump) does not take over the headline', () => {
  const a = load(fx.now);
  const old = ['Reuters', 'Bloomberg', 'CNBC', 'Financial Times', 'BBC', 'WatcherGuru'].map((s, i) => ({ ...h(200 + i, s, `Taiwan president says 'Taiwan is Taiwan, China is China' after Trump remark`, 20 * 60 + i * 10), ...(s === 'WatcherGuru' ? { src: s, kind: 'post' } : {}) }));
  const maj = a.findMajors([...posts, ...market, ...old]);
  assert.ok(maj.length >= 3);
  assert.ok(maj.every((t) => !t.all.some((p) => /Taiwan/.test(p.text))));
});
test('a normal news day with a busy digest has no major headline', () => {
  const a = load(fx.now);
  const digest = ['CNBC', 'Reuters', 'Bloomberg', 'MarketWatch', 'Nasdaq', 'BBC'].map((s, i) => h(100 + i, s, `Market News Digest: stocks, bonds and gold ${['rise', 'slip', 'steady', 'mixed', 'flat', 'edge up'][i]}`, 10 + i * 5));
  assert.equal(a.buildThreads([...market, ...digest]).filter((t) => t.major).length, 0);
});
test('tags and prefixes: "⚡️#BREAKING" becomes a flag, flags and bolts drop from the text', () => {
  const a = load(fx.now);
  assert.deepEqual(a.splitTag('⚡️#BREAKING Iranian missiles towards Tel Aviv now'), { tag: 'BREAKING', body: 'Iranian missiles towards Tel Aviv now' });
  assert.deepEqual(a.splitTag('#NEW 🇮🇷 - The IRGC has published footage'), { tag: '', body: '🇮🇷 - The IRGC has published footage' });
  assert.equal(a.splitTag('New York Fed survey shows').body, 'New York Fed survey shows');
  assert.equal(a.hText({ text: '🇺🇸🇮🇷🇮🇱⚡- Renewed US/Israeli airstrikes on Shiraz, Iran.' }), 'Renewed US/Israeli airstrikes on Shiraz, Iran.');
});
test('World category: wars and attacks, not trade wars', () => {
  const a = load(fx.now);
  assert.ok(a.inCat({ text: 'SIRENS SOUND IN KUWAIT - STATE NEWS AGENCY' }, 'world'));
  assert.ok(a.inCat({ text: 'Bitcoin falls under $47,000 as US, Israel and Iran resume war' }, 'world'));
  assert.ok(!a.inCat({ text: 'US-China trade war escalates as tariffs rise' }, 'world'));
  assert.ok(a.inCat({ text: 'anything', cats: ['world'] }, 'world'));
});
test('live posts merge with the saved feed: no copies, newest first', () => {
  const a = load(fx.now);
  a.NEWS.saved = [posts[5], market[0]];
  a.NEWS.live.set(posts[0].id, posts[0]); a.NEWS.live.set(posts[5].id, posts[5]);
  a.mergeNews();
  assert.deepEqual(a.NEWS.items.map((p) => p.id), [posts[0].id, posts[5].id, market[0].id]);
});
