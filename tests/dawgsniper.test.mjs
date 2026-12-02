// DawgSniper tab helpers from js/dsutil.js (pure functions: escaping, URL checks, formatting, API normalising)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const code = fs.readFileSync(new URL('../js/dsutil.js', import.meta.url), 'utf8');
const U = new Function(`${code}; return DSU;`)();

test('escapes HTML in API strings', () => {
  assert.equal(U.esc('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(U.esc("a&b'c"), 'a&amp;b&#39;c');
  assert.equal(U.esc(null), '');
});

test('bot address: https only, http only for localhost, no credentials/query', () => {
  assert.deepEqual(U.checkBase('https://bot.example.com/'), { ok: true, url: 'https://bot.example.com' });
  assert.deepEqual(U.checkBase('  https://bot.example.com:8443/api//  '), { ok: true, url: 'https://bot.example.com:8443/api' });
  assert.equal(U.checkBase('http://localhost:8080').url, 'http://localhost:8080');
  assert.equal(U.checkBase('http://127.0.0.1:3000').ok, true);
  assert.equal(U.checkBase('http://bot.example.com').ok, false);
  assert.equal(U.checkBase('http://localhost.evil.com').ok, false);
  assert.equal(U.checkBase('javascript:alert(1)').ok, false);
  assert.equal(U.checkBase('ftp://x.com').ok, false);
  assert.equal(U.checkBase('https://user:pw@bot.example.com').ok, false);
  assert.equal(U.checkBase('https://bot.example.com/?x=1').ok, false);
  assert.equal(U.checkBase('not a url').ok, false);
  assert.equal(U.checkBase('').ok, false);
});

test('token: one header-safe line, "Bearer " prefix stripped', () => {
  assert.deepEqual(U.checkToken('Bearer abcdefgh123'), { ok: true, token: 'abcdefgh123' });
  assert.equal(U.checkToken('short').ok, false);
  assert.equal(U.checkToken('abc def ghi jkl').ok, false);
  assert.equal(U.checkToken('abcdefgh\r\nX-Evil: 1').ok, false);
});

test('explorer links only for well-formed addresses', () => {
  const sol = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', evm = '0x4ed4e862860bed51a9570b96d89af5e1b0efefed';
  assert.deepEqual(U.tokenLinks('solana', sol), { explorer: 'https://solscan.io/token/' + sol, dex: 'https://dexscreener.com/solana/' + sol });
  assert.equal(U.tokenLinks('base', evm).explorer, 'https://basescan.org/token/' + evm);
  assert.equal(U.tokenLinks('Base', evm).dex, 'https://dexscreener.com/base/' + evm);
  assert.equal(U.tokenLinks('base', sol), null);
  assert.equal(U.tokenLinks('solana', '"><script>'), null);
  assert.equal(U.tokenLinks('dogechain', evm), null);
  assert.equal(U.txLink('base', '0x' + 'a'.repeat(64)), 'https://basescan.org/tx/0x' + 'a'.repeat(64));
  assert.equal(U.txLink('base', 'javascript:alert(1)'), null);
  assert.equal(U.shortAddr(sol), 'DezX…B263');
  assert.equal(U.shortAddr(''), '—');
});

test('formatting: percentages, native amounts, durations, missing values', () => {
  assert.equal(U.fmtPct(12.345), '+12.3%');
  assert.equal(U.fmtPct(-4.21), '−4.2%');
  assert.equal(U.fmtPct(0.01), '0.0%');
  assert.equal(U.fmtPct(undefined), '—');
  assert.equal(U.fmtPct('abc'), '—');
  assert.equal(U.fmtNative(1.2844, 'solana'), '+1.284 SOL');
  assert.equal(U.fmtNative(-0.0123, 'base'), '−0.0123 ETH');
  assert.equal(U.fmtNative(0.5, 'unknownchain'), '+0.5000');
  assert.equal(U.fmtNative(null, 'solana'), '—');
  assert.equal(U.fmtDur(45), '45s');
  assert.equal(U.fmtDur(1260), '21m');
  assert.equal(U.fmtDur(7380), '2h 3m');
  assert.equal(U.fmtDur(3 * 86400 + 4 * 3600 + 5), '3d 4h');
  assert.equal(U.fmtDur(-1), '—');
  assert.equal(U.fmtUsd(0.000412), '$0.000412');
  assert.equal(U.fmtUsd(1234.5), '$1,235');
  const now = 1_800_000_000_000;
  assert.equal(U.fmtAgo(now / 1000 - 120, now), '2m ago');
  assert.equal(U.fmtAgo(now - 3000, now), 'now');
  assert.equal(U.fmtAgo(new Date(now - 3600e3).toISOString(), now), '1h ago');
  assert.equal(U.fmtAgo('garbage', now), '—');
  assert.equal(U.tone(2), 'up'); assert.equal(U.tone(-2), 'down'); assert.equal(U.tone(null), '');
});

test('backoff doubles from 15s and caps at 5 minutes', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 50].map(n => U.backoff(n)), [15e3, 30e3, 60e3, 120e3, 240e3, 300e3, 300e3]);
});

