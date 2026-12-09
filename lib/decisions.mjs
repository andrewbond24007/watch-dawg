// Rate decisions read from each central bank's own statement, the moment it is published.
// The app's daily rate series (New York Fed effective rate, BoE and ECB databases) only show a decision the next
// working day, so on decision day the bank card and the News timeline would lag by hours. These readers parse the
// statement itself: the Fed's press release (2pm ET), the BoE's Bank Rate news item (noon UK) and the ECB's
// "Monetary policy decisions" release (14:15 CET).
const UA = { 'User-Agent': 'Mozilla/5.0 (WatchDawg personal market app; abond24007@gmail.com)', Accept: 'text/html,application/xhtml+xml,application/rss+xml,*/*' };
async function get(url, ms = 6000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms), cache: 'no-store' });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}
const text = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&ndash;|&#8211;|–/g, '-').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
// "3-1/2" -> 3.5, "1/4" -> 0.25, "4" -> 4, "3.50" -> 3.5
export function frac(s) {
  const m = /^(\d+(?:\.\d+)?)?(?:-?(\d+)\/(\d+))?$/.exec(String(s).trim());
  if (!m) return NaN;
  return (m[1] ? +m[1] : 0) + (m[2] ? +m[2] / +m[3] : 0);
}
const r2 = (x) => Math.round(x * 100) / 100;

// Fed statement: "decided to lower the target range for the federal funds rate by 1/4 percentage point to 3-1/2 to 3-3/4 percent"
export function parseFed(t) {
  t = text(t);
  const m = /decided to (lower|reduce|raise|increase|maintain) the target range for the federal funds rate(?: by ([\d\-\/.]+) percentage points?)? (?:to|at) ([\d\-\/.]+) to ([\d\-\/.]+) percent/i.exec(t);
  if (!m) return null;
  const lo = frac(m[3]), hi = frac(m[4]); if (!(hi > lo)) return null;
  const dir = /lower|reduce/i.test(m[1]) ? -1 : /raise|increase/i.test(m[1]) ? 1 : 0;
  return { lo: r2(lo), hi: r2(hi), value: r2(hi), change: dir && m[2] ? Math.round(dir * frac(m[2]) * 100) : dir ? null : 0 };
}
// BoE: news title "Bank Rate reduced to 3.75% - December 2025", or the summary "voted ... to maintain Bank Rate at 4%"
export function parseBoe(t) {
  t = text(t);
  let m = /Bank Rate (reduced|cut|lowered|increased|raised|maintained|held|unchanged)(?: (?:to|at))? (\d+(?:\.\d+)?)%/i.exec(t);
  if (m) return { value: +m[2], dir: /reduced|cut|lowered/i.test(m[1]) ? -1 : /increased|raised/i.test(m[1]) ? 1 : 0 };
  m = /voted[^.]{0,120}?to (reduce|cut|increase|raise|maintain) Bank Rate(?: by ([\d.]+) percentage points?)?,? (?:to|at) (\d+(?:\.\d+)?)%/i.exec(t);
  if (m) return { value: +m[3], dir: /reduce|cut/i.test(m[1]) ? -1 : /increase|raise/i.test(m[1]) ? 1 : 0 };
  return null;
}
// ECB: "keep the three key ECB interest rates unchanged", or "the deposit facility rate ... will be decreased to 1.75%"
export function parseEcb(t) {
  t = text(t);
  if (/keep the three key ECB interest rates unchanged/i.test(t)) return { hold: true, dir: 0 };
  const i = t.search(/deposit facility/i); if (i < 0) return null;
  const m = /(decreased|lowered|reduced|cut|increased|raised) to (-?\d+(?:\.\d+)?)\s?%/i.exec(t.slice(i, i + 600));
  return m ? { value: +m[2], dir: /increased|raised/i.test(m[1]) ? 1 : -1 } : null;
}

// RSS items: [{title, link, date}]
function rss(xml) {
  return [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map(([it]) => {
    const g = (tag) => (new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i').exec(it) || [])[1]?.trim() || '';
    return { title: text(g('title')).trim(), link: g('link'), date: Date.parse(g('pubDate') || g('dc:date')) || null };
  });
}
const sameDay = (t, at) => t && Math.abs(t - at) < 20 * 3600e3;
const ymdNY = (at) => new Date(at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replaceAll('-', '');

// one bank's decision for the meeting at `at` (ms), or null if the statement isn't out (or can't be read) yet.
// `cur` is the rate before the meeting, to work out the change.
export async function readDecision(bank, at, cur = {}) {
  if (bank === 'fed') {
    let d = null;
    try { d = parseFed(await get(`https://www.federalreserve.gov/newsevents/pressreleases/monetary${ymdNY(at)}a.htm`)); } catch {}
    if (!d) { // the press-release feed, in case the page name differs
      try {
        const it = rss(await get('https://www.federalreserve.gov/feeds/press_monetary.xml')).find((x) => /FOMC statement/i.test(x.title) && sameDay(x.date, at));
        if (it) d = parseFed(await get(it.link));
      } catch {}
    }
    if (!d) return null;
    if (d.change == null && cur.hi != null) d.change = Math.round((d.hi - cur.hi) * 100);
    return { ...d, src: 'Federal Reserve statement' };
  }
  if (bank === 'boe') {
    let d = null;
    try { const it = rss(await get('https://www.bankofengland.co.uk/rss/news')).find((x) => /Bank Rate/i.test(x.title) && sameDay(x.date, at)); if (it) d = parseBoe(it.title); } catch {}
    if (!d) {
      try {
        const dt = new Date(at), mon = dt.toLocaleString('en-GB', { month: 'long', timeZone: 'Europe/London' }).toLowerCase(), y = dt.getUTCFullYear();
        d = parseBoe(await get(`https://www.bankofengland.co.uk/monetary-policy-summary-and-minutes/${y}/${mon}-${y}`));
      } catch {}
    }
    if (!d) return null;
    return { value: d.value, change: cur.value != null ? Math.round((d.value - cur.value) * 100) : d.dir ? null : 0, src: 'Bank of England announcement' };
  }
  if (bank === 'ecb') {
    let d = null;
    try {
      const it = rss(await get('https://www.ecb.europa.eu/rss/press.html')).find((x) => /monetary policy decisions/i.test(x.title) && sameDay(x.date, at));
      if (it) d = parseEcb(await get(it.link));
    } catch {}
    if (!d) return null;
    const value = d.hold ? cur.value : d.value; if (value == null) return null;
    return { value, change: d.hold ? 0 : cur.value != null ? Math.round((value - cur.value) * 100) : null, src: 'ECB press release' };
  }
  return null;
}

// the meeting a bank decided at most `after` ago (or is about to, within `before`)
export function recentMeeting(list, now = Date.now(), before = 60e3, after = 3 * 864e5) {
  const past = list.map((d) => [d, Date.parse(d)]).filter(([, t]) => t <= now + before && now - t < after);
  return past.length ? past.at(-1)[0] : null;
}
