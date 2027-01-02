import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPost, parseTg, CHANNELS } from '../netlify/functions/news.mjs';
import newsLive, { tgLatest, LIVE, LIVE_RSS, _mem } from '../netlify/functions/news-live.mjs';

const post = (ch, id, time, html, photo = '') => `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="${ch}/${id}">${photo}<div class="tgme_widget_message_text js-message_text" dir="auto">${html}</div><a class="tgme_widget_message_date"><time datetime="${time}" class="time">01:34</time></a></div></div>`;

test('clean-up: War Monitor ads, Geopolitics Watch sign-off, Al Jazeera dots, invisible marks', () => {
  assert.equal(cleanPost('⚡️More missiles at northern Israel now<br/><br/>💧 Rainbet.com the #1 Non-KYC Crypto Casino &amp; Sportsbook @rainbetcom +18'), '⚡️More missiles at northern Israel now');
  assert.equal(cleanPost('🇮🇷❌🇮🇱 - Footage of reported impact on Israel.<br/><br/>@GeoPWatch'), '🇮🇷❌🇮🇱 - Footage of reported impact on Israel.');
  assert.equal(cleanPost('Iran war live: US, Israel launch fresh air strikes<br/>.<br/>The US and Israel launch fresh air strikes'), 'Iran war live: US, Israel launch fresh air strikes\nThe US and Israel launch fresh air strikes');
  assert.equal(cleanPost('&lrm;NEW: US says tariffs on Canadian vehicles rise<br/>&lrm;<br/>&lrm;Read: https://insiderpaper.com/x'), 'NEW: US says tariffs on Canadian vehicles rise');
});
test('clean-up: a post that is only a link or emoji is skipped', () => {
  assert.equal(cleanPost('⚡️<br/><a href="https://x.com/a">x.com/cym27s/status/…</a>'), '');
  assert.equal(cleanPost('🚨🚨🚨'), '');
});
test('world channels are in the full feed with the world category', () => {
  const wm = CHANNELS.find((c) => c[0] === 'warmonitors');
  assert.deepEqual(wm, ['warmonitors', 2, 'world']);
  assert.ok(LIVE.some(([c, cat]) => c === 'clashreport' && cat === 'world'));
  assert.ok(LIVE.some(([c]) => c === 'marketfeed'));
});
test('live reader: newest posts first, n at most, same shape as the full feed', () => {
  const h = '<html>' + [1, 2, 3, 4].map((i) => post('rnintel', 70780 + i, `2027-01-02T01:3${i}:00+00:00`, `Post ${i}: renewed airstrikes on Shiraz, Iran`)).join('') + '</html>';
  const r = tgLatest(h, 'rnintel', 'world', 3);
  assert.deepEqual(r.map((p) => p.id), ['rnintel/70784', 'rnintel/70783', 'rnintel/70782']);
  assert.equal(r[0].link, 'https://t.me/rnintel/70784'); assert.deepEqual(r[0].cats, ['world']); assert.equal(r[0].time, '2027-01-02T01:34:00.000Z');
  // the full-feed parser reads the same posts with the same ids and text
  const full = parseTg(h, 'rnintel', 'world');
  assert.equal(full.find((p) => p.id === 'rnintel/70784').text, r[0].text);
});
test('live reader: photo of the post itself, not a neighbour', () => {
  const ph = `<a class="tgme_widget_message_photo_wrap" style="width:800px;background-image:url('https://cdn4.telesco.pe/file/abc.jpg')"></a>`;
  const h = post('clashreport', 1, '2027-01-02T01:20:00+00:00', 'Air raid sirens sounding across Kuwait', ph) + post('clashreport', 2, '2027-01-02T01:26:00+00:00', 'Trump: news conference tomorrow at Mar-a-Lago');
  const [b, a] = tgLatest(h, 'clashreport');
  assert.equal(b.img, null); assert.equal(a.img, 'https://cdn4.telesco.pe/file/abc.jpg');
});

test('live endpoint: fetches at most 8 sources a call, serves the rest from memory, and drops old posts', async () => {
  _mem.clear();
  const now = Date.now(), iso = (m) => new Date(now - m * 60e3).toISOString();
  const calls = [], real = globalThis.fetch;
  globalThis.fetch = async (u) => {
    calls.push(u);
    if (u.includes('bbci')) return new Response(`<rss><item><title>Explosions heard in Tehran</title><link>https://bbc.co.uk/1</link><pubDate>${new Date(now - 5 * 60e3).toUTCString()}</pubDate></item></rss>`);
    const ch = u.split('/s/')[1];
    return new Response(post(ch, 1, iso(24 * 60), 'Old news from yesterday about something') + post(ch, 2, iso(3), `${ch}: Iranian missile launches towards northern Israel`));
  };
  try {
    const j1 = await (await newsLive()).json();
    assert.equal(calls.length, 8);
    assert.ok(j1.items.every((p) => now - Date.parse(p.time) < 12 * 3600e3));
    assert.equal(new Set(j1.items.map((p) => p.src === 'news' ? p.source : p.src)).size, 8);
    const j2 = await (await newsLive()).json();
    assert.equal(calls.length, LIVE.length + LIVE_RSS.length); // the remaining sources on the next call
    assert.ok(j2.items.some((p) => p.source === 'BBC' && p.cats[0] === 'world'));
    await newsLive(); assert.equal(calls.length, LIVE.length + LIVE_RSS.length); // nothing is read again within 25 seconds
    assert.equal(Object.keys(j2.sources).length, LIVE.length + LIVE_RSS.length);
  } finally { globalThis.fetch = real; _mem.clear(); }
});
test('live endpoint: fresh copies of the Worker start from different sources as time moves on', async () => {
  const real = globalThis.fetch, RealNow = Date.now, firsts = new Set();
  globalThis.fetch = async (u) => { firsts.add(u); return new Response(''); };
  try {
    for (let k = 0; k < 3; k++) { _mem.clear(); Date.now = () => 1_800_000_000_000 + k * 25e3; await newsLive(); }
    assert.equal(firsts.size, LIVE.length + LIVE_RSS.length); // three cold starts 25 s apart reach every source
  } finally { globalThis.fetch = real; Date.now = RealNow; _mem.clear(); }
});
test('live endpoint: a failing channel keeps its last posts and reports the error', async () => {
  _mem.clear();
  const real = globalThis.fetch;
  _mem.set('warmonitors', { at: 0, items: [{ id: 'warmonitors/9', src: 'warmonitors', kind: 'post', time: new Date().toISOString(), text: 'Sirens in Haifa', link: 'x' }] });
  globalThis.fetch = async () => new Response('blocked', { status: 429 });
  try {
    const j = await (await newsLive()).json();
    assert.equal(j.sources.warmonitors.err, 'HTTP 429');
    assert.ok(j.items.some((p) => p.id === 'warmonitors/9'));
  } finally { globalThis.fetch = real; _mem.clear(); }
});
