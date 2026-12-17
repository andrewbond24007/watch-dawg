// Firecrawl (free plan: 1,000 credits a month), used sparingly and never past a hard monthly cap:
//  - a safety net for sources read from web pages (Trepp, Kastle): when the plain read stops finding the figure,
//    the page is read through Firecrawl instead, at most once a day per source;
//  - news-reported CDS levels: a web search a day for the two companies whose last news report is oldest, so the
//    DTCC reading always has a recent level to check against (see buildDaily in lib/dtcc.mjs).
// Not for sites that refuse automated access: a page answering 401/403/429 is left alone.
// Usage is kept in firecrawl.json on the data branch: { month, used, last: {name: iso}, log: [...] }.
const API = 'https://api.firecrawl.dev/v2';
export const FC_CAP = 600; // credits a month this app may spend (the free plan gives 1,000)

export function fcClient(key, store = {}, now = Date.now()) {
  const month = new Date(now).toISOString().slice(0, 7);
  const s = store.month === month ? { ...store, last: { ...(store.last || {}) }, log: [...(store.log || [])] } : { month, used: 0, last: { ...(store.last || {}) }, log: [] };
  const can = (name, cost, gapH) => {
    if (!key) return false;
    if (s.used + cost > FC_CAP) return false;
    const l = s.last[name]; return !(l && now - Date.parse(l) < gapH * 3600e3);
  };
  const spend = (name, cost, what) => { s.used += cost; s.last[name] = new Date(now).toISOString(); s.log.push([new Date(now).toISOString().slice(0, 16), name, cost, what]); s.log = s.log.slice(-60); };
  async function post(path, body) {
    const r = await fetch(API + path, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) throw new Error(`Firecrawl ${r.status}: ${j.error || 'failed'}`);
    return j.data;
  }
  return {
    state: () => s,
    // one page as markdown (or with links), or null when the budget or the daily gap says no
    async scrape(name, url, { links = false, gapH = 20 } = {}) {
      if (!can(name, 1, gapH)) return null;
      const d = await post('/scrape', { url, formats: links ? ['markdown', 'links'] : ['markdown'], onlyMainContent: true });
      const code = d?.metadata?.statusCode;
      spend(name, d?.metadata?.creditsUsed ?? 1, url);
      if (code === 401 || code === 403 || code === 429) return null;
      return links ? { markdown: d?.markdown || '', links: d?.links || [] } : d?.markdown || '';
    },
    // web results [{title, description, url}] for a query; 2 credits per 10 results
    async search(name, query, { limit = 5, tbs = 'qdr:w', gapH = 20 } = {}) {
      const cost = Math.ceil(limit / 10) * 2;
      if (!can(name, cost, gapH)) return null;
      const d = await post('/search', { query, limit, tbs });
      spend(name, d?.creditsUsed ?? cost, query);
      return (d?.web || d || []).map((x) => ({ title: x.title || '', description: x.description || x.snippet || '', url: x.url || '' }));
    },
  };
}
