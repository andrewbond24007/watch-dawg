// Gemini (Google's free tier, GEMINI_KEY) writes the app's plain-English layer: a market brief, takeaways for Macro and
// the AI bubble, explanations of fresh data releases and of unusual moves. One call per full refresh, and only when
// the inputs have changed, so usage stays a small fraction of the free allowance. Everything it says is grounded in
// the figures and headlines passed in; it is told not to add facts of its own.
import crypto from 'node:crypto';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
// the "flash" models the key can use, newest first (fast, and on the free tier), falling back to a known name
export async function pickModel(key) {
  try {
    const j = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(10000) }).then((r) => r.json());
    const ok = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, '')).filter((n) => /^gemini-[\d.]+-flash$/.test(n));
    const lite = (j.models || []).map((m) => m.name.replace(/^models\//, '')).filter((n) => /^gemini-[\d.]+-flash-lite$/.test(n) && (j.models.find((m) => m.name.endsWith(n))?.supportedGenerationMethods || []).includes('generateContent'));
    ok.sort((a, b) => parseFloat(b.slice(7)) - parseFloat(a.slice(7))); lite.sort((a, b) => parseFloat(b.slice(7)) - parseFloat(a.slice(7)));
    // newest flash first, then the two before it, then flash-lite: busy models are tried in turn
    return [...ok.slice(0, 3), ...lite.slice(0, 1)];
    if (ok.length) return ok;
  } catch (e) { /* use the fallback */ }
  return ['gemini-2.5-flash'];
}
// try each model until one answers (Google's free tier sometimes reports a model as overloaded)
export async function generateAny(key, models, prompt) {
  let err;
  for (const m of models) { try { return { model: m, out: await generate(key, m, prompt) }; } catch (e) { err = e; if (!/50[03]|overload|demand|unavailable|429/i.test(e.message)) break; } }
  throw err;
}
export async function generate(key, model, prompt) {
  // keep "thinking" short: this is summarising, not puzzle-solving, and it keeps the call quick
  const think = /^gemini-2\.5/.test(model) ? { thinkingConfig: { thinkingBudget: 512 } } : /^gemini-[3-9]/.test(model) ? { thinkingConfig: { thinkingLevel: 'low' } } : {};
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3, responseMimeType: 'application/json', ...think } };
  let last = '';
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${BASE}/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      const txt = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      try { return JSON.parse(txt.replace(/^```json\s*|```\s*$/g, '')); } catch (e) { last = 'bad JSON'; }
    } else last = `${r.status} ${j.error?.message || ''}`.slice(0, 160);
    if (r.status === 400 || r.status === 403 || r.status === 0) break;
    await new Promise((z) => setTimeout(z, 5000 * (i + 1))); // rate limit or busy: wait and retry
  }
  throw new Error('Gemini: ' + last);
}
export const hashOf = (x) => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 16);

export function buildPrompt(inp) {
  return `You write the plain-English layer of WatchDawg, a personal market-watch app for one reader in Northern Ireland (UK).
Use ONLY the data below. Do not add facts, prices, dates or events that are not in it. If something isn't in the data, leave it out.
Style: British English, plain words, short sentences, no hype, no investment advice, no "you should". Name the figures that matter.
Times are UK time. Today is ${inp.now}.

Return JSON with exactly these keys:
{
 "brief": {"headline": "one sentence, the single most important thing in markets right now",
           "bullets": ["4 to 6 bullets: what is moving and why, each naming the asset and the figure"],
           "watch": ["2 or 3 bullets: scheduled events in the next few days worth watching, with day"]},
 "macro": "2 sentences: what central banks, inflation, recession risk and liquidity together say right now",
 "ai": "2 sentences: what AI share prices, big tech spending and credit default swaps together say about the AI boom",
 "housing": "1 or 2 sentences on the UK and Northern Ireland housing picture from the data",
 "releases": [{"title": "exact title from RELEASES", "text": "1 or 2 sentences: what the figure means against the forecast and previous, and why it matters"}],
 "movers": [{"sym": "exact symbol from UNUSUAL", "text": "1 sentence: the likeliest reason from the headlines, or say no clear news reason"}]
}

MARKETS (each asset's latest session move, which at weekends is Friday's; z = how many normal days the move is):
${JSON.stringify(inp.markets)}
UNUSUAL:
${JSON.stringify(inp.unusual)}
HEADLINES (latest first, from news wires and fast market feeds):
${inp.headlines.map((h) => '- ' + h).join('\n')}
CENTRAL BANKS AND RATES:
${JSON.stringify(inp.rates)}
RECESSION RADAR, LIQUIDITY, STABLECOINS:
${JSON.stringify(inp.risk)}
AI BOOM (shares, capex, credit default swaps):
${JSON.stringify(inp.ai)}
HOUSING:
${JSON.stringify(inp.housing)}
NEWS MOOD: ${JSON.stringify(inp.mood)}
RELEASES (out in the last 2 days, actual vs forecast):
${JSON.stringify(inp.releases)}
COMING UP (next 7 days):
${JSON.stringify(inp.upcoming)}`;
}
