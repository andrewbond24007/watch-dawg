// Recomputes the news mood from the saved archive and the latest FinBERT scores (run right after scripts/finbert.py,
// so today's score reflects headlines FinBERT has just read). No network.
import fs from 'node:fs';
import path from 'node:path';
import { updateMood, calScore } from '../lib/sentiment.mjs';
const dir = process.argv[2] || 'data-branch', rd = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return d; } };
const arch = rd('news-archive.json', null), prev = rd('news-mood.json', null);
if (!arch?.items?.length || !prev) process.exit(0);
const mood = updateMood(prev, arch.items, Date.now(), rd('finbert.json', { s: {} }).s || {});
for (const m of Object.values(mood.days)) m.s = calScore(m, mood.cal);
fs.writeFileSync(path.join(dir, 'news-mood.json'), JSON.stringify(mood));
const t = mood.days[new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' })];
console.log(`mood: today ${t?.s ?? '-'} (FinBERT ${t?.sFb ?? '-'}, words ${t?.sLex ?? '-'}), weights FinBERT ${mood.cal.w}`);
