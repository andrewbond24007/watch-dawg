import test from 'node:test';
import assert from 'node:assert/strict';
import { fcClient, FC_CAP } from '../lib/firecrawl.mjs';
import { parseKastle, parseTrepp } from '../netlify/functions/health.mjs';

test('Firecrawl stays inside the monthly cap and the daily gap', async () => {
  const calls = [];
  globalThis.fetch = async (u, o) => { calls.push(u); return { ok: true, status: 200, json: async () => ({ success: true, data: { markdown: 'x', metadata: { statusCode: 200, creditsUsed: 1 } } }) }; };
  const now = Date.parse('2026-12-17T12:00Z');
  let fc = fcClient('k', {}, now);
  assert.equal(await fc.scrape('kastle', 'https://a'), 'x');
  assert.equal(await fc.scrape('kastle', 'https://a'), null); // same day: no second read
  fc = fcClient('k', { ...fc.state() }, now + 21 * 3600e3);
  assert.equal(await fc.scrape('kastle', 'https://a'), 'x'); // next day: allowed
  fc = fcClient('k', { month: '2026-12', used: FC_CAP, last: {}, log: [] }, now);
  assert.equal(await fc.scrape('trepp', 'https://b'), null); // cap reached
  fc = fcClient('k', { month: '2026-11', used: FC_CAP, last: {}, log: [] }, now);
  assert.equal(fc.state().used, 0); // a new month starts again
  assert.equal(fcClient(null, {}, now).state().used, 0);
  assert.equal(calls.length, 2);
});
test('Kastle: current and older wording', () => {
  const t = 'Kastle Occupancy Barometer report: Week ending December 9, 2026. The national average occupancy in Class A+ buildings rose 2.4 points to 80.8%. The peak day for all building classes was Tuesday, December 8, at an average of 66.4%. The national average occupancy in the Kastle Occupancy Barometer was up last week, rising 1.7 points to 56.6% from 54.9%.';
  assert.deepEqual(parseKastle(t), { value: 56.6, prev: 54.9, peak: 66.4, date: '2026-12-09' });
  assert.equal(parseKastle('a national average occupancy of 52.3%, up 0.8 points', new Date('2026-06-10')).value, 52.3);
});
test('Trepp: November 2026 report', () => {
  const t = 'The Trepp commercial mortgage-backed securities (CMBS) delinquency rate fell 14 basis points to 7.73% in November 2026. The largest newly delinquent loans spanned office, mixed-use, and retail collateral: a $785 million office loan in Manhattan. Office fell 46 basis points to 11.87% as cures outweighed new delinquencies.';
  assert.deepEqual(parseTrepp(t), { date: '2026-11-01', overall: 7.73, office: 11.87, matured: null });
});
