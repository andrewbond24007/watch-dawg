import test from 'node:test';
import assert from 'node:assert/strict';
import { dailySd } from '../lib/vol.mjs';
test('daily volatility', () => {
  const c = [100]; for (let i = 0; i < 60; i++) c.push(c.at(-1) * (i % 2 ? 1.02 : 0.98));
  const v = dailySd(c); assert.ok(v > 1.9 && v < 2.1, String(v)); assert.equal(dailySd([1, 2]), null);
});
