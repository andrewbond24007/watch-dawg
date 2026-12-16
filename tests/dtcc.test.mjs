import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseCsv, printsFrom, levelOf, buildDaily, upfrontToSpread, dtccUrl } from '../lib/dtcc.mjs';

const rows = parseCsv(fs.readFileSync(new URL('./fixtures/dtcc-sample.csv', import.meta.url), 'utf8'));

test('url for a day', () => assert.match(dtccUrl('2026-11-24'), /SEC_CUMULATIVE_CREDITS_2026_11_24\.zip$/));
test('upfront converts to a spread', () => {
  assert.equal(Math.round(upfrontToSpread(0, 0.01, 5) * 1e4), 100);
  const s = upfrontToSpread(0.1, 0.01, 5) * 1e4; assert.ok(s > 320 && s < 380, String(s));
});
test('prints: tracked names only, five-year, loan swaps and terminations dropped', () => {
  const p = printsFrom(rows);
  assert.ok(p.oracle && p.nvidia && p.alphabet && p.amazon);
  assert.ok(!p.broadcom.q.some((v) => v < 5), 'mis-keyed 1 bp quote dropped');
});
test('levels match the quoted prints and known levels', () => {
  const d = buildDaily({ '2026-11-24': printsFrom(rows) }, { broadcom: [{ date: '2026-08-21', bp: 122 }] });
  const lv = (id) => d[id][0][1];
  assert.ok(Math.abs(lv('nvidia') - 143) < 3, String(lv('nvidia')));
  assert.ok(Math.abs(lv('alphabet') - 97) < 3);
  assert.ok(Math.abs(lv('amazon') - 99) < 3);
  assert.ok(lv('oracle') > 330 && lv('oracle') < 390, String(lv('oracle')));
  assert.ok(lv('broadcom') > 150, String(lv('broadcom')));
});
test('sign follows the previous level', () => {
  assert.equal(levelOf({ q: [], c: [[190, 20]] }, 30)[0], 20);
  assert.equal(levelOf({ q: [], c: [[190, 20]] }, 150)[0], 190);
});
test('a lone off-scale print is skipped and does not flip the next day', () => {
  const d = buildDaily({ '2026-11-17': { x: { q: [49], c: [] } }, '2026-11-18': { x: { q: [], c: [[13075, 13000]] } }, '2026-11-19': { x: { q: [], c: [[166, 52]] } } });
  assert.deepEqual(d.x.map((r) => r[1]), [49, 52]);
});
test('other maturities stand in for a day without 5-year trades, scaled by the name ratio', () => {
  // 5-year at 1300 while the 2-year trades at 1000 (ratio 1.3) on two days; then a day with only 2-year trades
  const day = (five, two) => ({ _t: 1, cw: { q: five ? [five] : [], c: [], o: [[2.1, two]] } });
  const d = buildDaily({ '2026-11-20': day(1300, 1000), '2026-11-23': day(1320, 1010), '2026-11-24': day(1350, 1040), '2026-11-30': day(null, 1060) });
  const last = d.cw.at(-1);
  assert.equal(last[0], '2026-11-30'); assert.equal(last[3], 2);
  assert.ok(Math.abs(last[1] - 1060 * 1.3) < 15, String(last[1]));
});
test('no stand-in without a known ratio', () => {
  const d = buildDaily({ '2026-11-20': { _t: 1, x: { q: [200], c: [] } }, '2026-11-23': { _t: 1, x: { q: [], c: [], o: [[3, 150]] } } });
  assert.deepEqual(d.x.map((r) => r[0]), ['2026-11-20']);
});
test('upfront readings follow the news, not a wrong first guess', () => {
  // pairs read ~1,200 one way and ~60 the other; one bad quoted print at 20 bp and a news report at 1,194
  const days = {};
  ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07'].forEach((d, i) => { days[d] = { _t: 1, cw: { q: i === 1 ? [20.5] : [], c: [[1200 + i * 10, 60 - i], [1210 + i * 10, 58 - i], [1190 + i * 10, 62 - i]] } }; });
  const d = buildDaily(days, { cw: [{ date: '2026-12-05', bp: 1194 }] });
  assert.ok(d.cw.every((r) => r[1] > 1000), JSON.stringify(d.cw));
});
