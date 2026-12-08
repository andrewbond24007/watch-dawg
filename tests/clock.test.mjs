// market clock rules from js/clock.js, run against fixed dates (UK time)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const code = fs.readFileSync(new URL('../js/clock.js', import.meta.url), 'utf8');
function clockAt(iso) {
  process.env.TZ = 'Europe/London';
  const Real = Date, fixed = new Real(iso).getTime();
  class D extends Real { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } }
  const els = {}; const $ = (id) => (els[id] ||= { innerHTML: '', textContent: '', className: '', appendChild() {}, querySelector() { return null; } });
  const doc = { createElement: () => ({ style: {} }), getElementById: () => null };
  return new Function('Date', '$', 'document', 'getComputedStyle', 'window', `${code}; clock(); return {
    state: $('state').innerHTML.replace(/<[^>]+>/g, ''), countdown: $('countdown').textContent, open: $('lamp').className.includes('open'),
    sess: $('futs').textContent };`)(D, $, doc);
}
test('Sunday afternoon: closed for the weekend, opens tomorrow, futures open tonight', () => {
  const c = clockAt('2026-11-22T16:41:00Z');
  assert.equal(c.state, 'Wall Street is closed for the weekend'); assert.equal(c.countdown, 'Reopens in 8h 19m'); // the overnight session from 8pm New York assert.equal(c.open, false);
  assert.match(c.sess, /Futures open in 6h 19m/);
});
test('Monday during the session: open, closes in the evening', () => {
  const c = clockAt('2026-11-23T15:00:00Z');
  assert.equal(c.open, true); assert.match(c.countdown, /^Core hours end in 6h 00m$/);
});
test('Wednesday before Thanksgiving: warns that tomorrow is closed', () => {
  assert.match(clockAt('2026-11-25T15:00:00Z').state, /closed tomorrow for Thanksgiving/);
});
test('Thanksgiving: closed for the holiday, futures trade until 1pm New York', () => {
  const c = clockAt('2026-11-26T15:00:00Z');
  assert.equal(c.state, 'Wall Street is closed for Thanksgiving'); assert.equal(c.open, false);
  assert.match(c.sess, /Futures pause in 3h 00m/);
});
test('Day after Thanksgiving: early close at 1pm New York (18:00 UK)', () => {
  const c = clockAt('2026-11-27T15:00:00Z');
  assert.match(c.state, /early finish/); assert.equal(c.countdown, 'Core hours end in 3h 00m');
});
test('Christmas Day: futures shut all day', () => {
  assert.doesNotMatch(clockAt('2026-12-25T15:00:00Z').sess, /Futures (trading|pause)/);
});
test('Just after UK midnight on Sunday night: bar still shows Monday sessions', () => {
  // band children are created via document.createElement; count them through a stub
  process.env.TZ = 'Europe/London';
  const code2 = fs.readFileSync(new URL('../js/clock.js', import.meta.url), 'utf8');
  const Real = Date, fixed = new Real('2026-11-23T00:31:00Z').getTime();
  class D extends Real { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } }
  const kids = []; const els = {}; const $ = (id) => (els[id] ||= { innerHTML: '', textContent: '', className: '', appendChild(c) { if (id === 'band') kids.push(c); }, querySelector() { return null; } });
  new Function('Date', '$', 'document', 'getComputedStyle', 'window', `${code2}; clock();`)(D, $, { createElement: () => ({ style: {} }), getElementById: () => null });
  const open = kids.find((k) => k.style.background === 'var(--reg)');
  assert.ok(open, 'regular session drawn'); assert.equal(open.style.left, (870 / 14.4) + '%'); // 14:30 UK
});

test('23/5: open after hours and overnight, only the 8-9pm New York break and weekends are closed', () => {
  assert.match(clockAt('2026-12-08T22:30:00Z').countdown, /^Break in 2h 30m, back tomorrow 02:00$/);
  const br = clockAt('2026-12-09T01:30:00Z'); assert.equal(br.open, false); assert.match(br.state, /Daily break/); assert.equal(br.countdown, 'Reopens in 30m');
  const ni = clockAt('2026-12-09T03:00:00Z'); assert.equal(ni.open, true); assert.match(ni.state, /night session/);
  assert.match(clockAt('2026-12-11T23:00:00Z').countdown, /^Closes in 2h 00m$/); // Friday: no night session
  assert.equal(clockAt('2026-12-12T12:00:00Z').countdown, 'Reopens Mon 02:00');
});
