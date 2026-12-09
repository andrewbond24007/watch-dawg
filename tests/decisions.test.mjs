import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFed, parseBoe, parseEcb, frac, recentMeeting } from '../lib/decisions.mjs';

test('fractions in Fed statements', () => {
  assert.equal(frac('3-1/2'), 3.5); assert.equal(frac('3-3/4'), 3.75); assert.equal(frac('1/4'), 0.25); assert.equal(frac('4'), 4);
});
test('Fed: cut, hold and hike wording', () => {
  assert.deepEqual(parseFed('<p>In support of its goals and in light of the shift in the balance of risks, the Committee decided to lower the target range for the federal funds rate by 1/4 percentage point to 3-1/2 to 3-3/4 percent.</p>'), { lo: 3.5, hi: 3.75, value: 3.75, change: -25 });
  assert.deepEqual(parseFed('the Committee decided to maintain the target range for the federal funds rate at 3-3/4 to 4 percent.'), { lo: 3.75, hi: 4, value: 4, change: 0 });
  assert.deepEqual(parseFed('the Committee decided to raise the target range for the federal funds rate by 1/2 percentage point to 4-1/4 to 4-1/2 percent'), { lo: 4.25, hi: 4.5, value: 4.5, change: 50 });
  assert.equal(parseFed('Minutes of the Federal Open Market Committee'), null);
});
test('BoE: news title and summary wording', () => {
  assert.deepEqual(parseBoe('Bank Rate reduced to 3.75% - December 2025'), { value: 3.75, dir: -1 });
  assert.deepEqual(parseBoe('Bank Rate maintained at 4% - November 2025'), { value: 4, dir: 0 });
  assert.deepEqual(parseBoe('The Monetary Policy Committee (MPC) voted by a majority of 5–4 to reduce Bank Rate by 0.25 percentage points, to 3.5%.'), { value: 3.5, dir: -1 });
});
test('ECB: hold and cut wording', () => {
  assert.deepEqual(parseEcb('The Governing Council today decided to keep the three key ECB interest rates unchanged.'), { hold: true, dir: 0 });
  assert.deepEqual(parseEcb('Accordingly, the interest rates on the deposit facility, the main refinancing operations and the marginal lending facility will be decreased to 1.75%, 1.90% and 2.15% respectively'), { value: 1.75, dir: -1 });
});
test('the meeting being decided about now', () => {
  const L = ['2026-12-09T14:00:00-05:00', '2027-01-27T14:00:00-05:00'];
  assert.equal(recentMeeting(L, Date.parse('2026-12-09T18:59:30Z')), L[0]); // a minute before
  assert.equal(recentMeeting(L, Date.parse('2026-12-09T18:50:00Z')), null);
  assert.equal(recentMeeting(L, Date.parse('2026-12-10T10:00:00Z')), L[0]);
});
