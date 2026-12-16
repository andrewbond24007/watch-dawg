import test from 'node:test';
import assert from 'node:assert/strict';
import { freshness, weekdaysSince, judge, updateTrack } from '../lib/freshness.mjs';
import { windows, zoned, localDay } from '../lib/releases.mjs';
import { sigOf } from '../scripts/watch.mjs';

const T = (s) => Date.parse(s);
test('weekdays missing before today, weekends not counted', () => {
  assert.equal(weekdaysSince('2026-11-26', T('2026-12-01T09:00Z')), 2); // Fri, Mon
  assert.equal(weekdaysSince('2026-11-30', T('2026-12-01T09:00Z')), 0);
});
test('time zones: wall clock to instant, both sides of the clock change', () => {
  assert.equal(new Date(zoned('2026-12-03', '08:30', 'America/New_York')).toISOString(), '2026-12-03T13:30:00.000Z');
  assert.equal(new Date(zoned('2026-07-02', '08:30', 'America/New_York')).toISOString(), '2026-07-02T12:30:00.000Z');
  assert.equal(new Date(zoned('2026-07-02', '09:30', 'Europe/London')).toISOString(), '2026-07-02T08:30:00.000Z');
  assert.deepEqual(localDay(T('2026-12-01T02:00Z'), 'America/New_York'), { ymd: '2026-11-30', dow: 1 });
});
test('age rule: monthly figure is due, then late', () => {
  const s = { date: '2026-09-01', max: 100 };
  assert.equal(judge(s, {}, T('2026-11-20')).state, 'ok');
  assert.equal(judge(s, {}, T('2026-12-03')).state, 'due');
  const j = judge(s, {}, T('2026-12-15')); assert.equal(j.state, 'late'); assert.equal(j.since.slice(0, 10), '2026-12-10');
});
test('release rule: late when the named release passed and nothing new arrived', () => {
  const list = [{ key: 'r:inflation:uscpi', date: '2026-10-01', next: '2026-12-10T13:30:00Z', max: 75 }];
  let tr = updateTrack({}, list, T('2026-12-05'));
  assert.equal(tr['r:inflation:uscpi'].rel, '2026-12-10T13:30:00Z');
  // the data's next moves on to January once December's time has passed, but the awaited release is kept
  const list2 = [{ ...list[0], next: '2027-01-13T13:30:00Z' }];
  tr = updateTrack(tr, list2, T('2026-12-10T14:00Z'));
  assert.equal(judge(list2[0], tr['r:inflation:uscpi'], T('2026-12-10T14:00Z')).state, 'due');
  assert.equal(judge(list2[0], tr['r:inflation:uscpi'], T('2026-12-10T18:00Z')).state, 'late');
  // November's figure arrives: on time again, waiting for January
  const list3 = [{ ...list2[0], date: '2026-11-01' }];
  tr = updateTrack(tr, list3, T('2026-12-10T18:05Z'));
  assert.equal(judge(list3[0], tr['r:inflation:uscpi'], T('2026-12-10T18:05Z')).state, 'ok');
  assert.equal(tr['r:inflation:uscpi'].rel, '2027-01-13T13:30:00Z');
});
test('freshness over app files', () => {
  const files = {
    health: { sections: [{ id: 'housing', title: 'Housing', regions: [{ id: 'uk', name: 'UK', metrics: [{ id: 'uk_tx', short: 'Sales', freq: 'M', date: '2026-08-01' }, { id: 'uk_appr', short: 'Approvals', freq: 'M', date: '2026-10-01' }] }] }] },
    cds: { names: { coreweave: { label: 'CoreWeave', daily: [['2026-11-24', 1350, 4]] } } },
  };
  const { fresh } = freshness(files, {}, T('2026-12-01T09:00Z'));
  assert.equal(fresh['h:uk_tx'].state, 'late'); assert.deepEqual(fresh['h:uk_tx'].at, ['09:30', 'Europe/London']);
  assert.equal(fresh['h:uk_appr'].state, 'ok');
  assert.equal(fresh['cds:coreweave'].state, 'late'); assert.match(fresh['cds:coreweave'].why, /no 5-year trades/);
});
test('release windows: exact dates, weekly slots, overdue figures', () => {
  const t0 = T('2026-12-03T00:00Z'), t1 = T('2026-12-04T00:00Z');
  const w = windows(t0, t1, { lists: { FOMC: [], US_CPI: [], HEALTH: [], SCHEDULE: [] }, rates: { mortgages: [{ id: 'us30m', next: '2026-12-03T12:00:00-05:00' }] },
    fresh: { 'h:uk_tx': { name: 'UK: Sales', state: 'late', at: ['09:30', 'Europe/London'] } } });
  const by = (n) => w.find((x) => x.name.includes(n));
  assert.equal(new Date(by('jobless').at).toISOString(), '2026-12-03T13:30:00.000Z');
  assert.equal(new Date(by('Freddie').at).toISOString(), '2026-12-03T17:00:00.000Z'); assert.deepEqual(by('Freddie').jobs, ['rates', 'health']);
  assert.equal(new Date(by('Overdue').at).toISOString(), '2026-12-03T09:30:00.000Z'); assert.equal(by('Overdue').sig, 'h:uk_tx');
  assert.ok(by('balance sheet')); assert.ok(!w.some((x) => x.name.includes('EIA'))); // Wednesdays only
  assert.ok(w.every((x) => x.from < x.to && x.to > x.at));
});
test('release fingerprints change when the figure does', () => {
  const files = { 'health.json': { sections: [{ regions: [{ metrics: [{ id: 'uk_tx', date: '2026-09-01', value: -3 }] }] }] }, 'rates.json': { inflation: [{ id: 'uscpi', date: '2026-10-01', value: 3.1 }] } };
  const rd = (f) => files[f];
  const a = sigOf('h:uk_tx;r:inflation:uscpi', rd);
  files['rates.json'].inflation[0] = { id: 'uscpi', date: '2026-11-01', value: 3.0 };
  assert.notEqual(sigOf('h:uk_tx;r:inflation:uscpi', rd), a);
});
test('a CDS level far from the news is flagged', () => {
  const files = { cds: { names: { cw: { label: 'CoreWeave', daily: [['2026-12-15', 53, 4]], points: [{ date: '2026-12-13', bp: 1194 }] } } } };
  const f = freshness(files, {}, Date.parse('2026-12-16T12:00Z')).fresh['cds:cw'];
  assert.equal(f.state, 'late'); assert.match(f.why, /news put it at 1194/);
});
