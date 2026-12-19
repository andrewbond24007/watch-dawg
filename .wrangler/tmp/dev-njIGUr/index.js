var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// netlify/functions/actuals.mjs
var SERIES = {
  cpi: "CUSR0000SA0",
  core: "CUSR0000SA0L1E",
  cpiNsa: "CUUR0000SA0",
  coreNsa: "CUUR0000SA0L1E",
  nfp: "CES0000000001",
  unemp: "LNS14000000",
  unempN: "LNS13000000",
  labour: "LNS11000000",
  ppi: "WPSFD4",
  corePpi: "WPSFD49104"
};
var UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" };
var text = /* @__PURE__ */ __name((h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&#8212;|&mdash;/g, "\u2014").replace(/\s+/g, " "), "text");
var MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
var num = /* @__PURE__ */ __name((s) => s == null ? null : parseFloat(String(s).replace("\u2212", "-")), "num");
function parseBeaHome(html) {
  const t = text(html), out = {};
  const g = /Gross Domestic Product\s+Q([1-4]) (\d{4}) \(([^)]+)\)\s+([+−-]?\d+\.\d)%/.exec(t);
  if (g) out.gdp = { p: `${g[2]}-Q${g[1]}`, est: g[3], v: num(g[4]) };
  const links = [...html.matchAll(/href="([^"]*personal-income-and-outlays[^"]*)"/gi)].map((m) => m[1]);
  out.pioLink = links[0] ? new URL(links[0], "https://www.bea.gov").href : null;
  return out;
}
__name(parseBeaHome, "parseBeaHome");
function parseBeaPio(html) {
  const t = text(html), out = {};
  const mm = /PCE price index increased ([\d.]+) percent[^.]*?\. Excluding food and energy, the PCE price index increased ([\d.]+) percent/i.exec(t) || /PCE price index (?:increased|decreased|was unchanged)[^.]*?([\d.]+)? percent[\s\S]{0,200}?Excluding food and energy, the PCE price index (?:increased|decreased)? ?([\d.]+)? percent/i.exec(t);
  const yy = /From the same month one year ago, the PCE price index (?:for [A-Za-z]+ )?increased ([\d.]+) percent[\s\S]{0,200}?Excluding food and energy, the PCE price index increased ([\d.]+) percent/i.exec(t);
  const mon = /Personal Income and Outlays,? ([A-Z][a-z]+) (\d{4})/.exec(t);
  const dn = /* @__PURE__ */ __name((re) => re && /decreased/i.test(re[0]) ? -1 : 1, "dn");
  if (mon) {
    const m = MONTHS.indexOf(mon[1].toLowerCase()) + 1;
    if (m) out.p = `${mon[2]}-${String(m).padStart(2, "0")}`;
  }
  const tb = /PCE price index (-?[\d.]+) (-?[\d.]+) PCE price index excluding food and energy (-?[\d.]+) (-?[\d.]+)/i.exec(t);
  if (tb) {
    out.pceMoM = num(tb[2]);
    out.corePceMoM = num(tb[4]);
  } else if (mm) {
    out.pceMoM = num(mm[1]) * dn(mm);
    out.corePceMoM = num(mm[2]);
  }
  if (yy) {
    out.pceYoY = num(yy[1]);
    out.corePceYoY = num(yy[2]);
  }
  return out;
}
__name(parseBeaPio, "parseBeaPio");
function beaRows(j) {
  return (j?.BEAAPI?.Results?.Data || []).map((d) => ({ line: d.LineDescription, t: d.TimePeriod, v: parseFloat(String(d.DataValue).replace(/,/g, "")) })).filter((d) => !isNaN(d.v));
}
__name(beaRows, "beaRows");
function beaFromApi(gdpJ, pceJ) {
  const g = beaRows(gdpJ).filter((d) => /^gross domestic product$/i.test(d.line)).sort((a, b) => a.t.localeCompare(b.t)).at(-1);
  const series = /* @__PURE__ */ __name((rx) => beaRows(pceJ).filter((d) => rx.test(d.line)).map((d) => [d.t.replace("M", "-"), d.v]).sort((a, b) => a[0].localeCompare(b[0])), "series");
  const all = series(/^personal consumption expenditures \(pce\)$/i), core = series(/^pce excluding food and energy$/i);
  const last = /* @__PURE__ */ __name((s) => s.at(-1), "last"), ago = /* @__PURE__ */ __name((s, k) => s.find((x) => x[0] === k), "ago");
  const yAgo = /* @__PURE__ */ __name((k) => `${+k.slice(0, 4) - 1}${k.slice(4)}`, "yAgo");
  const ch = /* @__PURE__ */ __name((a, b) => a && b ? Math.round((a[1] / b[1] - 1) * 1e4) / 100 : null, "ch");
  const out = {};
  if (g) out.gdp = { p: g.t.replace("Q", "-Q"), v: g.v };
  if (all.length > 12 && core.length > 12) {
    const la = last(all), lc = last(core);
    out.pio = { p: la[0], pceMoM: ch(la, all.at(-2)), corePceMoM: ch(lc, core.at(-2)), pceYoY: ch(la, ago(all, yAgo(la[0]))), corePceYoY: ch(lc, ago(core, yAgo(lc[0]))) };
  }
  return out;
}
__name(beaFromApi, "beaFromApi");
async function beaApi(key) {
  const y = (/* @__PURE__ */ new Date()).getUTCFullYear(), yrs = `${y - 2},${y - 1},${y}`;
  const get3 = /* @__PURE__ */ __name((t, f) => fetch(`https://apps.bea.gov/api/data/?UserID=${encodeURIComponent(key)}&method=GetData&datasetname=NIPA&TableName=${t}&Frequency=${f}&Year=${yrs}&ResultFormat=JSON`, { signal: AbortSignal.timeout(15e3) }).then((r) => r.json()), "get");
  const [g, p] = await Promise.all([get3("T10101", "Q"), get3("T20804", "M")]);
  const o = beaFromApi(g, p);
  if (!o.gdp && !o.pio) throw new Error("BEA API: no rows");
  return o;
}
__name(beaApi, "beaApi");
async function bea() {
  if (process.env.BEA_KEY) {
    try {
      const a = await beaApi(process.env.BEA_KEY);
      return { home: { gdp: a.gdp }, pio: a.pio || {}, api: true };
    } catch (e) {
    }
  }
  const home = parseBeaHome(await fetch("https://www.bea.gov/", { headers: UA, signal: AbortSignal.timeout(12e3) }).then((r) => r.text()));
  let pio = {};
  if (home.pioLink) pio = parseBeaPio(await fetch(home.pioLink, { headers: UA, signal: AbortSignal.timeout(12e3) }).then((r) => r.text()));
  return { home, pio };
}
__name(bea, "bea");
var pct = /* @__PURE__ */ __name((a, b) => a != null && b ? Math.round((a / b - 1) * 1e4) / 100 : null, "pct");
var actuals_default = /* @__PURE__ */ __name(async (req) => {
  const only = (() => {
    try {
      return new URL(req.url).searchParams.get("only") || "";
    } catch {
      return "";
    }
  })();
  const B = only === "bls" ? {} : await bea().catch((e) => ({ error: String(e).slice(0, 100) }));
  let res, ok = false;
  if (only === "bea") res = { error: "skipped" };
  else try {
    const bk = process.env.BLS_KEY;
    const r = await fetch(`https://api.bls.gov/publicAPI/${bk ? "v2" : "v1"}/timeseries/data/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (compatible; WatchDawg/1.0)" },
      body: JSON.stringify({ seriesid: Object.values(SERIES), ...bk ? { registrationkey: bk } : {} })
    });
    res = await r.json();
    ok = res && res.status === "REQUEST_SUCCEEDED";
  } catch (e) {
    res = { error: String(e).slice(0, 120) };
  }
  const by = {};
  if (ok) for (const s of res.Results?.series || []) {
    by[s.seriesID] = (s.data || []).filter((d) => /^M(0[1-9]|1[0-2])$/.test(d.period)).map((d) => ({ p: `${d.year}-${d.period.slice(1)}`, v: parseFloat(d.value) })).sort((a, b) => a.p < b.p ? 1 : -1);
  }
  const at = /* @__PURE__ */ __name((id, i) => by[SERIES[id]]?.[i], "at");
  const yoy = /* @__PURE__ */ __name((id) => {
    const a = at(id, 0);
    if (!a) return null;
    const [y, m] = a.p.split("-").map(Number);
    const f = /* @__PURE__ */ __name((yy, mm) => {
      const d = new Date(Date.UTC(yy, mm - 1, 1));
      return by[SERIES[id]].find((x) => x.p === d.toISOString().slice(0, 7))?.v;
    }, "f");
    const b = f(y - 1, m);
    if (b) return { p: a.p, v: pct(a.v, b) };
    const lo = f(y - 1, m - 1), hi = f(y - 1, m + 1);
    return lo && hi ? { p: a.p, v: pct(a.v, Math.sqrt(lo * hi)), est: true } : null;
  }, "yoy");
  const mom = /* @__PURE__ */ __name((id) => {
    const a = at(id, 0), b = at(id, 1);
    return a && b ? { p: a.p, v: pct(a.v, b.v) } : null;
  }, "mom");
  const out = ok ? {
    cpiMoM: mom("cpi"),
    coreCpiMoM: mom("core"),
    cpiYoY: yoy("cpiNsa"),
    coreCpiYoY: yoy("coreNsa"),
    nfp: at("nfp", 0) && at("nfp", 1) ? { p: at("nfp", 0).p, v: Math.round(at("nfp", 0).v - at("nfp", 1).v) } : null,
    unemp: at("unemp", 0) ? { p: at("unemp", 0).p, v: at("unemp", 0).v, v2: at("unempN", 0) && at("labour", 0) && at("unempN", 0).p === at("unemp", 0).p ? Math.round(at("unempN", 0).v / at("labour", 0).v * 1e4) / 100 : null } : null,
    ppiMoM: mom("ppi"),
    corePpiMoM: mom("corePpi")
  } : { error: res?.message?.[0] || res?.error || "BLS unavailable" };
  const P = B.pio || {}, wrap = /* @__PURE__ */ __name((v) => v != null && P.p ? { p: P.p, v } : null, "wrap");
  Object.assign(out, { pceMoM: wrap(P.pceMoM), corePceMoM: wrap(P.corePceMoM), pceYoY: wrap(P.pceYoY), corePceYoY: wrap(P.corePceYoY), gdp: B.home?.gdp || null, beaError: B.error || null, beaSrc: B.api ? "api" : "web", blsApi: process.env.BLS_KEY ? "v2" : "v1" });
  const ttl = ok ? 21600 : only ? 120 : 300;
  return new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300", "netlify-cdn-cache-control": `public, s-maxage=${ttl}`, "access-control-allow-origin": "*", "netlify-vary": "query" } });
}, "default");

// netlify/functions/asset-news.mjs
var CHANNELS = ["WatcherGuru", "financialjuice"];
var ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
var decode = /* @__PURE__ */ __name((s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m), "decode");
var H = { headers: { "User-Agent": "Mozilla/5.0 (compatible; WatchDawg/1.0)", "Accept-Language": "en" } };
function parseTg(html, ch) {
  return html.split('<div class="tgme_widget_message_wrap').slice(1).map((p) => {
    const post = (p.match(/data-post="([^"]+)"/) || [])[1];
    const time = (p.match(/<time[^>]*datetime="([^"]+)"/) || [])[1];
    const raw = (p.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "";
    const img = (p.match(/tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)/) || [])[1] || null;
    const text3 = decode(raw.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).replace(/\n{3,}/g, "\n\n").trim();
    if (!post || !time || !text3) return null;
    return { id: post, src: ch, time, text: text3, img, link: "https://t.me/" + post };
  }).filter(Boolean);
}
__name(parseTg, "parseTg");
function parseRss(xml) {
  return xml.split("<item>").slice(1).map((it) => {
    const g = /* @__PURE__ */ __name((tag) => decode((it.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)) || [])[1] || "").trim(), "g");
    const source = g("source");
    let title = g("title");
    if (source && title.endsWith(" - " + source)) title = title.slice(0, -(source.length + 3));
    const time = new Date(g("pubDate")).toISOString();
    return title ? { id: "gn:" + g("link"), src: "news", source: source || "News", time, text: title, img: null, link: g("link") } : null;
  }).filter(Boolean);
}
__name(parseRss, "parseRss");
var asset_news_default = /* @__PURE__ */ __name(async (req) => {
  const u = new URL(req.url);
  const terms = (u.searchParams.get("q") || "").split(",").map((s) => s.trim()).filter((s) => s.length > 1 && s.length < 40).slice(0, 4);
  const hours = Math.min(96, Math.max(6, +u.searchParams.get("hours") || 48));
  if (!terms.length) return new Response(JSON.stringify({ items: [] }), { headers: { "content-type": "application/json" } });
  const tgTerms = terms.slice(0, 2);
  const gnTerms = terms.filter((t) => t.length >= 4 || /\s/.test(t));
  const gParam = (u.searchParams.get("g") || "").slice(0, 200);
  const gq = gParam || (gnTerms.length ? gnTerms : terms.slice(0, 1)).map((t) => `"${t}"`).join(" OR ");
  const jobs = [];
  for (const ch of CHANNELS) for (const t of tgTerms) jobs.push(fetch(`https://t.me/s/${ch}?q=${encodeURIComponent(t)}`, H).then((r) => r.text()).then((h) => parseTg(h, ch)).catch(() => []));
  jobs.push(fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(`(${gq}) when:${Math.ceil(hours / 24)}d`)}&hl=en-GB&gl=GB&ceid=GB:en`, H).then((r) => r.text()).then(parseRss).catch(() => []));
  const since = Date.now() - hours * 36e5, seen = /* @__PURE__ */ new Set();
  const all = (await Promise.all(jobs)).flat().filter((p) => new Date(p.time).getTime() >= since).sort((a, b) => new Date(b.time) - new Date(a.time)).filter((p) => {
    const k = p.text.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
    if (seen.has(k) || seen.has(p.id)) return false;
    seen.add(k);
    seen.add(p.id);
    return true;
  });
  const posts = all.filter((p) => p.src !== "news").slice(0, 15);
  const items = [...posts, ...all.filter((p) => p.src === "news").slice(0, 25 - posts.length)].sort((a, b) => new Date(b.time) - new Date(a.time));
  return new Response(JSON.stringify({ terms, hours, items }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=180", "netlify-cdn-cache-control": "public, s-maxage=300, stale-while-revalidate=600", "netlify-vary": "query", "access-control-allow-origin": "*" } });
}, "default");

// lib/freddie.mjs
var UA2 = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" };
var MONTHS2 = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
function parsePmmsCsv(text3, since = "2022-01-01") {
  return text3.trim().split(/\r?\n/).slice(1).map((l) => l.split(",").map((c) => c.replace(/^\s*"|"\s*$/g, "").trim())).map(([d, v30, , v15]) => {
    const m = /(\d+)\/(\d+)\/(\d{4})/.exec(d || "");
    return m && v30 && !isNaN(+v30) ? [`${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`, +v30, v15 && !isNaN(+v15) ? +v15 : null] : null;
  }).filter((p) => p && p[0] >= since).sort((a, b) => a[0] < b[0] ? -1 : 1);
}
__name(parsePmmsCsv, "parsePmmsCsv");
function parsePmmsPage(html) {
  const blocks = [...html.matchAll(/"description":\s*"Average rates as of ([A-Za-z]+) (\d{1,2}), (\d{4})",\s*"name":\s*"(\d+)\s*-\s*Year"[^}]*?"interestRate":\s*"([\d.]+)"/g)];
  if (!blocks.length) return null;
  const out = {};
  for (const b of blocks) {
    const mi = MONTHS2.indexOf(b[1].toLowerCase());
    if (mi < 0) continue;
    out.date = `${b[3]}-${String(mi + 1).padStart(2, "0")}-${b[2].padStart(2, "0")}`;
    if (b[4] === "30") out.v30 = +b[5];
    if (b[4] === "15") out.v15 = +b[5];
  }
  const t = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  const lw = /* @__PURE__ */ __name((n) => {
    const m = new RegExp(`${n}-year fixed-rate mortgage\\s+averaged [\\d.]+%[^.]*?last week when it averaged ([\\d.]+)%`, "i").exec(t);
    return m ? +m[1] : null;
  }, "lw");
  out.prev30 = lw(30);
  out.prev15 = lw(15);
  return out.date && out.v30 ? out : null;
}
__name(parsePmmsPage, "parsePmmsPage");
async function freddieSeries(since = "2022-01-01", ms = 1e4) {
  const [csv, page] = await Promise.all([
    fetch("https://www.freddiemac.com/pmms/docs/PMMS_history.csv", { headers: UA2, signal: AbortSignal.timeout(ms) }).then((r) => r.ok ? r.text() : "").catch(() => ""),
    fetch("https://www.freddiemac.com/pmms", { headers: UA2, signal: AbortSignal.timeout(ms) }).then((r) => r.ok ? r.text() : "").catch(() => "")
  ]);
  const rows = parsePmmsCsv(csv, since), cur = parsePmmsPage(page);
  if (cur && (!rows.length || cur.date > rows.at(-1)[0])) {
    const prevDate = new Date(Date.parse(cur.date + "T12:00:00Z") - 7 * 864e5).toISOString().slice(0, 10);
    if (cur.prev30 != null && !rows.some((r) => Math.abs(Date.parse(r[0]) - Date.parse(prevDate)) < 3 * 864e5)) rows.push([prevDate, cur.prev30, cur.prev15 ?? null]);
    rows.push([cur.date, cur.v30, cur.v15 ?? null]);
  }
  if (!rows.length) throw new Error("Freddie Mac unavailable");
  return rows;
}
__name(freddieSeries, "freddieSeries");

// lib/decisions.mjs
var UA3 = { "User-Agent": "Mozilla/5.0 (WatchDawg personal market app; abond24007@gmail.com)", Accept: "text/html,application/xhtml+xml,application/rss+xml,*/*" };
async function get(url, ms = 6e3) {
  const r = await fetch(url, { headers: UA3, signal: AbortSignal.timeout(ms), cache: "no-store" });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}
__name(get, "get");
var text2 = /* @__PURE__ */ __name((html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&ndash;|&#8211;|–/g, "-").replace(/&amp;/g, "&").replace(/\s+/g, " "), "text");
function frac(s) {
  const m = /^(\d+(?:\.\d+)?)?(?:-?(\d+)\/(\d+))?$/.exec(String(s).trim());
  if (!m) return NaN;
  return (m[1] ? +m[1] : 0) + (m[2] ? +m[2] / +m[3] : 0);
}
__name(frac, "frac");
var r2 = /* @__PURE__ */ __name((x) => Math.round(x * 100) / 100, "r2");
function parseFed(t) {
  t = text2(t);
  const m = /decided to (lower|reduce|raise|increase|maintain) the target range for the federal funds rate(?: by ([\d\-\/.]+) percentage points?)? (?:to|at) ([\d\-\/.]+) to ([\d\-\/.]+) percent/i.exec(t);
  if (!m) return null;
  const lo = frac(m[3]), hi = frac(m[4]);
  if (!(hi > lo)) return null;
  const dir = /lower|reduce/i.test(m[1]) ? -1 : /raise|increase/i.test(m[1]) ? 1 : 0;
  return { lo: r2(lo), hi: r2(hi), value: r2(hi), change: dir && m[2] ? Math.round(dir * frac(m[2]) * 100) : dir ? null : 0 };
}
__name(parseFed, "parseFed");
function parseBoe(t) {
  t = text2(t);
  let m = /Bank Rate (reduced|cut|lowered|increased|raised|maintained|held|unchanged)(?: (?:to|at))? (\d+(?:\.\d+)?)%/i.exec(t);
  if (m) return { value: +m[2], dir: /reduced|cut|lowered/i.test(m[1]) ? -1 : /increased|raised/i.test(m[1]) ? 1 : 0 };
  m = /voted[^.]{0,120}?to (reduce|cut|increase|raise|maintain) Bank Rate(?: by ([\d.]+) percentage points?)?,? (?:to|at) (\d+(?:\.\d+)?)%/i.exec(t);
  if (m) return { value: +m[3], dir: /reduce|cut/i.test(m[1]) ? -1 : /increase|raise/i.test(m[1]) ? 1 : 0 };
  return null;
}
__name(parseBoe, "parseBoe");
function parseEcb(t) {
  t = text2(t);
  if (/keep the three key ECB interest rates unchanged/i.test(t)) return { hold: true, dir: 0 };
  const i = t.search(/deposit facility/i);
  if (i < 0) return null;
  const m = /(decreased|lowered|reduced|cut|increased|raised) to (-?\d+(?:\.\d+)?)\s?%/i.exec(t.slice(i, i + 600));
  return m ? { value: +m[2], dir: /increased|raised/i.test(m[1]) ? 1 : -1 } : null;
}
__name(parseEcb, "parseEcb");
function rss(xml) {
  return [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map(([it]) => {
    const g = /* @__PURE__ */ __name((tag) => (new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, "i").exec(it) || [])[1]?.trim() || "", "g");
    return { title: text2(g("title")).trim(), link: g("link"), date: Date.parse(g("pubDate") || g("dc:date")) || null };
  });
}
__name(rss, "rss");
var sameDay = /* @__PURE__ */ __name((t, at) => t && Math.abs(t - at) < 20 * 36e5, "sameDay");
var ymdNY = /* @__PURE__ */ __name((at) => new Date(at).toLocaleDateString("en-CA", { timeZone: "America/New_York" }).replaceAll("-", ""), "ymdNY");
async function readDecision(bank, at, cur = {}) {
  if (bank === "fed") {
    let d = null;
    try {
      d = parseFed(await get(`https://www.federalreserve.gov/newsevents/pressreleases/monetary${ymdNY(at)}a.htm`));
    } catch {
    }
    if (!d) {
      try {
        const it = rss(await get("https://www.federalreserve.gov/feeds/press_monetary.xml")).find((x) => /FOMC statement/i.test(x.title) && sameDay(x.date, at));
        if (it) d = parseFed(await get(it.link));
      } catch {
      }
    }
    if (!d) return null;
    if (d.change == null && cur.hi != null) d.change = Math.round((d.hi - cur.hi) * 100);
    return { ...d, src: "Federal Reserve statement" };
  }
  if (bank === "boe") {
    let d = null;
    try {
      const it = rss(await get("https://www.bankofengland.co.uk/rss/news")).find((x) => /Bank Rate/i.test(x.title) && sameDay(x.date, at));
      if (it) d = parseBoe(it.title);
    } catch {
    }
    if (!d) {
      try {
        const dt = new Date(at), mon = dt.toLocaleString("en-GB", { month: "long", timeZone: "Europe/London" }).toLowerCase(), y = dt.getUTCFullYear();
        d = parseBoe(await get(`https://www.bankofengland.co.uk/monetary-policy-summary-and-minutes/${y}/${mon}-${y}`));
      } catch {
      }
    }
    if (!d) return null;
    return { value: d.value, change: cur.value != null ? Math.round((d.value - cur.value) * 100) : d.dir ? null : 0, src: "Bank of England announcement" };
  }
  if (bank === "ecb") {
    let d = null;
    try {
      const it = rss(await get("https://www.ecb.europa.eu/rss/press.html")).find((x) => /monetary policy decisions/i.test(x.title) && sameDay(x.date, at));
      if (it) d = parseEcb(await get(it.link));
    } catch {
    }
    if (!d) return null;
    const value = d.hold ? cur.value : d.value;
    if (value == null) return null;
    return { value, change: d.hold ? 0 : cur.value != null ? Math.round((value - cur.value) * 100) : null, src: "ECB press release" };
  }
  return null;
}
__name(readDecision, "readDecision");
function recentMeeting(list, now = Date.now(), before2 = 6e4, after = 3 * 864e5) {
  const past = list.map((d) => [d, Date.parse(d)]).filter(([, t]) => t <= now + before2 && now - t < after);
  return past.length ? past.at(-1)[0] : null;
}
__name(recentMeeting, "recentMeeting");

// netlify/functions/rates.mjs
var UA4 = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" };
var T = /* @__PURE__ */ __name((ms) => AbortSignal.timeout(ms), "T");
var get2 = /* @__PURE__ */ __name((u, ms = 12e3, h = {}) => fetch(u, { headers: { ...UA4, ...h }, signal: T(ms) }).then((r) => {
  if (!r.ok) throw new Error(r.status + " " + new URL(u).host);
  return r.text();
}), "get");
var START = "2022-01-01";
var FOMC = [
  "2026-12-09T14:00:00-05:00",
  "2027-01-27T14:00:00-05:00",
  "2027-03-17T14:00:00-04:00",
  "2027-04-28T14:00:00-04:00",
  "2027-06-09T14:00:00-04:00",
  "2027-07-28T14:00:00-04:00",
  "2027-09-15T14:00:00-04:00",
  "2027-11-17T14:00:00-05:00",
  "2028-01-26T14:00:00-05:00"
];
var MPC = [
  "2026-12-17T12:00:00+00:00",
  "2027-02-04T12:00:00+00:00",
  "2027-03-18T12:00:00+00:00",
  "2027-04-29T12:00:00+01:00",
  "2027-06-17T12:00:00+01:00",
  "2027-07-29T12:00:00+01:00",
  "2027-09-16T12:00:00+01:00",
  "2027-11-04T12:00:00+00:00",
  "2027-12-16T12:00:00+00:00"
];
var ECBM = [
  "2026-12-17T14:15:00+01:00",
  "2027-02-04T14:15:00+01:00",
  "2027-03-18T14:15:00+01:00",
  "2027-04-29T14:15:00+02:00",
  "2027-06-10T14:15:00+02:00",
  "2027-07-22T14:15:00+02:00",
  "2027-09-09T14:15:00+02:00",
  "2027-10-28T14:15:00+02:00",
  "2027-12-16T14:15:00+01:00"
];
var US_CPI = [
  "2026-12-10T08:30:00-05:00",
  "2027-01-13T08:30:00-05:00",
  "2027-02-11T08:30:00-05:00",
  "2027-03-10T08:30:00-05:00",
  "2027-04-13T08:30:00-04:00",
  "2027-05-12T08:30:00-04:00",
  "2027-06-10T08:30:00-04:00",
  "2027-07-14T08:30:00-04:00",
  "2027-08-11T08:30:00-04:00",
  "2027-09-14T08:30:00-04:00",
  "2027-10-14T08:30:00-04:00",
  "2027-11-10T08:30:00-05:00",
  "2027-12-10T08:30:00-05:00"
];
var EA_HICP = [
  "2026-12-01T11:00:00+01:00",
  "2027-01-06T11:00:00+01:00",
  "2027-02-02T11:00:00+01:00",
  "2027-03-02T11:00:00+01:00",
  "2027-04-01T11:00:00+02:00",
  "2027-05-03T11:00:00+02:00",
  "2027-06-01T11:00:00+02:00",
  "2027-07-01T11:00:00+02:00",
  "2027-08-03T11:00:00+02:00",
  "2027-09-01T11:00:00+02:00",
  "2027-10-01T11:00:00+02:00",
  "2027-11-04T11:00:00+01:00",
  "2027-12-01T11:00:00+01:00"
];
var nextOf = /* @__PURE__ */ __name((list, now = Date.now()) => list.find((d) => Date.parse(d) > now) || null, "nextOf");
var FREDDIE_MOVED = { "2026-11-26": "2026-11-25", "2026-12-24": "2026-12-23", "2026-12-31": "2026-12-30", "2027-11-25": "2027-11-24" };
function nextFreddie(now = Date.now()) {
  for (let i = 0; i < 9; i++) {
    const d = new Date(now + i * 864e5), ymd = d.toISOString().slice(0, 10);
    const dow = (/* @__PURE__ */ new Date(ymd + "T12:00:00Z")).getUTCDay();
    if (dow !== 4) continue;
    const day2 = FREDDIE_MOVED[ymd] || ymd;
    const t = `${day2}T12:00:00${dstNY(day2) ? "-04:00" : "-05:00"}`;
    if (Date.parse(t) > now) return t;
  }
  return null;
}
__name(nextFreddie, "nextFreddie");
function lastFreddie(now = Date.now()) {
  const t = nextFreddie(now - 8 * 864e5);
  let x = t;
  while (x) {
    const n = nextFreddie(Date.parse(x) + 6e4);
    if (!n || Date.parse(n) > now) break;
    x = n;
  }
  return x && Date.parse(x) <= now ? x : null;
}
__name(lastFreddie, "lastFreddie");
function freddieNext(lastDate, now = Date.now()) {
  const lr = lastFreddie(now);
  return lr && lastDate < lr.slice(0, 10) && now - Date.parse(lr) < 3 * 864e5 ? lr : nextFreddie(now);
}
__name(freddieNext, "freddieNext");
function dstNY(ymd) {
  const y = +ymd.slice(0, 4), sun = /* @__PURE__ */ __name((m, n) => {
    const d = new Date(Date.UTC(y, m, 1));
    return 1 + (7 - d.getUTCDay()) % 7 + 7 * (n - 1);
  }, "sun");
  const s = `${y}-03-${String(sun(2, 2)).padStart(2, "0")}`, e = `${y}-11-${String(sun(10, 1)).padStart(2, "0")}`;
  return ymd >= s && ymd < e;
}
__name(dstNY, "dstNY");
async function fed() {
  const j = JSON.parse(await get2(`https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=${START}&endDate=${new Date(Date.now() + 864e5).toISOString().slice(0, 10)}`, 15e3));
  const rows = (j.refRates || []).map((r) => ({ d: r.effectiveDate, effr: +r.percentRate, lo: +r.targetRateFrom, hi: +r.targetRateTo })).filter((r) => r.d >= START).sort((a, b) => a.d < b.d ? -1 : 1);
  if (!rows.length) throw new Error("no Fed data");
  return rows;
}
__name(fed, "fed");
async function boeDaily(code) {
  const t = await get2(`https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=01/Jan/2022&Dateto=now&SeriesCodes=${code}&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`, 15e3, { Accept: "text/csv,*/*" });
  const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  return t.trim().split(/\r?\n/).slice(1).map((l) => {
    const c = l.split(","), m = /(\d+) (\w{3}) (\d{4})/.exec(c[0]);
    return m && c[1] && !isNaN(+c[1]) ? [`${m[3]}-${String(MON[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`, +c[1]] : null;
  }).filter(Boolean).sort((a, b) => a[0] < b[0] ? -1 : 1);
}
__name(boeDaily, "boeDaily");
async function boeMonthly(codes) {
  const t = await get2(`https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=01/Jan/2022&Dateto=now&SeriesCodes=${codes.join(",")}&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`, 15e3, { Accept: "text/csv,*/*" });
  const lines = t.trim().split(/\r?\n/), head = lines[0].split(",").map((s) => s.trim()), out = {};
  const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  codes.forEach((c) => out[c] = []);
  for (const l of lines.slice(1)) {
    const c = l.split(","), m = /(\d+) (\w{3}) (\d{4})/.exec(c[0]);
    if (!m) continue;
    head.forEach((h, i) => {
      if (out[h] && c[i] && !isNaN(+c[i]) && c[i].trim() !== "") out[h].push([`${m[3]}-${String(MON[m[2]]).padStart(2, "0")}-01`, +c[i]]);
    });
  }
  return out;
}
__name(boeMonthly, "boeMonthly");
async function ecbSeries(flow, key) {
  try {
    const t = await get2(`https://data-api.ecb.europa.eu/service/data/${flow}/${key}?format=csvdata&detail=dataonly&startPeriod=2022-01`, 2e4, { Accept: "text/csv" });
    const lines = t.trim().split(/\r?\n/), h = lines[0].split(","), iT = h.indexOf("TIME_PERIOD"), iV = h.indexOf("OBS_VALUE");
    return lines.slice(1).map((l) => l.split(",")).filter((c) => c[iV] && !isNaN(+c[iV])).map((c) => [c[iT].length === 7 ? c[iT] + "-01" : c[iT], +c[iV]]);
  } catch (e) {
    const j = JSON.parse(await get2(`https://api.db.nomics.world/v22/series/ECB/${flow}/${key}?observations=1`, 1e4));
    const d = j.series?.docs?.[0];
    if (!d) throw e;
    return d.period.map((p, i) => [p.length === 7 ? p + "-01" : p, d.value[i]]).filter((x) => x[0] >= START && typeof x[1] === "number");
  }
}
__name(ecbSeries, "ecbSeries");
async function treasury() {
  const y = (/* @__PURE__ */ new Date()).getUTCFullYear(), out = { m3: [], y2: [], y10: [], y30: [] };
  for (const yr of [y - 1, y]) {
    const t = await get2(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`, 15e3).catch(() => "");
    const lines = t.trim().split(/\r?\n/);
    if (lines.length < 2) continue;
    const h = lines[0].split(",").map((s) => s.replace(/"/g, "").trim()), ix = /* @__PURE__ */ __name((n) => h.indexOf(n), "ix");
    const cols = { m3: ix("3 Mo"), y2: ix("2 Yr"), y10: ix("10 Yr"), y30: ix("30 Yr") };
    for (const l of lines.slice(1)) {
      const c = l.split(","), m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(c[0]);
      if (!m) continue;
      const d = `${m[3]}-${m[1]}-${m[2]}`;
      for (const k in cols) if (cols[k] >= 0 && c[cols[k]] && !isNaN(+c[cols[k]])) out[k].push([d, +c[cols[k]]]);
    }
  }
  for (const k in out) out[k].sort((a, b) => a[0] < b[0] ? -1 : 1);
  if (!out.y10.length) throw new Error("no Treasury data");
  return out;
}
__name(treasury, "treasury");
var freddie = /* @__PURE__ */ __name(() => freddieSeries(START, 12e3), "freddie");
var ym = /* @__PURE__ */ __name((y, m) => `${y}-${String(m).padStart(2, "0")}`, "ym");
function yoyPoint(idx, k) {
  const [yy, mm] = k.split("-").map(Number);
  let b = idx[ym(yy - 1, mm)], est = false;
  if (!b) {
    const pm = mm === 1 ? ym(yy - 2, 12) : ym(yy - 1, mm - 1), nm = mm === 12 ? ym(yy, 1) : ym(yy - 1, mm + 1);
    if (idx[pm] && idx[nm]) {
      b = Math.sqrt(idx[pm] * idx[nm]);
      est = true;
    }
  }
  if (!b) return null;
  const v = +((idx[k] / b - 1) * 100).toFixed(1);
  return est ? [`${k}-01`, v, 1] : [`${k}-01`, v];
}
__name(yoyPoint, "yoyPoint");
async function usCpi() {
  const y = (/* @__PURE__ */ new Date()).getUTCFullYear();
  const bk = process.env.BLS_KEY;
  const r = await fetch(`https://api.bls.gov/publicAPI/${bk ? "v2" : "v1"}/timeseries/data/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seriesid: ["CUUR0000SA0", "CUUR0000SA0L1E"], startyear: String(y - 3), endyear: String(y), ...bk ? { registrationkey: bk } : {} }), signal: T(15e3) });
  const j = await r.json(), out = {};
  for (const s of j?.Results?.series || []) {
    const idx = {};
    s.data.filter((p) => /^M(0\d|1[0-2])$/.test(p.period) && p.value !== "-").forEach((p) => idx[`${p.year}-${p.period.slice(1)}`] = +p.value);
    out[s.seriesID] = Object.keys(idx).sort().map((k) => yoyPoint(idx, k)).filter(Boolean);
  }
  if (!out.CUUR0000SA0?.length) throw new Error("no BLS data");
  return { all: out.CUUR0000SA0, core: out.CUUR0000SA0L1E || [] };
}
__name(usCpi, "usCpi");
async function ukCpi() {
  const j = JSON.parse(await get2("https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/d7g7/mm23/data", 15e3));
  const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  const s = (j.months || []).map((m) => {
    const [yy, mm] = m.date.split(" ");
    return [`${yy}-${String(MON[mm]).padStart(2, "0")}-01`, +m.value];
  }).filter((p) => p[0] >= START && !isNaN(p[1]));
  const nr = j.description?.nextRelease;
  const t = nr ? Date.parse(nr + " 07:00 GMT") : NaN;
  return { series: s, next: isNaN(t) ? null : new Date(t).toISOString() };
}
__name(ukCpi, "ukCpi");
async function euroInflation() {
  const fresh = /* @__PURE__ */ __name((s) => s?.length && Date.now() - Date.parse(s.at(-1)[0]) < 100 * 864e5, "fresh");
  for (const [flow, key] of [["HICP", "M.U2.N.000000.4D0.ANR"], ["ICP", "M.U2.N.000000.4.ANR"]]) {
    const a = await ecbSeries(flow, key).catch(() => null);
    if (fresh(a)) return a;
  }
  const j = JSON.parse(await get2("https://api.db.nomics.world/v22/series/Eurostat/prc_hicp_manr/M.RCH_A.CP00.EA?observations=1", 12e3));
  const d = j.series?.docs?.[0], b = d ? d.period.map((p, i) => [p + "-01", d.value[i]]).filter((x) => x[0] >= START && typeof x[1] === "number") : null;
  if (fresh(b)) return b;
  throw new Error("euro-area inflation is out of date at source");
}
__name(euroInflation, "euroInflation");
var MCODE = "FGHJKMNQUVXZ";
async function fedFutures(months) {
  const out = {};
  await Promise.all(months.map(async ([y, m]) => {
    const sym = `ZQ${MCODE[m - 1]}${String(y).slice(2)}.CBT`;
    try {
      const j = JSON.parse(await get2(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?range=5d&interval=1d`, 8e3));
      const res = j?.chart?.result?.[0], cl = (res?.indicators?.quote?.[0]?.close || []).filter((x) => x != null);
      const px = cl.at(-1) ?? res?.meta?.regularMarketPrice;
      if (px > 80 && px < 100) out[`${y}-${String(m).padStart(2, "0")}`] = +(100 - px).toFixed(4);
    } catch (e) {
    }
  }));
  if (!Object.keys(out).length) throw new Error("no futures prices");
  return out;
}
__name(fedFutures, "fedFutures");
function fedPath(effr, fut, meetings) {
  let pre = effr;
  const path = [];
  for (const iso of meetings) {
    const d = new Date(iso), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, key = `${y}-${String(m).padStart(2, "0")}`;
    const N = new Date(Date.UTC(y, m, 0)).getUTCDate(), day2 = d.getUTCDate(), after = N - day2;
    const avg = fut[key];
    if (avg == null) break;
    const nk = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}`;
    const nextHasMeeting = meetings.some((x) => x.startsWith(nk));
    let post = after >= 8 ? (avg - pre * (day2 / N)) / (after / N) : !nextHasMeeting && fut[nk] != null ? fut[nk] : (avg - pre * (day2 / N)) / Math.max(after, 1) * N;
    const move2 = post - pre;
    path.push({ date: iso, pre: +pre.toFixed(3), post: +post.toFixed(3), move: +move2.toFixed(3), cut: +Math.max(0, Math.min(1, -move2 / 0.25)).toFixed(3), hike: +Math.max(0, Math.min(1, move2 / 0.25)).toFixed(3) });
    pre = post;
  }
  return path;
}
__name(fedPath, "fedPath");
var PM_Q = { fed: "fed decision", boe: "bank of england decision", ecb: "ecb interest rates" };
var PM_BANK = { fed: /\bfed\b/i, boe: /bank of england/i, ecb: /\becb\b/i };
var MONTHS3 = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
function readPoly(ev) {
  const outs = (ev.markets || []).filter((m) => !m.closed || ev.closed).map((m) => {
    let pr = m.outcomePrices;
    try {
      pr = typeof pr === "string" ? JSON.parse(pr) : pr;
    } catch (e) {
      pr = null;
    }
    return { label: (m.groupItemTitle || m.question || "").replace(/^No Change$/i, "No change"), p: pr ? +pr[0] : null };
  }).filter((o) => o.p != null && o.label);
  if (!outs.length) return null;
  const sum = /* @__PURE__ */ __name((rx) => +outs.filter((o) => rx.test(o.label)).reduce((a, o) => a + o.p, 0).toFixed(3), "sum");
  return { cut: sum(/decrease|cut/i), hold: sum(/no change/i), hike: sum(/increase|hike/i), outcomes: outs, vol: Math.round(ev.volume || 0), url: `https://polymarket.com/event/${ev.slug}`, title: ev.title, closed: !!ev.closed };
}
__name(readPoly, "readPoly");
async function polymarket(bank, meetings) {
  const out = [];
  for (const iso of meetings.slice(0, 2)) {
    const d = new Date(iso), mon = MONTHS3[d.getUTCMonth()];
    try {
      const j = JSON.parse(await get2(`https://gamma-api.polymarket.com/public-search?q=${encodeURIComponent(PM_Q[bank] + " " + mon)}&limit_per_type=8`, 1e4));
      const ev = (j.events || []).filter((e) => PM_BANK[bank].test(e.title) && new RegExp(mon, "i").test(e.title + " " + e.slug) && !/dissent|how many|chair|vote/i.test(e.title) && Math.abs(Date.parse(e.endDate) - d.getTime()) < 4 * 864e5).sort((a, b) => (b.volume || 0) - (a.volume || 0))[0];
      const r = ev && readPoly(ev);
      if (r) out.push({ date: iso, ...r });
    } catch (e) {
    }
  }
  if (!out.length) throw new Error("no Polymarket odds");
  return out;
}
__name(polymarket, "polymarket");
var lastOf = /* @__PURE__ */ __name((s) => s?.length ? s[s.length - 1] : null, "lastOf");
var before = /* @__PURE__ */ __name((s, days) => {
  if (!s?.length) return null;
  const cut = Date.parse(s.at(-1)[0]) - days * 864e5;
  for (let i = s.length - 1; i >= 0; i--) if (Date.parse(s[i][0]) <= cut) return s[i][1];
  return s[0][1];
}, "before");
var thin = /* @__PURE__ */ __name((s, step = 7) => s.filter((_, i) => i % step === 0 || i === s.length - 1), "thin");
function decisions(series, lag = 0) {
  const shift = /* @__PURE__ */ __name((d) => new Date(Date.parse(d + "T12:00:00Z") - lag * 864e5).toISOString().slice(0, 10), "shift");
  const out = [];
  for (let i = 1; i < series.length; i++) if (Math.abs(series[i][1] - series[i - 1][1]) > 1e-9) out.push({ date: shift(series[i][0]), value: series[i][1], change: +((series[i][1] - series[i - 1][1]) * 100).toFixed(0) });
  return out;
}
__name(decisions, "decisions");
var safe = /* @__PURE__ */ __name(async (p, errs, name) => {
  try {
    return await p;
  } catch (e) {
    errs.push(name + ": " + String(e.message || e).slice(0, 80));
    return null;
  }
}, "safe");
var LISTS = /* @__PURE__ */ __name(() => ({ fed: FOMC, boe: MPC, ecb: ECBM }), "LISTS");
async function decisionOnly(u) {
  const bank = u.searchParams.get("decision"), list = LISTS()[bank];
  const head = { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=5", "netlify-cdn-cache-control": "public, s-maxage=5" };
  if (!list) return new Response(JSON.stringify({ error: "unknown bank" }), { status: 400, headers: head });
  const m = recentMeeting(list, Date.now(), 6e4, 2 * 864e5);
  const num2 = /* @__PURE__ */ __name((k) => u.searchParams.get(k) != null && u.searchParams.get(k) !== "" ? +u.searchParams.get(k) : void 0, "num");
  const d = m ? await readDecision(bank, Date.parse(m), { lo: num2("lo"), hi: num2("hi"), value: num2("v") }).catch(() => null) : null;
  return new Response(JSON.stringify({ bank, meeting: m, decision: d, checked: (/* @__PURE__ */ new Date()).toISOString() }), { headers: head });
}
__name(decisionOnly, "decisionOnly");
var rates_default = /* @__PURE__ */ __name(async (req) => {
  {
    let u = null;
    try {
      u = new URL(req.url);
    } catch {
    }
    if (u?.searchParams.get("decision")) return decisionOnly(u);
  }
  const errs = [], now = Date.now();
  const noBls = (() => {
    try {
      return new URL(req.url).searchParams.get("nobls") === "1";
    } catch {
      return false;
    }
  })();
  const fomcLeft = FOMC.filter((d) => Date.parse(d) > now);
  const futMonths = [];
  {
    const d = /* @__PURE__ */ new Date();
    for (let i = 0; i < 9; i++) {
      const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i, 1));
      futMonths.push([x.getUTCFullYear(), x.getUTCMonth() + 1]);
    }
  }
  const [F, BR, DFR, TR, FM, UKM, UKG, EAY, USC, UKC, EAC, FUT] = await Promise.all([
    safe(fed(), errs, "fed"),
    safe(boeDaily("IUDBEDR"), errs, "boe"),
    safe(ecbSeries("FM", "D.U2.EUR.4F.KR.DFR.LEV"), errs, "ecb"),
    safe(treasury(), errs, "treasury"),
    safe(freddie(), errs, "freddie"),
    safe(boeMonthly(["IUMBV34", "IUMBV42"]), errs, "boe_mortgage"),
    safe(boeDaily("IUDMNPY"), errs, "gilts"),
    safe(ecbSeries("YC", "B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y"), errs, "ecb_yield"),
    noBls ? null : safe(usCpi(), errs, "bls"),
    safe(ukCpi(), errs, "ons"),
    safe(euroInflation(), errs, "ecb_hicp"),
    safe(fedFutures(futMonths), errs, "futures")
  ]);
  const PM = {};
  await Promise.all([["fed", FOMC], ["boe", MPC], ["ecb", ECBM]].map(async ([b, list]) => {
    PM[b] = await safe(polymarket(b, list.filter((d) => Date.parse(d) > now)), errs, "polymarket_" + b);
  }));
  const banks = [];
  if (F) {
    const cur = F.at(-1), mid = F.map((r) => [r.d, r.hi]);
    const dec = decisions(mid, 1).map((x, i, a) => ({ ...x, lo: x.value - (cur.hi - cur.lo) }));
    const path = FUT && Object.keys(FUT).length ? fedPath(cur.effr, FUT, fomcLeft.slice(0, 4)) : [];
    banks.push({
      id: "fed",
      name: "Federal Reserve",
      short: "Fed",
      flag: "\u{1F1FA}\u{1F1F8}",
      what: "Fed funds target range",
      lo: cur.lo,
      hi: cur.hi,
      value: cur.hi,
      effective: cur.effr,
      date: cur.d,
      decisions: dec.slice(-10),
      series: thin(F.map((r) => [r.d, r.hi]), 5),
      next: fomcLeft[0] || null,
      meetings: fomcLeft.slice(0, 6),
      path,
      note: "Decided at the second day of each FOMC meeting, 2pm New York time. The 27 Oct 2027 meeting is for strategy only, with no rate decision."
    });
  }
  if (BR?.length) {
    const cur = lastOf(BR), dec = decisions(BR);
    banks.push({
      id: "boe",
      name: "Bank of England",
      short: "BoE",
      flag: "\u{1F1EC}\u{1F1E7}",
      what: "Bank Rate",
      value: cur[1],
      date: cur[0],
      decisions: dec.slice(-10),
      series: thin(BR, 5),
      next: nextOf(MPC),
      meetings: MPC.filter((d) => Date.parse(d) > now).slice(0, 6),
      note: "Announced at noon UK time with the MPC minutes."
    });
  }
  if (DFR?.length) {
    const cur = lastOf(DFR), dec = decisions(DFR, 6);
    banks.push({
      id: "ecb",
      name: "European Central Bank",
      short: "ECB",
      flag: "\u{1F1EA}\u{1F1FA}",
      what: "Deposit facility rate",
      value: cur[1],
      date: cur[0],
      decisions: dec.slice(-10),
      series: thin(DFR, 5),
      next: nextOf(ECBM),
      meetings: ECBM.filter((d) => Date.parse(d) > now).slice(0, 6),
      note: "Announced at 14:15 Frankfurt time, press conference at 14:45."
    });
  }
  const yld = /* @__PURE__ */ __name((id, name, s, src, extra = {}) => s?.length ? { id, name, value: lastOf(s)[1], date: lastOf(s)[0], w1: before(s, 7), m1: before(s, 30), y1: before(s, 365), series: thin(s.filter((p) => Date.parse(p[0]) > now - 400 * 864e5), 3), src, ...extra } : null, "yld");
  const yields = [
    TR && yld("us2", "US 2-year", TR.y2, "US Treasury", {}),
    TR && yld("us10", "US 10-year", TR.y10, "US Treasury", { live: "^TNX" }),
    TR && yld("us30", "US 30-year", TR.y30, "US Treasury", { live: "^TYX" }),
    yld("uk10", "UK 10-year gilt", UKG, "Bank of England"),
    yld("ea10", "Euro area 10-year", EAY, "ECB (AAA-rated governments)")
  ].filter(Boolean);
  if (TR?.y2?.length && TR?.y10?.length) yields.curve = { us: +(lastOf(TR.y10)[1] - lastOf(TR.y2)[1]).toFixed(2), usY1: before(TR.y10, 365) != null && before(TR.y2, 365) != null ? +(before(TR.y10, 365) - before(TR.y2, 365)).toFixed(2) : null };
  const mort = [];
  if (FM?.length) {
    const s = FM.map((r) => [r[0], r[1]]);
    mort.push({ id: "us30m", name: "US 30-year fixed", flag: "\u{1F1FA}\u{1F1F8}", value: lastOf(s)[1], date: lastOf(s)[0], prev: s.at(-2)?.[1], y1: before(s, 365), series: thin(s.filter((p) => Date.parse(p[0]) > now - 400 * 864e5), 1), next: freddieNext(lastOf(s)[0]), freq: "Weekly, Thursdays", src: "Freddie Mac" });
    const s15 = FM.filter((r) => r[2] != null).map((r) => [r[0], r[2]]);
    if (s15.length) mort.push({ id: "us15m", name: "US 15-year fixed", flag: "\u{1F1FA}\u{1F1F8}", value: lastOf(s15)[1], date: lastOf(s15)[0], prev: s15.at(-2)?.[1], y1: before(s15, 365), series: thin(s15.filter((p) => Date.parse(p[0]) > now - 400 * 864e5), 1), next: freddieNext(lastOf(s15)[0]), freq: "Weekly, Thursdays", src: "Freddie Mac" });
  }
  if (UKM) for (const [k, nm] of [["IUMBV34", "UK 2-year fixed (75% LTV)"], ["IUMBV42", "UK 5-year fixed (75% LTV)"]]) {
    const s = UKM[k];
    if (s?.length) mort.push({ id: k, name: nm, flag: "\u{1F1EC}\u{1F1E7}", value: lastOf(s)[1], date: lastOf(s)[0], prev: s.at(-2)?.[1], y1: before(s, 365), series: s.slice(-24), next: null, freq: "Monthly, early in the month", src: "Bank of England" });
  }
  const infl = [];
  if (USC) {
    infl.push({ id: "uscpi", name: "US inflation (CPI)", flag: "\u{1F1FA}\u{1F1F8}", value: lastOf(USC.all)[1], date: lastOf(USC.all)[0], prev: USC.all.at(-2)?.[1], series: USC.all.slice(-36), next: nextOf(US_CPI), src: "BLS", target: 2, est: !!lastOf(USC.all)[2] });
    if (USC.core.length) infl.push({ id: "uscore", name: "US core inflation", flag: "\u{1F1FA}\u{1F1F8}", value: lastOf(USC.core)[1], date: lastOf(USC.core)[0], prev: USC.core.at(-2)?.[1], series: USC.core.slice(-36), next: nextOf(US_CPI), src: "BLS", target: 2, est: !!lastOf(USC.core)[2] });
  }
  if (UKC?.series?.length) infl.push({ id: "ukcpi", name: "UK inflation (CPI)", flag: "\u{1F1EC}\u{1F1E7}", value: lastOf(UKC.series)[1], date: lastOf(UKC.series)[0], prev: UKC.series.at(-2)?.[1], series: UKC.series.slice(-36), next: UKC.next && Date.parse(UKC.next) > now ? UKC.next : null, src: "ONS", target: 2 });
  if (EAC?.length) infl.push({ id: "eahicp", name: "Euro-area inflation", flag: "\u{1F1EA}\u{1F1FA}", value: lastOf(EAC)[1], date: lastOf(EAC)[0], prev: EAC.at(-2)?.[1], series: EAC.slice(-36), next: nextOf(EA_HICP), freq: "Monthly, flash estimate at the start of the month", src: "Eurostat via ECB", target: 2 });
  banks.forEach((b) => {
    if (PM[b.id]) b.poly = PM[b.id];
  });
  await Promise.all(banks.map(async (b) => {
    const m = recentMeeting(LISTS()[b.id] || [], now, 0, 3 * 864e5);
    if (!m) return;
    b.prevMeeting = m;
    const d = await readDecision(b.id, Date.parse(m), { lo: b.lo, hi: b.hi, value: b.value }).catch(() => null);
    if (!d) return;
    b.lastDecision = { at: m, ...d };
    if (d.value !== b.value) {
      b.value = d.value;
      if (d.lo != null) {
        b.lo = d.lo;
        b.hi = d.hi;
      }
      b.date = m.slice(0, 10);
      b.fromStatement = true;
      const t = Date.parse(m);
      if (!(b.decisions || []).some((x) => Math.abs(Date.parse(x.date) - t) < 10 * 864e5)) (b.decisions ||= []).push({ date: m.slice(0, 10), value: d.value, change: d.change, ...d.lo != null ? { lo: d.lo } : {} });
    }
  }));
  const realOf = { fed: "uscpi", boe: "ukcpi", ecb: "eahicp" };
  banks.forEach((b) => {
    const i = infl.find((x) => x.id === realOf[b.id]);
    if (i) b.real = +((b.effective ?? b.value) - i.value).toFixed(2);
  });
  const body = { fetched: (/* @__PURE__ */ new Date()).toISOString(), blsAt: USC ? (/* @__PURE__ */ new Date()).toISOString() : void 0, banks, yields, curve: yields.curve || null, mortgages: mort, inflation: infl, errors: errs };
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=300", "netlify-cdn-cache-control": "public, s-maxage=1800, stale-while-revalidate=3600" }
  });
}, "default");

// netlify/functions/calendar.mjs
var COUNTRIES = ["USD", "GBP", "EUR", "CNY", "JPY"];
var KEY = /(core )?cpi|non-farm|unemployment rate|federal funds|fomc|pce|gdp|retail sales|ppi|official bank rate|monetary policy|main refinancing|ism (manufacturing|services)|jolts|unemployment claims/i;
var SCHEDULE = [
  ["2026-11-25T08:30:00-05:00", "USD", "Core PCE Price Index (October)", "The Fed's preferred inflation gauge"],
  ["2026-11-25T08:30:00-05:00", "USD", "GDP, Q3 second estimate", "Economic growth"],
  ["2026-12-01T10:00:00-05:00", "USD", "JOLTS Job Openings (October)", "Job openings"],
  ["2026-12-04T08:30:00-05:00", "USD", "Non-Farm Payrolls and Unemployment Rate (November)", "The monthly US jobs report"],
  ["2026-12-09T14:00:00-05:00", "USD", "Fed interest-rate decision (FOMC) and projections", "Rate decision, then the Fed Chair press conference at 2:30pm ET"],
  ["2026-12-10T08:30:00-05:00", "USD", "CPI and Core CPI (November)", "US inflation, headline and excluding food and energy"],
  ["2026-12-15T08:30:00-05:00", "USD", "PPI (November)", "Producer (wholesale) inflation"],
  ["2026-12-17T12:00:00+00:00", "GBP", "Bank of England rate decision", "MPC decision and minutes"],
  ["2026-12-17T14:15:00+01:00", "EUR", "ECB rate decision", "Press conference follows at 14:45 CET"],
  ["2026-12-23T08:30:00-05:00", "USD", "Core PCE Price Index (November)", "The Fed's preferred inflation gauge"],
  ["2026-12-23T08:30:00-05:00", "USD", "GDP, Q3 third estimate", "Economic growth"],
  ["2027-01-05T10:00:00-05:00", "USD", "JOLTS Job Openings (November)", "Job openings"],
  ["2027-01-08T08:30:00-05:00", "USD", "Non-Farm Payrolls and Unemployment Rate (December)", "The monthly US jobs report"],
  ["2027-01-13T08:30:00-05:00", "USD", "CPI and Core CPI (December)", "US inflation, headline and excluding food and energy"],
  ["2027-01-14T08:30:00-05:00", "USD", "PPI (December)", "Producer (wholesale) inflation"],
  ["2027-01-27T14:00:00-05:00", "USD", "Fed interest-rate decision (FOMC)", "Rate decision, then the Fed Chair press conference at 2:30pm ET"],
  ["2027-02-04T14:15:00+01:00", "EUR", "ECB rate decision", "Press conference follows at 14:45 CET"],
  // BLS Employment Situation and BEA 2027 schedules (published Oct 2026)
  ["2027-01-28T08:30:00-05:00", "USD", "GDP, Q4 advance estimate", "Economic growth"],
  ["2027-01-28T08:30:00-05:00", "USD", "Core PCE Price Index (December)", "The Fed's preferred inflation gauge"],
  ["2027-02-05T08:30:00-05:00", "USD", "Non-Farm Payrolls and Unemployment Rate (January)", "The monthly US jobs report"],
  ["2027-02-25T08:30:00-05:00", "USD", "GDP, Q4 second estimate", "Economic growth"],
  ["2027-02-25T08:30:00-05:00", "USD", "Core PCE Price Index (January)", "The Fed's preferred inflation gauge"],
  ["2027-03-05T08:30:00-05:00", "USD", "Non-Farm Payrolls and Unemployment Rate (February)", "The monthly US jobs report"],
  ["2027-03-31T08:30:00-04:00", "USD", "GDP, Q4 third estimate", "Economic growth"],
  ["2027-03-31T08:30:00-04:00", "USD", "Core PCE Price Index (February)", "The Fed's preferred inflation gauge"],
  ["2027-04-02T08:30:00-04:00", "USD", "Non-Farm Payrolls and Unemployment Rate (March)", "The monthly US jobs report"],
  ["2027-04-14T08:30:00-04:00", "USD", "PPI (March)", "Producer (wholesale) inflation"],
  ["2027-04-29T08:30:00-04:00", "USD", "GDP, Q1 advance estimate", "Economic growth"],
  ["2027-04-29T08:30:00-04:00", "USD", "Core PCE Price Index (March)", "The Fed's preferred inflation gauge"],
  ["2027-05-07T08:30:00-04:00", "USD", "Non-Farm Payrolls and Unemployment Rate (April)", "The monthly US jobs report"],
  ["2027-05-27T08:30:00-04:00", "USD", "GDP, Q1 second estimate", "Economic growth"],
  ["2027-05-27T08:30:00-04:00", "USD", "Core PCE Price Index (April)", "The Fed's preferred inflation gauge"]
].map(([date, country, title, hint]) => ({ date: new Date(date).toISOString(), country, title, hint, forecast: "", previous: "", key: true, official: true }));
var HEALTH = [
  ["2026-11-24T09:00:00-05:00", "USD", "Case-Shiller home prices (September)", "US house prices, 20 cities and national", "housing", true],
  ["2026-11-25T10:00:00-05:00", "USD", "New home sales (October)", "Sales of newly built US homes", "housing", false],
  ["2026-12-01T07:00:00+00:00", "GBP", "Nationwide house price index (November)", "UK house prices from the biggest building society", "housing", true],
  ["2026-12-01T09:30:00+00:00", "GBP", "Bank of England mortgage approvals (October)", "Money and Credit: approvals and mortgage lending", "housing", true],
  ["2026-12-07T07:00:00+00:00", "GBP", "Halifax house price index (November)", "UK house prices from the biggest mortgage lender", "housing", true],
  ["2026-12-16T09:30:00+00:00", "GBP", "UK house price index (October)", "Official UK and Northern Ireland house prices (ONS)", "housing", false],
  ["2026-12-17T08:30:00-05:00", "USD", "Housing starts and building permits (November)", "New US homes started and approved", "housing", false],
  ["2026-12-23T10:00:00-05:00", "USD", "New home sales (November)", "Sales of newly built US homes", "housing", false],
  ["2026-12-29T09:00:00-05:00", "USD", "Case-Shiller home prices (October)", "US house prices, 20 cities and national", "housing", true],
  ["2027-01-05T07:00:00+00:00", "GBP", "Nationwide house price index (December)", "UK house prices from the biggest building society", "housing", true],
  // Q1 2027: each publisher's usual day, not yet confirmed (marked expected)
  ["2027-01-04T09:30:00+00:00", "GBP", "Bank of England mortgage approvals (November)", "Money and Credit: approvals and mortgage lending", "housing", true],
  ["2027-01-07T07:00:00+00:00", "GBP", "Halifax house price index (December)", "UK house prices from the biggest mortgage lender", "housing", true],
  ["2027-01-20T09:30:00+00:00", "GBP", "UK house price index (November)", "Official UK and Northern Ireland house prices (ONS)", "housing", true],
  ["2027-01-20T08:30:00-05:00", "USD", "Housing starts and building permits (December)", "New US homes started and approved", "housing", true],
  ["2027-01-26T09:00:00-05:00", "USD", "Case-Shiller home prices (November)", "US house prices, 20 cities and national", "housing", true],
  ["2027-01-26T10:00:00-05:00", "USD", "New home sales (December)", "Sales of newly built US homes", "housing", true],
  ["2027-02-01T07:00:00+00:00", "GBP", "Nationwide house price index (January)", "UK house prices from the biggest building society", "housing", true],
  ["2027-02-01T09:30:00+00:00", "GBP", "Bank of England mortgage approvals (December)", "Money and Credit: approvals and mortgage lending", "housing", true],
  ["2027-02-05T07:00:00+00:00", "GBP", "Halifax house price index (January)", "UK house prices from the biggest mortgage lender", "housing", true],
  ["2027-02-17T09:30:00+00:00", "GBP", "UK house price index (December)", "Official UK and Northern Ireland house prices (ONS)", "housing", true],
  ["2027-02-18T08:30:00-05:00", "USD", "Housing starts and building permits (January)", "New US homes started and approved", "housing", true],
  ["2027-02-23T09:00:00-05:00", "USD", "Case-Shiller home prices (December)", "US house prices, 20 cities and national", "housing", true],
  ["2027-02-24T10:00:00-05:00", "USD", "New home sales (January)", "Sales of newly built US homes", "housing", true],
  ["2027-03-01T07:00:00+00:00", "GBP", "Nationwide house price index (February)", "UK house prices from the biggest building society", "housing", true],
  ["2027-03-01T09:30:00+00:00", "GBP", "Bank of England mortgage approvals (January)", "Money and Credit: approvals and mortgage lending", "housing", true],
  ["2027-03-05T07:00:00+00:00", "GBP", "Halifax house price index (February)", "UK house prices from the biggest mortgage lender", "housing", true],
  ["2027-03-17T08:30:00-04:00", "USD", "Housing starts and building permits (February)", "New US homes started and approved", "housing", true],
  ["2027-03-24T09:30:00+00:00", "GBP", "UK house price index (January)", "Official UK and Northern Ireland house prices (ONS)", "housing", true],
  ["2027-03-24T10:00:00-04:00", "USD", "New home sales (February)", "Sales of newly built US homes", "housing", true],
  ["2027-03-30T09:00:00-04:00", "USD", "Case-Shiller home prices (January)", "US house prices, 20 cities and national", "housing", true]
].map(([date, country, title, hint, cat, expected]) => ({ date: new Date(date).toISOString(), country, title, hint, cat, expected, forecast: "", previous: "", key: false, official: true }));
var monthName = /* @__PURE__ */ __name((d) => new Date(new Date(d).getTime() - 20 * 864e5).toLocaleString("en-GB", { month: "long", timeZone: "UTC" }), "monthName");
var DERIVED = [
  ...FOMC.map((d) => [d, "USD", "Fed interest-rate decision (FOMC)", "Rate decision, then the Fed Chair press conference at 2:30pm ET"]),
  ...MPC.map((d) => [d, "GBP", "Bank of England rate decision", "MPC decision and minutes"]),
  ...ECBM.map((d) => [d, "EUR", "ECB rate decision", "Press conference follows at 14:45 CET"]),
  ...EA_HICP.map((d) => [d, "EUR", `Euro-area inflation, flash (${monthName(d)})`, "Eurostat\u2019s first estimate of euro-area inflation"]),
  ...US_CPI.map((d) => [d, "USD", `CPI and Core CPI (${monthName(d)})`, "US inflation, headline and excluding food and energy"])
].map(([date, country, title, hint]) => ({ date: new Date(date).toISOString(), country, title, hint, forecast: "", previous: "", key: true, official: true }));
async function week(name) {
  try {
    const r = await fetch(`https://nfs.faireconomy.media/ff_calendar_${name}.json`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; WatchDawg/1.0)" } });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  } catch (e) {
    return [];
  }
}
__name(week, "week");
var nyAt = /* @__PURE__ */ __name((ymd, hm) => {
  const m = +ymd.slice(5, 7), off = m >= 4 && m <= 10 ? "-04:00" : "-05:00";
  return (/* @__PURE__ */ new Date(`${ymd}T${hm}:00${off}`)).toISOString();
}, "nyAt");
function eiaEvents(rows) {
  const r = (rows || []).map((x) => ({ p: x.period, v: +x.value })).filter((x) => x.p && !isNaN(x.v)).sort((a, b) => b.p.localeCompare(a.p));
  if (r.length < 2) return [];
  const rel = /* @__PURE__ */ __name((p) => new Date(Date.parse(p + "T12:00:00Z") + 5 * 864e5).toISOString().slice(0, 10), "rel");
  const chg = ((r[0].v - r[1].v) / 1e3).toFixed(1), title = "US crude oil inventories (EIA)", hint = "Weekly change in US commercial crude stocks; a fall (draw) tends to lift oil prices";
  const last = { date: nyAt(rel(r[0].p), "10:30"), country: "USD", title, hint, forecast: "", previous: "", key: false, official: true, result: `${chg > 0 ? "+" : ""}${chg}M barrels` };
  const nx = new Date(Date.parse(r[0].p + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
  return [last, { date: nyAt(rel(nx), "10:30"), country: "USD", title, hint, forecast: "", previous: `${chg > 0 ? "+" : ""}${chg}M`, key: false, official: true }];
}
__name(eiaEvents, "eiaEvents");
async function eia(key) {
  const u = `https://api.eia.gov/v2/petroleum/stoc/wstk/data/?api_key=${encodeURIComponent(key)}&frequency=weekly&data[0]=value&facets[series][]=WCESTUS1&start=${new Date(Date.now() - 70 * 864e5).toISOString().slice(0, 10)}&sort[0][column]=period&sort[0][direction]=desc&length=20`;
  const j = await fetch(u, { signal: AbortSignal.timeout(8e3) }).then((r) => r.json());
  return eiaEvents(j?.response?.data);
}
__name(eia, "eia");
var earnAt = /* @__PURE__ */ __name((d, time) => {
  const pre = /before|pre/i.test(time || ""), m = +d.slice(5, 7), off = m >= 4 && m <= 10 ? "-04:00" : "-05:00";
  return (/* @__PURE__ */ new Date(`${d}T${pre ? "08:00" : "16:05"}:00${off}`)).toISOString();
}, "earnAt");
var EPS_CUR = { TSM: "NT$" };
function earnEvents(st) {
  const c = EPS_CUR[st.sym] || "$";
  const out = (st.past || []).map((p) => ({ date: earnAt(p.date, p.time), country: "USD", title: `${st.name} earnings`, hint: `${st.sym} quarterly results`, forecast: p.est != null ? `EPS ${c}${p.est.toFixed(2)}` : "", previous: "", key: false, official: true, earn: { sym: st.sym, cur: c, act: p.act, est: p.est, surprise: p.surprise } }));
  if (st.next) out.push({ date: earnAt(st.next, st.time), country: "USD", title: `${st.name} earnings${st.estimated ? " (date expected)" : ""}`, hint: `${st.sym} quarterly results${st.estimated ? "; the company hasn\u2019t confirmed the date yet" : ""}`, forecast: st.epsEst != null ? `EPS ${c}${st.epsEst.toFixed(2)}` : "", previous: "", key: false, official: true, expected: !!st.estimated, earn: { sym: st.sym } });
  return out;
}
__name(earnEvents, "earnEvents");
var calendar_default = /* @__PURE__ */ __name(async () => {
  const all = await week("thisweek");
  const seen = /* @__PURE__ */ new Set();
  const events = all.filter((e) => COUNTRIES.includes(e.country) && e.impact === "High").map((e) => ({ title: e.title, country: e.country, date: e.date, forecast: e.forecast || "", previous: e.previous || "", key: KEY.test(e.title) && ["USD", "GBP", "EUR"].includes(e.country) })).filter((e) => {
    const k = e.title + e.country + e.date;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).sort((a, b) => new Date(a.date) - new Date(b.date));
  const near = /* @__PURE__ */ __name((a, b) => a.country === b.country && Math.abs(new Date(a.date) - new Date(b.date)) < 3 * 36e5, "near");
  const horizon = Date.now() + 75 * 864e5;
  const ff = events.slice();
  SCHEDULE.forEach((e) => {
    if (new Date(e.date) < horizon && !ff.some((f) => near(f, e))) events.push(e);
  });
  DERIVED.forEach((e) => {
    if (new Date(e.date) < horizon && new Date(e.date) > Date.now() - 8 * 864e5 && !events.some((f) => near(f, e))) events.push(e);
  });
  HEALTH.forEach((e) => {
    if (new Date(e.date) < horizon && new Date(e.date) > Date.now() - 8 * 864e5 && !ff.some((f) => f.title.toLowerCase() === e.title.toLowerCase())) events.push(e);
  });
  try {
    const ej = await fetch("https://raw.githubusercontent.com/andrewbond24007/watch-dawg/data/earnings.json", { signal: AbortSignal.timeout(6e3) }).then((r) => r.ok ? r.json() : null);
    for (const st of ej?.stocks || []) events.push(...earnEvents(st).filter((e) => new Date(e.date) < horizon && new Date(e.date) > Date.now() - 8 * 864e5));
  } catch (e) {
  }
  try {
    let ev = [];
    const sj = await fetch("https://raw.githubusercontent.com/andrewbond24007/watch-dawg/data/eia.json", { signal: AbortSignal.timeout(6e3) }).then((r) => r.ok ? r.json() : null).catch(() => null);
    if (sj?.rows) ev = eiaEvents(sj.rows);
    else if (process.env.EIA_KEY) ev = await eia(process.env.EIA_KEY);
    for (const e of ev) if (new Date(e.date) > Date.now() - 8 * 864e5) events.push(e);
  } catch (e) {
  }
  events.sort((a, b) => new Date(a.date) - new Date(b.date));
  return new Response(JSON.stringify({ events, fetched: (/* @__PURE__ */ new Date()).toISOString() }), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=300", "netlify-cdn-cache-control": "public, s-maxage=900, stale-while-revalidate=1800", "access-control-allow-origin": "*" }
  });
}, "default");

// netlify/functions/candles.mjs
var RES = [5, 15, 30, 60, 180, 240, 480, 720, 1440];
var json = /* @__PURE__ */ __name((o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "public, max-age=60", "netlify-cdn-cache-control": "public, s-maxage=60, stale-while-revalidate=120", "access-control-allow-origin": "*", "netlify-vary": "query" } }), "json");
var candles_default = /* @__PURE__ */ __name(async (req) => {
  const u = new URL(req.url);
  const sym = (u.searchParams.get("symbol") || "").toUpperCase();
  if (!/^[A-Z0-9]{1,15}\/[A-Z0-9]{1,15}$/.test(sym)) return json({ error: "bad symbol" }, 400);
  const res = RES.includes(+u.searchParams.get("res")) ? +u.searchParams.get("res") : 60;
  const count = Math.min(500, Math.max(10, +u.searchParams.get("count") || 120));
  const to = Math.floor(Date.now() / 1e3);
  const H3 = { headers: { "User-Agent": "Mozilla/5.0 (compatible; WatchDawg/1.0)", Accept: "application/json" } };
  const [c, t] = await Promise.all([
    fetch(`https://api.nonkyc.io/api/v2/market/candles?symbol=${encodeURIComponent(sym)}&resolution=${res}&countBack=${count}&to=${to}&firstDataRequest=1`, H3).then((r) => r.json()).catch(() => null),
    fetch(`https://api.nonkyc.io/api/v2/ticker/${sym.replace("/", "_")}`, H3).then((r) => r.json()).catch(() => null)
  ]);
  const bars = (Array.isArray(c?.bars) ? c.bars : []).map((b) => ({ t: b.time > 1e12 ? b.time : b.time * 1e3, o: +b.open, h: +b.high, l: +b.low, c: +b.close, v: +b.volume })).filter((b) => b.c > 0).sort((a, b) => a.t - b.t);
  const ticker = t && t.last_price ? { last: +t.last_price, prev: +t.previous_day_price || null, high: +t.high || null, low: +t.low || null, vol: +t.target_volume || null } : null;
  return json({ symbol: sym, res, bars, ticker });
}, "default");

// netlify/functions/quotes.mjs
var quotes_default = /* @__PURE__ */ __name(async (req) => {
  const url = new URL(req.url);
  const syms = (url.searchParams.get("s") || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 25);
  const wantSpark = url.searchParams.get("spark") === "1";
  const wantCandles = url.searchParams.get("candles") === "1";
  const hourly = /* @__PURE__ */ __name(async (s) => {
    try {
      const h = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=2d&interval=60m&includePrePost=true`,
        { headers: { "User-Agent": "Mozilla/5.0 (compatible; WatchDawg/1.0)" }, signal: AbortSignal.timeout(8e3) }
      ).then((r) => r.json());
      const q = h?.chart?.result?.[0]?.indicators?.quote?.[0] || {};
      const r4 = /* @__PURE__ */ __name((x) => +(+x).toFixed(4), "r4");
      return (q.close || []).map((c, i) => [q.open?.[i], q.high?.[i], q.low?.[i], c]).filter((b) => b.every((x) => x != null && x > 0)).slice(-24).map((b) => b.map(r4));
    } catch (e) {
      return [];
    }
  }, "hourly");
  const thin2 = /* @__PURE__ */ __name((a, n) => a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.round(i * (a.length - 1) / (n - 1))]), "thin");
  const out = {};
  const et = /* @__PURE__ */ __name((t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t * 1e3)).map((x) => [x.type, x.value]));
    return { ymd: `${p.year}-${p.month}-${p.day}`, mins: +p.hour * 60 + +p.minute };
  }, "et");
  const nextYmd = /* @__PURE__ */ __name((ymd) => new Date(Date.parse(ymd + "T12:00:00Z") + 864e5).toISOString().slice(0, 10), "nextYmd");
  await Promise.all(syms.map(async (s) => {
    try {
      const r = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=1d&interval=5m&includePrePost=true`,
        { headers: { "User-Agent": "Mozilla/5.0 (compatible; WatchDawg/1.0)" } }
      );
      const j = await r.json();
      const res = j?.chart?.result?.[0];
      const m = res?.meta;
      if (!m || m.regularMarketPrice == null) {
        out[s] = { error: j?.chart?.error?.description || "no data" };
        return;
      }
      let price = m.regularMarketPrice, prev = m.chartPreviousClose ?? m.previousClose ?? null, daily = [];
      try {
        const d = await fetch(
          `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=5d&interval=1d`,
          { headers: { "User-Agent": "Mozilla/5.0 (compatible; WatchDawg/1.0)" }, signal: AbortSignal.timeout(8e3) }
        ).then((r3) => r3.json());
        const dr = d?.chart?.result?.[0], dts = dr?.timestamp || [];
        daily = (dr?.indicators?.quote?.[0]?.close || []).map((c, i) => [dts[i], c]).filter(([t, c]) => t && c != null).map(([t, c]) => [et(t).ymd, c]);
        const dc = daily.map((x) => x[1]);
        if (dc.length >= 2) {
          price = dc[dc.length - 1];
          prev = dc[dc.length - 2];
        }
      } catch (e) {
      }
      const closes = (res.indicators?.quote?.[0]?.close || []).filter((x) => x != null);
      const last = closes.length ? closes[closes.length - 1] : price;
      const ts = res.timestamp || [], cl = res.indicators?.quote?.[0]?.close || [];
      let li = cl.length - 1;
      while (li >= 0 && cl[li] == null) li--;
      const tp = m.currentTradingPeriod || {}, lt = li >= 0 ? ts[li] : null;
      const sess = lt == null || !tp.regular ? null : lt >= tp.regular.end ? "post" : lt < tp.regular.start ? "pre" : "regular";
      const ext = sess === "post" || sess === "pre" ? { session: sess, price: +cl[li].toFixed(4), chg: price ? +((cl[li] / price - 1) * 100).toFixed(2) : null, time: lt } : null;
      let now = null;
      {
        const cands = [[lt, li >= 0 ? cl[li] : null], [m.regularMarketTime, m.regularMarketPrice]].filter(([t, v]) => t && v != null).sort((a, b) => b[0] - a[0]);
        if (cands.length) {
          const [t, v] = cands[0], e = et(t), day2 = e.mins >= 1200 ? nextYmd(e.ymd) : e.ymd;
          const ref = [...daily].reverse().find(([d]) => d < day2)?.[1] ?? (day2 > (daily.at(-1)?.[0] || "") ? price : prev);
          const sessNow = e.mins >= 1200 || e.mins < 240 ? "night" : e.mins < 570 ? "pre" : tp.regular && t >= tp.regular.end ? "post" : "regular";
          now = { price: +(+v).toFixed(4), time: t, session: sessNow, ref: ref != null ? +(+ref).toFixed(4) : null, pct: ref ? +((v / ref - 1) * 100).toFixed(2) : null };
        }
      }
      out[s] = {
        price,
        prev,
        last,
        ext,
        now,
        pct: prev ? (price / prev - 1) * 100 : null,
        lastPct: prev ? (last / prev - 1) * 100 : null,
        state: m.marketState || null,
        time: m.regularMarketTime || null,
        ...wantSpark ? { spark: thin2(closes, 24).map((x) => +x.toFixed(4)) } : {},
        ...wantCandles ? { candles: await hourly(s) } : {}
      };
    } catch (e) {
      out[s] = { error: String(e).slice(0, 120) };
    }
  }));
  return new Response(JSON.stringify(out), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=60", "access-control-allow-origin": "*", "netlify-vary": "query" }
  });
}, "default");

// netlify/functions/reaction.mjs
var SYMS = { spx: "ES=F", gold: "GC=F", btc: "BTC-USD" };
var H2 = { headers: { "User-Agent": "Mozilla/5.0 (compatible; WatchDawg/1.0)" } };
async function move(sym, t) {
  const age = Date.now() / 1e3 - t, iv = age < 6 * 86400 ? "1m" : "5m";
  try {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${iv}&period1=${t - 900}&period2=${t + 2400}`, H2);
    const j = await r.json();
    const res = j?.chart?.result?.[0];
    const ts = res?.timestamp || [], c = res?.indicators?.quote?.[0]?.close || [];
    let base = null, after = null;
    for (let i = 0; i < ts.length; i++) {
      if (c[i] == null) continue;
      if (ts[i] < t) base = c[i];
      if (ts[i] <= t + 1800) after = c[i];
    }
    return base && after && ts.some((x) => x >= t + 1500) ? Math.round((after / base - 1) * 1e4) / 100 : null;
  } catch (e) {
    return null;
  }
}
__name(move, "move");
var reaction_default = /* @__PURE__ */ __name(async (req) => {
  const q = new URL(req.url).searchParams;
  const t = Math.floor(+(q.get("at") || q.get("t")) || 0);
  const now = Date.now() / 1e3;
  if (!t || t > now + 60 || now - t > 50 * 86400) return new Response(JSON.stringify({ t, error: "bad time", now: Math.floor(now) }), { headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*", "netlify-vary": "query" } });
  const done = now > t + 1860;
  const out = {};
  if (done) await Promise.all(Object.entries(SYMS).map(async ([k, s]) => {
    out[k] = await move(s, t);
  }));
  const complete = done && Object.values(out).some((v) => v != null);
  return new Response(JSON.stringify({ t, done: complete, ...out }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300", "netlify-cdn-cache-control": `public, s-maxage=${complete ? 604800 : 120}`, "access-control-allow-origin": "*", "netlify-vary": "query" } });
}, "default");

// netlify/functions/td.mjs
var DEFAULT_KEY = "8832a67956484780a1b390aa395a0eeb";
var td_default = /* @__PURE__ */ __name(async (req) => {
  const u = new URL(req.url);
  const syms = [...new Set((u.searchParams.get("s") || "").split(",").map((s) => s.trim()).filter(Boolean))].sort().slice(0, 20);
  const key = u.searchParams.get("k") || process.env.TD_KEY || DEFAULT_KEY;
  const bucket = u.searchParams.get("b") || "";
  const json2 = /* @__PURE__ */ __name((body, maxAge) => new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "cache-control": "no-store",
      "netlify-cdn-cache-control": `public, s-maxage=${maxAge}`,
      "netlify-vary": "query"
    }
  }), "json");
  const deep = (u.searchParams.get("deep") || "").toUpperCase();
  if (deep) {
    if (!/^[A-Z.]{1,6}$/.test(deep) || !process.env.FINNHUB_KEY) return json2({ error: "not available" }, 300);
    return json2(await deepDive(deep, process.env.FINNHUB_KEY), 3600);
  }
  if (!syms.length) return json2({ error: "no symbols" }, 60);
  const fh = {}, fkey = process.env.FINNHUB_KEY;
  if (fkey) await Promise.all(syms.filter((s) => /^[A-Z.]{1,6}$/.test(s)).map(async (s) => {
    const q = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(s)}&token=${encodeURIComponent(fkey)}`, { signal: AbortSignal.timeout(8e3) }).then((r) => r.ok ? r.json() : null).catch(() => null);
    if (q && q.c > 0 && q.pc > 0) fh[s] = { pct: q.dp ?? +((q.c / q.pc - 1) * 100).toFixed(3), price: q.c, prev: q.pc, open: Date.now() / 1e3 - (q.t || 0) < 20 * 60, src: "finnhub" };
  }));
  const rest = syms.filter((s) => !fh[s]);
  if (!rest.length) return json2({ quotes: fh, at: Date.now(), bucket, src: "finnhub" }, bucket.startsWith("c") ? 6 * 3600 : 300);
  try {
    const j = await fetch(
      `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(rest.join(","))}&apikey=${encodeURIComponent(key)}`,
      { signal: AbortSignal.timeout(15e3) }
    ).then((r) => r.json());
    const untilReset = /* @__PURE__ */ __name(() => Math.max(60, Math.ceil((Date.UTC((/* @__PURE__ */ new Date()).getUTCFullYear(), (/* @__PURE__ */ new Date()).getUTCMonth(), (/* @__PURE__ */ new Date()).getUTCDate() + 1) - Date.now()) / 1e3) + 60), "untilReset");
    if (j && j.status === "error" && !j[rest[0]] && !Object.keys(fh).length) {
      const day2 = /for the day/i.test(j.message || "");
      return json2({ error: j.message || "rejected", code: j.code || null, daily: day2, retryAt: day2 ? Date.now() + untilReset() * 1e3 : null }, day2 ? untilReset() : 60);
    }
    const map = rest.length === 1 ? { [rest[0]]: j } : j, out = { ...fh };
    let limited = false;
    for (const k of rest) {
      const v = map[k];
      if (v && v.status !== "error" && v.percent_change != null && !isNaN(+v.percent_change)) out[k] = { pct: +v.percent_change, price: +v.close, prev: +v.previous_close || null, open: !!v.is_market_open };
      else {
        out[k] = { error: v?.message || "missing", code: v?.code || null };
        if (v?.code === 429) limited = true;
      }
    }
    const keep = limited ? 60 : bucket.startsWith("c") ? 6 * 3600 : 300;
    return json2({ quotes: out, at: Date.now(), bucket }, keep);
  } catch (e) {
    return Object.keys(fh).length ? json2({ quotes: fh, at: Date.now(), bucket }, 120) : json2({ error: "Twelve Data unreachable" }, 30);
  }
}, "default");
var day = /* @__PURE__ */ __name((n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), "day");
async function deepDive(sym, key) {
  const get3 = /* @__PURE__ */ __name((path) => fetch(`https://finnhub.io/api/v1/${path}${path.includes("?") ? "&" : "?"}token=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(9e3) }).then((r) => r.ok ? r.json() : null).catch(() => null), "get");
  const [prof, met, rec, earn, cal, news] = await Promise.all([
    get3(`stock/profile2?symbol=${sym}`),
    get3(`stock/metric?symbol=${sym}&metric=all`),
    get3(`stock/recommendation?symbol=${sym}`),
    get3(`stock/earnings?symbol=${sym}`),
    get3(`calendar/earnings?symbol=${sym}&from=${day(0)}&to=${day(150)}`),
    get3(`company-news?symbol=${sym}&from=${day(-7)}&to=${day(0)}`)
  ]);
  const m = met?.metric || {}, pick = /* @__PURE__ */ __name((...k) => {
    for (const x of k) if (m[x] != null && isFinite(m[x])) return +m[x];
    return null;
  }, "pick");
  const nx = (cal?.earningsCalendar || []).filter((e) => e.date >= day(0)).sort((a, b) => a.date.localeCompare(b.date))[0];
  return {
    sym,
    at: Date.now(),
    profile: prof && prof.name ? { name: prof.name, industry: prof.finnhubIndustry || "", country: prof.country || "", ipo: prof.ipo || "", web: prof.weburl || "", logo: prof.logo || "", cap: prof.marketCapitalization ?? null, cur: prof.currency || "USD" } : null,
    stats: {
      cap: pick("marketCapitalization"),
      pe: pick("peTTM", "peBasicExclExtraTTM", "peNormalizedAnnual"),
      eps: pick("epsTTM", "epsBasicExclExtraItemsTTM"),
      hi52: pick("52WeekHigh"),
      lo52: pick("52WeekLow"),
      beta: pick("beta"),
      div: pick("dividendYieldIndicatedAnnual", "currentDividendYieldTTM"),
      revGrowth: pick("revenueGrowthTTMYoy", "revenueGrowthQuarterlyYoy"),
      margin: pick("netProfitMarginTTM", "netProfitMarginAnnual"),
      ret52: pick("52WeekPriceReturnDaily")
    },
    recs: (rec || []).slice(0, 4).map((r) => ({ period: r.period, sb: r.strongBuy, b: r.buy, h: r.hold, s: r.sell, ss: r.strongSell })),
    earnings: (earn || []).slice(0, 4).map((e) => ({ period: e.period, q: e.quarter, y: e.year, act: e.actual, est: e.estimate, surprise: e.surprisePercent })),
    next: nx ? { date: nx.date, hour: nx.hour || "", est: nx.epsEstimate ?? null } : null,
    news: (news || []).filter((n) => n.headline && n.url).sort((a, b) => b.datetime - a.datetime).slice(0, 8).map((n) => ({ t: n.headline, src: n.source, at: n.datetime * 1e3, url: n.url }))
  };
}
__name(deepDive, "deepDive");

// worker/index.mjs
var FN = { actuals: actuals_default, "asset-news": asset_news_default, calendar: calendar_default, candles: candles_default, quotes: quotes_default, rates: rates_default, reaction: reaction_default, td: td_default };
var SAVED = { health: /* @__PURE__ */ __name(() => "health.json", "health"), nowcast: /* @__PURE__ */ __name(() => "nowcast.json", "nowcast"), news: /* @__PURE__ */ __name(() => "news.json", "news"), housemap: /* @__PURE__ */ __name((u) => `housemap-${(u.searchParams.get("area") || "uk").replace(/[^a-z]/g, "")}.json`, "housemap"), rates: /* @__PURE__ */ __name(() => "rates.json", "rates") };
var RAW = "https://raw.githubusercontent.com/andrewbond24007/watch-dawg/data/";
async function data(file) {
  if (!/^[\w.-]+\.json$/.test(file)) return new Response("not found", { status: 404 });
  let r = await fetch(RAW + file, { cf: { cacheTtl: 60, cacheEverything: true } });
  if (r.status === 404 && file === "news.json") r = await fetch(RAW + "news-archive.json", { cf: { cacheTtl: 60, cacheEverything: true } });
  return new Response(r.body, { status: r.status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60", "access-control-allow-origin": "*" } });
}
__name(data, "data");
async function cachedRun(fn, req, ctx) {
  const cache = caches.default, key = new Request(req.url, { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;
  let res = await fn(req);
  res = new Response(res.body, res);
  const cdn = res.headers.get("netlify-cdn-cache-control") || res.headers.get("cdn-cache-control") || "";
  const s = +((/s-maxage=(\d+)/.exec(cdn) || [])[1] || 0);
  ["netlify-cdn-cache-control", "netlify-vary", "cdn-cache-control", "vercel-cdn-cache-control"].forEach((h) => res.headers.delete(h));
  if (s > 0 && res.ok) {
    const c = res.clone();
    c.headers.set("cache-control", `public, max-age=${s}`);
    ctx.waitUntil(cache.put(key, c));
  }
  return res;
}
__name(cachedRun, "cachedRun");
var worker_default = {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.pathname.startsWith("/data/")) return data(u.pathname.slice(6));
    const m = /^\/(?:\.netlify\/functions|api)\/([a-z-]+)\/?$/.exec(u.pathname);
    if (m) {
      const name = m[1];
      if (SAVED[name] && !(name === "rates" && u.searchParams.get("decision"))) return data(SAVED[name](u));
      const fn = FN[name];
      if (!fn) return new Response(JSON.stringify({ error: "unknown function" }), { status: 404, headers: { "content-type": "application/json" } });
      try {
        return await cachedRun(fn, req, ctx);
      } catch (e) {
        return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 500, headers: { "content-type": "application/json" } });
      }
    }
    return env.ASSETS.fetch(req);
  }
};

// ../.npm/_npx/d77349f55c2be1c0/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../.npm/_npx/d77349f55c2be1c0/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-JOoejm/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../.npm/_npx/d77349f55c2be1c0/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-JOoejm/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