test('errors: 401 means wrong token, network failure mentions CORS', () => {
  assert.equal(U.explainError({ status: 401 }).kind, 'auth');
  assert.equal(U.explainError({ status: 500 }).kind, 'http');
  assert.equal(U.explainError({ kind: 'timeout' }).kind, 'timeout');
  assert.match(U.explainError({ kind: 'net' }).text, /CORS/);
});

test('normalize tolerates missing, odd and extra fields', () => {
  const empty = U.normalize(null);
  assert.deepEqual([empty.mode, empty.chains, empty.positions, empty.board, empty.trades, empty.decisions, empty.metrics], [null, [], [], [], [], [], []]);
  const d = U.normalize({
    mode: 'LIVE', uptimeSec: '90', extra: { anything: 1 },
    chains: [{ chain: 'solana', executor: 'jup', killSwitch: { tripped: true, until: 1 } }, { chain: 'base', paused: 'yes' }, 'junk', { executor: 'no chain' }],
    openPositions: [{ chain: 'solana', token: 'X', pnlPct: 'NaN', remainingFrac: 0.5 }, null],
    pnl: { today: { solana: 1.5, base: 'x' }, d7: 'bad' },
    leaderboard: [{ strategy: 's', split: 'SHADOW', trades: 3, label: 'Too Early' }],
    recentTrades: [{ side: 'BUY', token: '<b>' }],
    decisions: [{ action: 'skip', reason: 'r' }],
    metrics: { a: 1.234567, b: 'x', c: { nested: 1 }, d: null }
  });
  assert.equal(d.mode, 'live');
  assert.equal(d.uptimeSec, 90);
  assert.equal(d.chains.length, 2);
  assert.equal(d.chains[0].kill, true);
  assert.equal(d.chains[1].paused, false);
  assert.equal(d.positions.length, 2);
  assert.equal(d.positions[0].pnlPct, null);
  assert.deepEqual(d.pnlToday, [['solana', 1.5], ['base', null]]);
  assert.deepEqual(d.pnl7d, []);
  assert.equal(d.board[0].split, 'shadow');
  assert.equal(d.board[0].label, 'too early');
  assert.equal(d.trades[0].side, 'buy');
  assert.equal(d.trades[0].token, '<b>');
  assert.deepEqual(d.metrics, [['a', 1.2346], ['b', 'x'], ['d', '—']]);
  assert.equal(U.normalize({ mode: 'yolo' }).mode, null);
});

test("normalises the bot's actual /overview shape (open, trades, leaderboard object, chain pause flags)", () => {
  const d = U.normalize({
    mode: 'paper', uptimeSec: 60,
    chains: [{ chain: 'solana', executor: 'paper', manualPause: true, killSwitchPaused: false }, { chain: 'base', executor: 'paper', manualPause: false, killSwitchPaused: true }],
    open: [{ chain: 'solana', token: 'Mint1', strategy: 'survivor', mode: 'paper', entryPriceUsd: 0.001, priceUsd: 0.0012, pnlPct: 20, ageSec: 300, remainingFrac: 1 }],
    pnl: { today: { solana: 0.1 }, d7: { solana: 0.5 } },
    leaderboard: { real7d: [{ strategy: 'survivor', trades: 4, winRatePct: 50, expectancyPct: 3, profitFactor: 1.4, label: 'too early' }],
                   shadow7d: [{ strategy: 'momentum', trades: 31, winRatePct: 40, expectancyPct: 5, profitFactor: 1.6, label: 'proven' }] },
    trades: [{ chain: 'solana', token: 'Mint2', strategy: 'survivor', mode: 'paper', openedAt: 1000, closedAt: 2000, pnlPct: -10 }],
    decisions: [{ ts: 1, chain: 'solana', token: 'Mint3', action: 'reject', reason: 'REJECT liquidity' }],
  });
  assert.equal(d.positions.length, 1);
  assert.equal(d.positions[0].pnlPct, 20);
  assert.deepEqual(d.chains.map((c) => [c.paused, c.kill]), [[true, false], [false, true]]);
  assert.deepEqual(d.board.map((b) => [b.strategy, b.split]), [['survivor', 'real'], ['momentum', 'shadow']]);
  assert.equal(d.trades[0].ts, 2000);
  assert.equal(d.trades[0].side, 'sell');
  assert.equal(d.decisions.length, 1);
});
