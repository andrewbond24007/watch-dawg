// WatchDawg market health: housing, commercial property (CRE) and the AI trade.
// Official data from the Federal Reserve, Freddie Mac, FHFA, the BIS, the Bank of England
// and the ECB (FRED blocks cloud servers, so it isn't used), plus share prices from Yahoo.
import { fredSeries, orFred } from '../../lib/fred.mjs';
import * as XLSX from 'xlsx';
import { loadHistory, mergeHistory } from '../../lib/history.mjs';
import { freddieSeries } from '../../lib/freddie.mjs';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' };
const T = (ms) => AbortSignal.timeout(ms);
const START = '2019-01-01';

// Small CSV parser that copes with quoted fields (BIS metadata columns contain commas).
function csv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.length > 1);
}
const qDate = (p) => { const m = /(\d{4})-Q(\d)/.exec(p); return m ? `${m[1]}-${String(m[2] * 3 - 2).padStart(2, '0')}-01` : p; };
// BIS residential (WS_SPP, real index) or commercial (WS_CPP) property prices, straight from the BIS API.
async function bis(flow, key, by = 'REF_AREA') {
  const r = await fetch(`https://stats.bis.org/api/v2/data/dataflow/BIS/${flow}/1.0/${key}?format=csv&startPeriod=2017`, { headers: UA, signal: T(9000) });
  if (!r.ok) throw new Error('BIS ' + r.status);
  const rows = csv(await r.text()), h = rows[0];
  const iK = h.indexOf(by), iT = h.indexOf('TIME_PERIOD'), iV = h.indexOf('OBS_VALUE');
  const out = {};
  for (const c of rows.slice(1)) if (c[iV] !== '' && !isNaN(+c[iV])) (out[c[iK]] ||= []).push([qDate(c[iT]), +c[iV]]);
  Object.values(out).forEach((s) => s.sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  return out;
}
// Federal Reserve delinquency rates on bank loans (seasonally adjusted), quarterly.
// with a FRED key, FRED's copy of the same Fed and FHFA series comes first (an official API is steadier than reading
// their web pages and files); without one, or if FRED fails, the pages are read as before
const fredFirst = async (fred, page) => { if (process.env.FRED_KEY) { try { return await fred(); } catch (e) { /* fall through */ } } return page(); };
async function fedDelinq() { return fredFirst(async () => { const [res, com] = await Promise.all([fredSeries('DRSFRMACBS', START), fredSeries('DRCRELEXFACBS', START)]); return { res, com }; }, fedDelinqPage); }
async function fedDelinqPage() {
  const r = await fetch('https://www.federalreserve.gov/releases/chargeoff/delallsa.htm', { headers: UA, signal: T(9000) });
  if (!r.ok) throw new Error('Fed ' + r.status);
  const h = await r.text(), res = [], com = [];
  for (const m of h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const c = [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((x) => x[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim());
    const q = /^(\d{4}):(\d)$/.exec(c[0] || '');
    if (!q || +q[1] < 2017) continue;
    const d = `${q[1]}-${String(q[2] * 3 - 2).padStart(2, '0')}-01`;
    if (!isNaN(+c[2]) && c[2] !== '') res.push([d, +c[2]]);
    if (!isNaN(+c[3]) && c[3] !== '') com.push([d, +c[3]]);
  }
  if (!res.length) throw new Error('Fed table changed');
  const asc = (s) => s.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { res: asc(res), com: asc(com) };
}
// Freddie Mac weekly 30-year fixed mortgage rate.
async function freddie() { return orFred(async () => (await freddieSeries(START, 9000)).map(([d, v]) => [d, v]), () => fredSeries('MORTGAGE30US', START)); }
// FHFA purchase-only house price index for the whole US, monthly (seasonally adjusted).
async function fhfa() { return fredFirst(() => fredSeries('HPIPONM226S', START), fhfaFile); }
async function fhfaFile() {
  const r = await fetch('https://www.fhfa.gov/hpi/download/monthly/hpi_master.csv', { headers: UA, signal: T(9000) });
  if (!r.ok) throw new Error('FHFA ' + r.status);
  const out = [];
  for (const l of (await r.text()).split(/\r?\n/)) {
    if (!l.startsWith('traditional,purchase-only,monthly,USA or Census Division,United States,')) continue;
    const c = l.split(','), v = +(c[9] || c[8]);
    if (+c[6] >= 2017 && !isNaN(v) && v) out.push([`${c[6]}-${String(c[7]).padStart(2, '0')}-01`, v]);
  }
  if (!out.length) throw new Error('FHFA: no US rows');
  return out;
}
async function boe(codes) {
  const u = `https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=01/Jan/2019&Dateto=now&SeriesCodes=${codes.join(',')}&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`;
  const r = await fetch(u, { headers: { ...UA, Accept: 'text/csv,*/*' }, signal: T(15000) });
  if (!r.ok) throw new Error('BoE ' + r.status);
  const lines = (await r.text()).trim().split(/\r?\n/);
  const head = lines[0].split(',').map((s) => s.trim());
  const out = {};
  codes.forEach((c) => (out[c] = []));
  const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  for (const l of lines.slice(1)) {
    const c = l.split(',');
    const m = /(\d+) (\w{3}) (\d{4})/.exec(c[0]);
    if (!m) continue;
    const d = `${m[3]}-${String(MON[m[2]] + 1).padStart(2, '0')}-01`;
    head.forEach((h, i) => { if (out[h] && c[i] && c[i].trim() !== '' && !isNaN(+c[i])) out[h].push([d, +c[i]]); });
  }
  return out;
}
async function ecb(countries) {
  const u = `https://data-api.ecb.europa.eu/service/data/MIR/M.${countries.join('+')}.B.A2C.AM.R.A.2250.EUR.N?format=csvdata&startPeriod=2019-01`;
  let r;
  try { r = await fetch(u + '&detail=dataonly', { headers: { ...UA, Accept: 'text/csv' }, signal: T(20000) }); if (!r.ok) throw new Error('ECB ' + r.status); }
  catch (e) { return ecbBackup(countries); }
  const lines = (await r.text()).trim().split(/\r?\n/);
  const head = lines[0].split(',');
  const iA = head.indexOf('REF_AREA'), iT = head.indexOf('TIME_PERIOD'), iV = head.indexOf('OBS_VALUE');
  const out = {};
  for (const l of lines.slice(1)) {
    const c = l.split(',');
    if (!c[iV] || isNaN(+c[iV])) continue;
    (out[c[iA]] ||= []).push([c[iT] + '-01', +c[iV]]);
  }
  // the ECB service sometimes leaves a country out of a combined answer: fetch any gaps from the backup
  const missing = countries.filter((c) => !out[c]?.length);
  if (missing.length) { try { Object.assign(out, await ecbBackup(missing)); } catch (e) { /* keep what we have */ } }
  return out;
}
async function ecbBackup(countries) {
  const ids = countries.map((c) => `M.${c}.B.A2C.AM.R.A.2250.EUR.N`).join('+');
  const r = await fetch(`https://api.db.nomics.world/v22/series/ECB/MIR/${ids}?observations=1`, { headers: UA, signal: T(8000) });
  if (!r.ok) throw new Error('ECB backup ' + r.status);
  const out = {};
  for (const d of (await r.json()).series?.docs || []) {
    const cc = d.series_code.split('.')[1];
    out[cc] = d.period.map((p, i) => [p + '-01', d.value[i]]).filter((x) => x[0] >= START && typeof x[1] === 'number');
  }
  return out;
}
// ---------- offices ----------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const plain = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ');
// Published Trepp readings (office CMBS delinquency, and the all-property rate including performing matured
// loans), used only for months the live reports no longer list. Sources: Trepp via Connect CRE, Scotsman Guide, CRE Daily.
const TREPP_SEED = { office: [['2025-09-01', 11.13], ['2025-10-01', 11.76], ['2026-01-01', 12.34], ['2026-09-01', 12.16]], matured: [['2026-08-01', 9.81]] };
// one Trepp monthly delinquency report (plain text) -> { date, overall, office, matured }
export function parseTrepp(t) {
  const start = t.search(/The Trepp (commercial mortgage-backed securities \(CMBS\) |CMBS )?delinquency rate/i);
  if (start < 0) return null;
  const b = t.slice(start, start + 6000);
  const mo = new RegExp(`in (${MONTHS.join('|')}) (\\d{4})`).exec(b);
  if (!mo) return null;
  const out = { date: `${mo[2]}-${String(MONTHS.indexOf(mo[1]) + 1).padStart(2, '0')}-01`, overall: null, office: null, matured: null };
  const all = /delinquency rate[^%]{0,90}?(\d{1,2}\.\d{1,2})%/i.exec(b);
  if (all) out.overall = +all[1];
  // the office reading: "office ... to 12.33%", "the office delinquency rate ... 12.33%"
  for (const o of b.matchAll(/\boffice\b/gi)) { // each mention on its own, so one can't swallow the next
    const m = /^office\b([^%]{0,110}?)(\d{1,2}\.\d{1,2})%/i.exec(b.slice(o.index)); if (!m) continue;
    if (/retail|multifamily|lodging|hotel|industrial|mixed-use|overall/i.test(m[1])) continue;
    if (/loan|tower|portfolio|building|propert/i.test(m[1]) && !/rate|basis points|bps/i.test(m[1])) continue;
    const v = +m[2]; if (v >= 4 && v <= 30) { out.office = v; break; }
  }
  const mb = /(?:matured balloon|beyond (?:their|the) maturity|past (?:their|the) maturity)[^%]{0,220}?(\d{1,2}\.\d{1,2})%/i.exec(b);
  if (mb && +mb[1] > 4) out.matured = +mb[1];
  return out;
}
// Firecrawl safety net (lib/firecrawl.mjs), set by the refresh script when a key is configured: reads a page when the
// plain read stops finding a figure, at most once a day per source and within a monthly cap
const FC = () => globalThis.__firecrawl || null;
const TREPP_HUB = 'https://www.trepp.com/trepptalk/topic/cmbs-delinquencies';
// report addresses can hold a dot ("...-to-7.73-in-november-2026")
const treppLinks = (list) => [...new Set(list)].filter((l) => /^https:\/\/www\.trepp\.com\/trepptalk\/[a-z0-9.-]+$/.test(l) && /delinquency-(rate|report)|cmbs-delinquenc/.test(l) && !/\/topic\//.test(l)).slice(0, 4);
async function trepp() {
  try { return await treppFrom(async () => {
    const h = await fetch(TREPP_HUB, { headers: UA, signal: T(8000) }).then((r) => r.text());
    const links = treppLinks([...h.matchAll(/href="(https:\/\/www\.trepp\.com\/trepptalk\/[a-z0-9.-]+)"/g)].map((m) => m[1]));
    return Promise.all(links.map((l) => fetch(l, { headers: UA, signal: T(8000) }).then((r) => r.text()).then(plain).catch(() => '')));
  }); } catch (e) {
    const fc = FC(); if (!fc) throw e;
    return treppFrom(async () => { // the hub's links, then the newest report, through Firecrawl
      const hub = await fc.scrape('trepp', TREPP_HUB, { links: true }); if (!hub) throw e;
      const l = treppLinks(hub.links)[0]; if (!l) throw e;
      const post = await fc.scrape('trepp-post', l); return post ? [post] : [];
    });
  }
}
async function treppFrom(getPosts) {
  const posts = await getPosts();
  const office = [], matured = [], overall = [];
  posts.map(parseTrepp).filter(Boolean).forEach((x) => {
    if (x.overall != null) overall.push([x.date, x.overall]);
    if (x.office != null) office.push([x.date, x.office]);
    if (x.matured != null) matured.push([x.date, x.matured]);
  });
  const merge = (live, seed) => { const m = new Map(seed); live.forEach(([d, v]) => m.set(d, v)); return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)); };
  if (!office.length && !overall.length) throw new Error('Trepp: no readings found');
  return { office: merge(office, TREPP_SEED.office), matured: matured.length ? merge(matured, TREPP_SEED.matured) : null, overall: merge(overall, []), live: office.length };
}
// Kastle weekly office occupancy (10 big US cities, share of pre-pandemic attendance).
const KASTLE = 'https://www.kastle.com/safety-wellness/getting-america-back-to-work/';
async function kastle() {
  try { return parseKastle(plain(await fetch(KASTLE, { headers: UA, signal: T(8000) }).then((r) => r.text()))); } catch (e) {
    const md = FC() && await FC().scrape('kastle', KASTLE); if (!md) throw e;
    return parseKastle(md);
  }
}
export function parseKastle(t, now = new Date()) {
  t = t.replace(/\s+/g, ' ');
  let v = null, ch = null;
  // "The national average occupancy in the Kastle Occupancy Barometer was up last week, rising 1.7 points to 56.6%"
  let m = /national average occupancy in the Kastle (?:Occupancy|Back to Work) Barometer was (up|down)[^%]{0,60}?(?:rising|falling|up|down) (\d+(?:\.\d)?) points? to (\d{2}\.\d)%/i.exec(t);
  if (m) { v = +m[3]; ch = (m[1].toLowerCase() === 'up' ? 1 : -1) * +m[2]; }
  // older wording: "a national average occupancy of 52.3%, up 0.8 points"
  if (v == null && (m = /national average occupancy of (\d{2}\.\d)%(?:,? (up|down) (\d+(?:\.\d)?) points?)?/i.exec(t))) { v = +m[1]; ch = m[3] ? (m[2].toLowerCase() === 'up' ? 1 : -1) * +m[3] : null; }
  if (v == null) throw new Error('Kastle: figure not found');
  const peak = /peak day (?:nationally|for all building classes)[^%]{0,140}?(\d{2}\.\d)%/i.exec(t);
  const we = /Week ending (\w+ \d{1,2},? \d{4})/i.exec(t), wd = we ? new Date(we[1] + ' 12:00 UTC') : null;
  let date;
  if (wd && !isNaN(wd)) date = wd.toISOString().slice(0, 10);
  else { const wk = new Date(now); wk.setUTCDate(wk.getUTCDate() - ((wk.getUTCDay() + 6) % 7) - 7); date = wk.toISOString().slice(0, 10); }
  return { value: v, prev: ch == null ? null : +(v - ch).toFixed(1), peak: peak ? +peak[1] : null, date };
}
// ---------- rental yields ----------
// Zillow typical rent (ZORI) and typical home value (ZHVI) for the whole US -> gross rental yield, monthly.
async function zillowRow(u) {
  // large files (up to ~5MB): generous timeout and one retry
  let r = null;
  for (let i = 0; i < 2 && !(r && r.ok); i++) r = await fetch(u, { headers: UA, signal: T(20000) }).catch(() => null);
  if (!r || !r.ok) throw new Error('Zillow ' + (r ? r.status : 'timed out twice'));
  const t = await r.text(), nl = t.indexOf('\n'), head = t.slice(0, nl).trim().split(',');
  const row = t.split('\n').find((l) => /^\d+,\d+,"?United States"?,country/i.test(l));
  if (!row) throw new Error('Zillow: no US row');
  const c = row.trim().split(','), out = {};
  head.forEach((h, i) => { if (/^\d{4}-\d{2}-\d{2}$/.test(h) && c[i] && !isNaN(+c[i])) out[h.slice(0, 7) + '-01'] = +c[i]; });
  return out;
}
async function usYield() {
  const [rent, val] = await Promise.all([
    zillowRow('https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_sfrcondomfr_sm_month.csv'),
    zillowRow('https://files.zillowstatic.com/research/public_csvs/zhvi/Metro_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv'),
  ]);
  const ds = Object.keys(rent).sort();
  const y = ds.filter((d) => val[d] && d >= START).map((d) => [d, +(rent[d] * 12 / val[d] * 100).toFixed(2)]);
  y.rent = ds.map((d) => [d, rent[d]]);
  return y;
}
// OECD: price-to-rent ratio as % of its long-run average (100 = normal), and the rent index.
const OECD_CC = { GBR: 'GB', IRL: 'IE', ESP: 'ES', PRT: 'PT', ITA: 'IT', GRC: 'GR', USA: 'US' };
// ONS Price Index of Private Rents: official average monthly rent for the UK and Northern Ireland.
async function onsRents() {
  const page = await fetch('https://www.ons.gov.uk/economy/inflationandpriceindices/datasets/priceindexofprivaterentsukmonthlypricestatistics', { headers: UA, signal: T(8000) }).then((r) => r.text());
  const href = (page.match(/href="(\/file\?uri=[^"]+\.xlsx)"/) || [])[1];
  if (!href) throw new Error('ONS: spreadsheet link not found');
  const buf = await fetch('https://www.ons.gov.uk' + href, { headers: UA, signal: T(15000) }).then((r) => r.arrayBuffer());
  const wb = XLSX.read(buf, { type: 'array', dense: true });
  const sh = wb.Sheets['Table 1'] || wb.Sheets[wb.SheetNames.at(-1)];
  const rows = XLSX.utils.sheet_to_json(sh, { header: 1, raw: true, blankrows: false });
  const hi = rows.findIndex((r) => r.includes('Time period') && r.includes('Rental price'));
  if (hi < 0) throw new Error('ONS: table layout changed');
  const h = rows[hi], iT = h.indexOf('Time period'), iA = h.indexOf('Area name'), iP = h.indexOf('Rental price'), iI = h.indexOf('Index');
  const out = { UK: { rent: [], idx: [] }, NI: { rent: [], idx: [] } };
  for (const r of rows.slice(hi + 1)) {
    const k = r[iA] === 'United Kingdom' ? 'UK' : r[iA] === 'Northern Ireland' ? 'NI' : null;
    if (!k || typeof r[iT] !== 'number') continue;
    const d = new Date(Date.UTC(1899, 11, 30) + r[iT] * 864e5).toISOString().slice(0, 7) + '-01';
    if (typeof r[iP] === 'number') out[k].rent.push([d, r[iP]]);
    if (typeof r[iI] === 'number') out[k].idx.push([d, r[iI]]);
  }
  if (!out.UK.rent.length) throw new Error('ONS: no UK rows');
  return out;
}
// HM Land Registry UK house price index: official average price, monthly, by region.
async function lrPrice(region) {
  const once = (m) => fetch(`https://landregistry.data.gov.uk/data/ukhpi/region/${region}/month/${m}.json`, { headers: UA, signal: T(8000) })
    .then((r) => (r.status === 404 ? 'none' : r.ok ? r.text() : null)).then((t) => { if (t === 'none') return 'none'; const v = t && /"averagePrice"\s*:\s*([\d.]+)/.exec(t); return v ? +v[1] : null; }).catch(() => null);
  const get = async (m) => { let v = await once(m); if (v === null) v = await once(m); return typeof v === 'number' ? v : null; };
  const ym = (d) => d.toISOString().slice(0, 7);
  const back = (n) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return ym(d); };
  // every month for the last 15 months (latest release and a year earlier), then quarterly back three years
  const months = [...Array.from({ length: 15 }, (_, i) => back(i + 1)), ...Array.from({ length: 7 }, (_, i) => back(18 + i * 3))];
  const vals = await Promise.all(months.map(get));
  const out = months.map((m, i) => [m + '-01', vals[i]]).filter((p) => p[1]).reverse();
  if (!out.length) throw new Error('Land Registry: no recent months');
  return out;
}
// Numbeo gross rental yields by country (crowd-sourced survey, refreshed twice a year).
async function numbeo() {
  return parseNumbeo(await fetch('https://www.numbeo.com/property-investment/rankings_by_country.jsp', { headers: UA, signal: T(8000) }).then((r) => r.text()));
}
export function parseNumbeo(t) {
  const per = /<title>[^<]*?(\d{4})(\s*Mid-Year)?/i.exec(t);
  const out = { period: per ? (per[2] ? 'Mid-' : 'Early ') + per[1] : '', date: per ? `${per[1]}-${per[2] ? '07' : '01'}-01` : null, c: {} };
  for (const m of t.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const c = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1].replace(/<[^>]+>/g, '').trim());
    // columns after the country name: price-to-income, gross yield (centre), gross yield (outside), ...
    if (c.length >= 5) { const i = c.findIndex((x) => /[A-Za-z]/.test(x)); const nums = i < 0 ? [] : c.slice(i + 1).filter((x) => /^[\d.]+$/.test(x)).map(Number); if (nums.length >= 3) out.c[c[i]] = { centre: nums[1], outside: nums[2] }; }
  }
  if (!Object.keys(out.c).length) throw new Error('Numbeo: table not found');
  return out;
}
// ---------- housing momentum ----------
// Zillow monthly US series: new pending sales, new listings, for-sale inventory, share with a price cut, days to pending, sales
const ZM = 'https://files.zillowstatic.com/research/public_csvs/';
async function zillowMomentum() {
  const f = { pend: 'new_pending/Metro_new_pending_uc_sfrcondo_sm_month.csv', newl: 'new_listings/Metro_new_listings_uc_sfrcondo_sm_month.csv', invt: 'invt_fs/Metro_invt_fs_uc_sfrcondo_sm_month.csv',
    cut: 'perc_listings_price_cut/Metro_perc_listings_price_cut_uc_sfrcondo_sm_month.csv', dtp: 'mean_doz_pending/Metro_mean_doz_pending_uc_sfrcondo_sm_month.csv', sales: 'sales_count_now/Metro_sales_count_now_uc_sfrcondo_month.csv' };
  const got = await Promise.all(Object.entries(f).map(([k, u]) => zillowRow(ZM + u).then((r) => [k, Object.keys(r).sort().map((d) => [d, r[d]])]).catch(() => [k, null])));
  const out = Object.fromEntries(got.filter(([, v]) => v && v.length));
  if (!Object.keys(out).length) throw new Error('Zillow momentum unavailable');
  return out;
}
// HMRC monthly residential property transactions (UK seasonally adjusted, and each nation unadjusted)
async function hmrcSales() {
  const page = await fetch('https://www.gov.uk/government/statistics/monthly-property-transactions-completed-in-the-uk-with-value-40000-or-above', { headers: UA, signal: T(8000) }).then((r) => r.text());
  const u = (page.match(/href="(https:\/\/assets\.publishing\.service\.gov\.uk\/[^"]+\.(?:ods|xlsx))"/) || [])[1];
  if (!u) throw new Error('HMRC: spreadsheet link not found');
  const wb = XLSX.read(await fetch(u, { headers: UA, signal: T(15000) }).then((r) => r.arrayBuffer()), { type: 'array', sheets: ['Residential_monthly'] });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Residential_monthly, { header: 1, raw: true, blankrows: false });
  const hi = rows.findIndex((r) => String(r[0]).startsWith('Month and year'));
  if (hi < 0) throw new Error('HMRC: table layout changed');
  const h = rows[hi].map(String), iNI = h.findIndex((x) => /Northern Ireland/.test(x)), iSA = h.findIndex((x) => /seasonally adjusted/i.test(x));
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const out = { uk: [], ni: [], provisional: '' };
  for (const r of rows.slice(hi + 1)) {
    const m = /^(\w+) (\d{4})/.exec(String(r[0])); if (!m || MON.indexOf(m[1]) < 0) continue;
    const d = `${m[2]}-${String(MON.indexOf(m[1]) + 1).padStart(2, '0')}-01`;
    if (typeof r[iSA] === 'number') out.uk.push([d, r[iSA]]);
    if (typeof r[iNI] === 'number') out.ni.push([d, r[iNI]]);
    if (/provisional/i.test(r[0])) out.provisional = d;
  }
  return out;
}
// CSO completed residential sales (executions), national, monthly
async function csoSales() {
  const q = { jsonrpc: '2.0', method: 'PxStat.Data.Cube_API.ReadDataset', params: { class: 'query', id: ['STATISTIC', 'C03349V04063', 'C03346V04033', 'C03341V04028', 'C03344V04031'],
    dimension: { STATISTIC: { category: { index: ['HPM04C01'] } }, C03349V04063: { category: { index: ['-'] } }, C03346V04033: { category: { index: ['-'] } }, C03341V04028: { category: { index: ['02'] } }, C03344V04031: { category: { index: ['-'] } } },
    extension: { pivot: null, codes: true, language: { code: 'en' }, format: { type: 'JSON-stat', version: '2.0' }, matrix: 'HPM04' }, version: '2.0' } };
  const url = 'https://ws.cso.ie/public/api.jsonrpc?data=' + encodeURIComponent(JSON.stringify(q));
  let j = null;
  for (let i = 0; i < 2 && !j; i++) j = await fetch(url, { headers: UA, signal: T(15000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!j?.result) throw new Error('CSO sales unavailable');
  const ds = j.result, kT = ds.id.find((k) => /TLIST/.test(k)), times = ds.dimension[kT].category.index;
  const s = times.map((t, i) => [`${t.slice(0, 4)}-${t.slice(4, 6)}-01`, ds.value[i]]).filter((p) => typeof p[1] === 'number');
  if (!s.length) throw new Error('CSO: no sales');
  return s;
}
// CSO Residential Property Price Index, 12-month change, national (monthly, about two months behind)
async function csoRppi() {
  const q = { jsonrpc: '2.0', method: 'PxStat.Data.Cube_API.ReadDataset', params: { class: 'query', id: ['STATISTIC', 'C02803V03373'],
    dimension: { STATISTIC: { category: { index: ['HPM09C04'] } }, C02803V03373: { category: { index: ['-'] } } },
    extension: { pivot: null, codes: true, language: { code: 'en' }, format: { type: 'JSON-stat', version: '2.0' }, matrix: 'HPM09' }, version: '2.0' } };
  const url = 'https://ws.cso.ie/public/api.jsonrpc?data=' + encodeURIComponent(JSON.stringify(q));
  let j = null;
  for (let i = 0; i < 2 && !j; i++) j = await fetch(url, { headers: UA, signal: T(15000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!j?.result) throw new Error('CSO price index unavailable');
  const ds = j.result, kT = ds.id.find((k) => /TLIST/.test(k)), times = ds.dimension[kT].category.index;
  const s = times.map((t, i) => [`${t.slice(0, 4)}-${t.slice(4, 6)}-01`, ds.value[i]]).filter((p) => typeof p[1] === 'number' && p[0] >= '2017');
  if (!s.length) throw new Error('CSO: no price index');
  return s;
}
const sum3 = (s) => s.slice(2).map((p, i) => [p[0], s[i][1] + s[i + 1][1] + p[1]]);
async function oecdMeasure(measure) {
  const u = `https://sdmx.oecd.org/public/rest/data/OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0/${Object.keys(OECD_CC).join('+')}.Q.${measure}.?startPeriod=2017-Q1&format=csvfile`;
  let r;
  let why = '';
  for (let i = 0; i < 2; i++) {
    r = await fetch(u, { headers: { 'User-Agent': UA['User-Agent'], Accept: 'application/vnd.sdmx.data+csv; charset=utf-8' }, signal: T(10000) }).catch((e) => { why = String(e.cause?.code || e.message); return null; });
    if (r && r.ok) break;
    if (r) why = r.status + ' ' + (await r.text()).slice(0, 80);
    await new Promise((z) => setTimeout(z, 700));
  }
  if (!r || !r.ok) return oecdBackup(measure, why);
  const rows = csv(await r.text()), h = rows[0];
  const iA = h.indexOf('REF_AREA'), iT = h.indexOf('TIME_PERIOD'), iV = h.indexOf('OBS_VALUE'), out = {};
  for (const c of rows.slice(1)) { const cc = OECD_CC[c[iA]], v = +c[iV]; if (cc && c[iV] !== '' && !isNaN(v)) (out[cc] ||= []).push([qDate(c[iT]), v]); }
  Object.values(out).forEach((s) => s.sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  return out;
}
// DBnomics mirror of the same OECD dataset (OECD often refuses cloud servers); can lag by a quarter.
async function oecdBackup(measure, why) {
  const dims = encodeURIComponent(JSON.stringify({ REF_AREA: Object.keys(OECD_CC), MEASURE: [measure], FREQ: ['Q'] }));
  const r = await fetch(`https://api.db.nomics.world/v22/series/OECD/${encodeURIComponent('DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES')}?dimensions=${dims}&observations=1&limit=50`, { headers: UA, signal: T(10000) });
  if (!r.ok) throw new Error(`OECD ${measure}: ${why}; backup ${r.status}`);
  const out = {};
  for (const d of (await r.json()).series?.docs || []) {
    const cc = OECD_CC[d.series_code.split('.')[0]];
    if (cc) out[cc] = d.period.map((p, i) => [qDate(p), d.value[i]]).filter((x) => x[0] >= '2017' && typeof x[1] === 'number');
  }
  if (!Object.keys(out).length) throw new Error(`OECD ${measure}: ${why}; backup empty`);
  return out;
}
async function oecdRent() {
  const errs = [];
  const ptr = await oecdMeasure('HPI_RPI_AVG').catch((e) => { errs.push(e.message); return null; });
  const rent = await oecdMeasure('RPI').catch((e) => { errs.push(e.message); return null; });
  if (!ptr && !rent) throw new Error(errs.join(' | '));
  return { ptr: ptr || {}, rent: rent || {} };
}
async function yahoo(sym) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1y&interval=1d&events=div`, { headers: UA, signal: T(7000) });
  const j = await r.json();
  const res = j?.chart?.result?.[0];
  if (!res) throw new Error('no data');
  const ts = res.timestamp || [], cl = res.indicators?.quote?.[0]?.close || [];
  const pts = ts.map((t, i) => [t, cl[i]]).filter((p) => p[1] != null);
  const m = res.meta;
  const price = m.regularMarketPrice ?? pts.at(-1)?.[1];
  const prevClose = m.chartPreviousClose && pts.length > 1 ? pts.at(-2)[1] : null;
  const back = (days) => { const cut = Date.now() / 1000 - days * 86400; const p = pts.find((x) => x[0] >= cut); return p ? p[1] : null; };
  const hi = Math.max(...pts.map((p) => p[1]), price);
  const pc = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);
  const step = Math.max(1, Math.floor(pts.length / 60));
  const yrAgo = Date.now() / 1000 - 365 * 86400;
  const divs = Object.values(res.events?.dividends || {}).filter((d) => d.date >= yrAgo).reduce((a, d) => a + (d.amount || 0), 0);
  const dy = price ? +(divs / price * 100).toFixed(2) : null;
  return {
    sym, price, cur: m.currency || 'USD', dy,
    d1: pc(price, prevClose), m3: pc(price, back(91)), y1: pc(price, pts[0]?.[1]), offHigh: pc(price, hi),
    spark: pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p) => +p[1].toFixed(4)),
  };
}

// ---------- helpers ----------
// 12-month change matched by date (for series with gaps or mixed spacing)
const yoyByDate = (s) => { const m = new Map(s.map((p) => [p[0].slice(0, 7), p[1]])); return s.map((p) => { const d = new Date(p[0]); d.setUTCFullYear(d.getUTCFullYear() - 1); const b = m.get(d.toISOString().slice(0, 7)); return b ? [p[0], +((p[1] / b - 1) * 100).toFixed(2)] : null; }).filter(Boolean); };
const yoy = (s, per) => s.slice(per).map((p, i) => [p[0], +((p[1] / s[i][1] - 1) * 100).toFixed(2)]);
function lastAt(s, monthsBack) {
  if (!s.length) return null;
  const end = new Date(s.at(-1)[0]); end.setMonth(end.getMonth() - monthsBack);
  let best = null;
  for (const p of s) if (new Date(p[0]) <= end) best = p;
  return best ? best[1] : null;
}
function thin(s, max = 72) {
  const cut = new Date(); cut.setFullYear(cut.getFullYear() - 5);
  const x = s.filter((p) => new Date(p[0]) >= cut);
  const step = Math.max(1, Math.ceil(x.length / max));
  return x.filter((_, i) => i % step === 0 || i === x.length - 1);
}
// metric: label, unit, freq (Q/M/W), good: which direction is healthy, lead: the key early-warning figure
function metric(id, s, o) {
  if (!s || !s.length) return null;
  const v = s.at(-1)[1], prev = s.length > 1 ? s.at(-2)[1] : null, yr = lastAt(s, 12);
  return { id, ...o, value: v, date: s.at(-1)[0], prev, yr, series: thin(s) };
}
// +1 improving, -1 worsening, 0 steady, judged against a year ago (and, for price growth, its sign)
function score(m) {
  if (!m) return null;
  const tol = m.tol ?? 0.15;
  const ref = m.vs0 ? 0 : (m.yr ?? m.prev);
  if (ref == null) return 0;
  let d = m.value - ref;
  if (m.good === 'down') d = -d;
  let s = d > tol ? 1 : d < -tol ? -1 : 0;
  if (m.kind === 'growth') { if (m.value < 0) s = Math.min(s, 0) - 1; else if (m.value > 0 && s === 0) s = 0; }
  return Math.max(-1, Math.min(1, s));
}
function stockScore(st) {
  const xs = st.filter((x) => x && x.m3 != null);
  if (!xs.length) return null;
  const avg = xs.reduce((a, x) => a + x.m3, 0) / xs.length;
  return avg > 5 ? 1 : avg < -10 ? -1 : 0;
}
function regionSignal(metrics, stocks, words) {
  let tot = 0, w = 0;
  const notes = [];
  metrics.filter(Boolean).forEach((m) => {
    if (m.noscore) { m.trend = 0; return; }
    const s = score(m), wt = m.lead ? 2 : 1;
    m.trend = s;
    tot += s * wt; w += wt;
    if (s) notes.push([Math.abs(s) * wt, `${m.short || m.label} ${s > 0 ? words.better(m) : words.worse(m)}`]);
  });
  const ss = stocks && stocks.length ? stockScore(stocks) : null;
  if (ss != null) { tot += ss; w += 1; if (ss) notes.push([1, ss > 0 ? 'shares rising' : 'shares falling']); }
  if (!w) return { signal: 'none', why: '' };
  const r = tot / w;
  const signal = r >= 0.3 ? 'green' : r <= -0.3 ? 'red' : 'amber';
  notes.sort((a, b) => b[0] - a[0]);
  return { signal, why: notes.slice(0, 2).map((n) => n[1]).join(', ') };
}
const WORDS = {
  better: (m) => (m.kind === 'growth' ? 'picking up' : m.good === 'down' ? 'easing' : 'improving'),
  worse: (m) => (m.kind === 'growth' ? (m.value < 0 ? 'falling' : 'slowing') : m.good === 'down' ? 'rising' : 'weakening'),
};
const safe = (p) => p.catch((e) => ({ error: String(e.message || e).slice(0, 80) }));

const NAMES = {
  XHB: 'US homebuilders (ETF)', VNQ: 'US property REITs (ETF)', BXP: 'BXP', SLG: 'SL Green', VNO: 'Vornado', KRC: 'Kilroy', HPP: 'Hudson Pacific', CUZ: 'Cousins',
  'DLN.L': 'Derwent London', 'GPE.L': 'Great Portland', 'GFC.PA': 'Gecina (Paris)',
  'PSN.L': 'Persimmon', 'BTRW.L': 'Barratt Redrow', 'TW.L': 'Taylor Wimpey', 'LAND.L': 'Landsec', 'BLND.L': 'British Land', 'BBOX.L': 'Tritax Big Box',
  'IRES.IR': 'I-RES (Irish rental homes)', 'GVR.IR': 'Glenveagh (Irish homebuilder)', 'MRL.MC': 'Merlin Properties (Spain)', 'COL.MC': 'Colonial (Spain/Paris offices)',
  NVDA: 'Nvidia', MSFT: 'Microsoft', GOOGL: 'Alphabet', META: 'Meta', AMZN: 'Amazon', ORCL: 'Oracle', AVGO: 'Broadcom', AMD: 'AMD', CRWV: 'CoreWeave', NBIS: 'Nebius', ANT: 'Anthropic',
};
const STOCKS = {
  us_h: ['XHB'], us_c: ['VNQ'], off_us: ['BXP', 'SLG', 'VNO', 'KRC', 'HPP', 'CUZ'], off_eu: ['DLN.L', 'GPE.L', 'GFC.PA', 'COL.MC'], uk_h: ['PSN.L', 'BTRW.L', 'TW.L'], uk_c: ['LAND.L', 'BLND.L', 'BBOX.L'],
  ie_h: ['IRES.IR', 'GVR.IR'], med_c: ['MRL.MC'],
  ai: ['NVDA', 'MSFT', 'GOOGL', 'META', 'AMZN', 'ORCL', 'AVGO', 'AMD', 'CRWV', 'NBIS', 'ANT'],
};
const MED = [['ES', '🇪🇸', 'Spain'], ['PT', '🇵🇹', 'Portugal'], ['IT', '🇮🇹', 'Italy'], ['GR', '🇬🇷', 'Greece'], ['HR', '🇭🇷', 'Croatia'], ['CY', '🇨🇾', 'Cyprus'], ['MT', '🇲🇹', 'Malta']];
const MED_EXTRA = [['AL', '🇦🇱', 'Albania'], ['ME', '🇲🇪', 'Montenegro']];

export default async (req) => {
  const allSyms = [...new Set(Object.values(STOCKS).flat())];
  const PX = ['GB', 'IE', ...MED.map((m) => m[0])];
  const [BS, BC, FD, FM, FH, B, E, Y, TR, KS, ZY, OE, TNX, ON, LRU, LRN, NB, ZMO, HM, CS, CP] = await Promise.all([
    safe(bis('WS_SPP', `Q.${PX.join("+")}.N.628`)),
    safe(bis('WS_CPP', 'Q.US.0.A.0.2.6.0')),
    safe(fedDelinq()), safe(freddie()), safe(fhfa()),
    safe(boe(['IUMBV34', 'IUMBV42', 'LPMVTVX', 'IUDMNZC'])),
    safe(ecb(['IE', 'U2', ...MED.map((m) => m[0])])),
    Promise.all(allSyms.map((s) => safe(yahoo(s)))).then((a) => Object.fromEntries(allSyms.map((s, i) => [s, a[i] && !a[i].error ? { ...a[i], name: NAMES[s] || s } : null]))),
    safe(trepp()), safe(kastle()), safe(usYield()), safe(oecdRent()), safe(yahoo('^TNX')),
    safe(onsRents()), safe(lrPrice('united-kingdom')), safe(lrPrice('northern-ireland')), safe(numbeo()),
    safe(zillowMomentum()), safe(hmrcSales()), safe(csoSales()), safe(csoRppi()),
  ]);
  const ok = (x) => (x && !x.error ? x : null);
  const F = {
    DRSFRMACBS: ok(FD)?.res, DRCRELEXFACBS: ok(FD)?.com, MORTGAGE30US: ok(FM), HPI: ok(FH),
    COMRE: ok(BC)?.US || null,
  };
  const errors = {};
  [['bis', BS], ['bis_cre', BC], ['fed', FD], ['freddie', FM], ['fhfa', FH], ['trepp', TR], ['kastle', KS], ['zillow', ZY], ['oecd', OE], ['treasury', TNX], ['ons', ON], ['landreg', LRU], ['landreg_ni', LRN], ['numbeo', NB], ['zillow_momentum', ZMO], ['hmrc', HM], ['cso_sales', CS], ['cso_prices', CP]].forEach(([k, x]) => { if (x && x.error) errors[k] = x.error; });
  if (B.error) errors.boe = B.error;
  if (E.error) errors.ecb = E.error;
  const stocks = (k) => STOCKS[k].map((s) => Y[s]).filter(Boolean);
  const bisY = (cc) => (ok(BS)?.[cc] ? yoy(BS[cc], 4) : null);

  const tr = ok(TR), ks = ok(KS), oe = ok(OE);
  const t10 = ok(TNX)?.price ?? null, g10 = !B.error && B.IUDMNZC?.length ? B.IUDMNZC.at(-1)[1] : null;
  const vsBond = (y, b, name) => (y != null && b != null ? `${y - b >= 0 ? '+' : '−'}${Math.abs(y - b).toFixed(1)} pts vs ${name} (${b.toFixed(2)}%)` : '');
  const avgDy = (st) => { const xs = st.filter((x) => x.dy != null && x.dy > 0); return xs.length ? +(xs.reduce((a, x) => a + x.dy, 0) / xs.length).toFixed(2) : null; };
  const liveYield = (id, label, st, bond, bondName) => { const v = avgDy(st), none = st.filter((x) => !x.dy).map((x) => x.name), note = none.length ? `${none.join(', ')} ${none.length > 1 ? 'pay' : 'pays'} no dividend, so ${none.length > 1 ? 'are' : 'is'} left out` : ''; return v == null ? null : { id, label, short: 'Yield', unit: '%', freq: 'D', live: true, noscore: true, value: v, prev: null, yr: null, date: new Date().toISOString().slice(0, 10), series: [], src: 'Dividends, last 12 months', extra: vsBond(v, bond, bondName) + (note ? ' · ' + note : '') }; };
  const ptr = (cc) => (oe?.ptr?.[cc] ? oe.ptr[cc].map((p) => [p[0], +(p[1] - 100).toFixed(1)]) : null);
  const rentY = (cc) => (oe?.rent?.[cc] ? yoy(oe.rent[cc], 4) : null);
  const on = ok(ON), nb = ok(NB);
  const ukYield = (k, lr) => { const r = on?.[k]?.rent, p = ok(lr); if (!r || !p) return null; const rm = new Map(r); return p.filter((x) => rm.has(x[0])).map((x) => [x[0], +(rm.get(x[0]) * 12 / x[1] * 100).toFixed(2)]); };
  const lastRent = (k) => on?.[k]?.rent?.at(-1)?.[1];
  const nbY = (name) => { const x = nb?.c?.[name]; return x ? +((x.centre + x.outside) / 2).toFixed(1) : null; };
  const nbMetric = (id, name, bond, bondName) => { const v = nbY(name), x = nb?.c?.[name]; return v == null ? null : { id, label: 'Gross rental yield (survey)', short: 'Rental yield', unit: '%', freq: 'H', when: nb.period, noscore: true, value: v, prev: null, yr: null, date: nb.date, series: [], src: 'Numbeo, crowd-sourced', extra: `City centre ${x.centre}%, outside ${x.outside}%` + (bond != null ? ' · ' + vsBond(v, bond, bondName) : '') }; };
  const rentM = (cc) => metric(`${cc.toLowerCase()}_rent`, rentY(cc), { label: 'Rents, year on year', short: 'Rents', unit: '%', kind: 'growth', freq: 'Q', good: 'up', noscore: true, tol: 0.5, src: 'OECD' });
  const offUs = [
    metric('off_dq', tr?.office, { label: 'Office loan delinquency (CMBS)', short: 'Office delinquency', unit: '%', freq: 'M', good: 'down', lead: true, tol: 0.1, src: 'Trepp' }),
    metric('cmbs_mat', tr?.matured, { label: 'All CMBS loans in trouble, incl. matured and unpaid', short: 'Matured loans', unit: '%', freq: 'M', good: 'down', tol: 0.1, src: 'Trepp' }),
    liveYield('off_dy', 'Office landlords’ dividend yield', stocks('off_us'), t10, '10-year Treasury'),
    ks ? { id: 'off_occ', label: 'Office attendance, 10 big cities', short: 'Attendance', unit: '%', freq: 'W', good: 'up', tol: 0.3, src: 'Kastle (vs pre-2020)', value: ks.value, prev: ks.prev, yr: null, date: ks.date, series: [], extra: ks.peak ? `Busiest day ${ks.peak}%` : '' } : null,
  ];
  const offAvg = (st) => { const xs = st.filter((x) => x.offHigh != null); return xs.length ? { offHigh: xs.reduce((a, x) => a + x.offHigh, 0) / xs.length, m3: xs.reduce((a, x) => a + (x.m3 ?? 0), 0) / xs.length, y1: xs.reduce((a, x) => a + (x.y1 ?? 0), 0) / xs.length } : null; };
  // ---------- momentum ----------
  const zm = ok(ZMO) || {}, hm = ok(HM), cs = ok(CS);
  const MOM = { grp: 'mom' };
  const usMom = [
    metric('us_pend', zm.pend ? yoy(zm.pend, 12) : null, { ...MOM, label: 'New pending sales (contracts signed), year on year', short: 'Pending sales', unit: '%', kind: 'growth', freq: 'M', good: 'up', tol: 2, lead: true, src: 'Zillow' }),
    metric('us_sales', zm.sales ? yoy(zm.sales, 12) : null, { ...MOM, label: 'Completed sales, year on year', short: 'Sales', unit: '%', kind: 'growth', freq: 'M', good: 'up', tol: 2, src: 'Zillow' }),
    zm.cut ? metric('us_cut', zm.cut.map((p) => [p[0], +(p[1] * 100).toFixed(1)]), { ...MOM, label: 'Listings with a price cut', short: 'Price cuts', unit: '%', freq: 'M', good: 'down', tol: 1, src: 'Zillow' }) : null,
    metric('us_dtp', zm.dtp, { ...MOM, label: 'Days from listing to sale agreed', short: 'Days to sell', unit: 'days', freq: 'M', good: 'down', tol: 2, src: 'Zillow' }),
    metric('us_inv', zm.invt ? yoy(zm.invt, 12) : null, { ...MOM, label: 'Homes for sale, year on year', short: 'Supply', unit: '%', kind: 'change', freq: 'M', good: 'down', vs0: true, tol: 3, src: 'Zillow', extra: 'More homes for sale means more choice for buyers and less pressure on prices' }),
  ];
  const ukMom = [
    hm ? { ...metric('uk_tx', yoy(hm.uk, 12), { ...MOM, label: 'Home sales completed, year on year (seasonally adjusted)', short: 'Sales', unit: '%', kind: 'growth', freq: 'M', good: 'up', tol: 2, src: 'HMRC' }), extra: `${Math.round(hm.uk.at(-1)[1] / 1000)}k sales in the month${hm.provisional === hm.uk.at(-1)[0] ? ' (provisional)' : ''}` } : null,
    hm ? { ...metric('ni_tx', yoy(sum3(hm.ni), 12), { ...MOM, label: 'Northern Ireland: home sales, last 3 months vs a year earlier', short: 'NI sales', unit: '%', kind: 'growth', freq: 'M', good: 'up', tol: 3, src: 'HMRC' }), extra: `${(hm.ni.slice(-3).reduce((a, p) => a + p[1], 0) / 1000).toFixed(1)}k sales in 3 months` } : null,
  ];
  const ieMom = [
    cs ? { ...metric('ie_tx', yoy(sum3(cs), 12), { ...MOM, label: 'Home sales completed, last 3 months vs a year earlier', short: 'Sales', unit: '%', kind: 'growth', freq: 'M', good: 'up', tol: 3, src: 'CSO' }), extra: `${(cs.slice(-3).reduce((a, p) => a + p[1], 0) / 1000).toFixed(1)}k sales in 3 months` } : null,
  ];
  // ---------- housing ----------
  const usH = [
    metric('us_dq', F.DRSFRMACBS, { label: 'Mortgage delinquency (banks)', short: 'Delinquency', unit: '%', freq: 'Q', good: 'down', lead: true, tol: 0.05, src: 'Federal Reserve' }),
    metric('us_rate', F.MORTGAGE30US, { label: '30-year fixed mortgage rate', short: 'Mortgage rates', unit: '%', freq: 'W', good: 'down', tol: 0.2, src: 'Freddie Mac' }),
    ZY && !ZY.error ? { ...metric('us_yield', ZY, { label: 'Gross rental yield (typical rent × 12 ÷ typical home value)', short: 'Rental yield', unit: '%', freq: 'M', good: 'up', noscore: true, tol: 0.1, src: 'Zillow' }), extra: vsBond(ZY.at(-1)[1], t10, '10-year Treasury') } : null,
    ZY && !ZY.error && ZY.rent ? { ...metric('us_rent', yoy(ZY.rent, 12), { label: 'Rents, year on year', short: 'Rents', unit: '%', kind: 'growth', freq: 'M', good: 'up', noscore: true, tol: 0.5, src: 'Zillow observed rent index' }), extra: `Typical rent $${Math.round(ZY.rent.at(-1)[1]).toLocaleString('en-US')}/month` } : null,
    metric('us_hpi', F.HPI ? yoy(F.HPI, 12) : null, { label: 'Home prices, year on year (FHFA)', short: 'Prices', unit: '%', kind: 'growth', freq: 'M', good: 'up', tol: 0.5, src: 'FHFA house price index' }),
    ...usMom,
  ];
  const ukH = [
    metric('uk_2y', B.IUMBV34, { label: '2-year fixed mortgage rate (75% LTV)', short: 'Mortgage rates', unit: '%', freq: 'M', good: 'down', tol: 0.2, src: 'Bank of England' }),
    metric('uk_appr', B.LPMVTVX ? B.LPMVTVX.map((p) => [p[0], +(p[1] / 1000).toFixed(1)]) : null, { label: 'Mortgage approvals for house purchase', ...MOM, short: 'Approvals', unit: 'k', freq: 'M', good: 'up', tol: 3, src: 'Bank of England' }),
    (() => { const y = ukYield('UK', LRU); const m = metric('uk_yield', y, { label: 'Gross rental yield (average rent × 12 ÷ average price)', short: 'Rental yield', unit: '%', freq: 'M', good: 'up', noscore: true, tol: 0.1, src: 'ONS rents, Land Registry prices' }); return m && { ...m, extra: vsBond(m.value, g10, '10-year gilt') }; })(),
    (() => { const m = metric('uk_rent', on ? yoy(on.UK.idx, 12) : null, { label: 'Rents, year on year', short: 'Rents', unit: '%', kind: 'growth', freq: 'M', good: 'up', noscore: true, tol: 0.5, src: 'ONS' }); return m && { ...m, extra: `Average rent £${lastRent('UK')?.toLocaleString('en-GB')}/month` }; })(),
    (() => { const y = ukYield('NI', LRN); const m = metric('ni_yield', y, { label: 'Northern Ireland: gross rental yield', short: 'NI rental yield', unit: '%', freq: 'M', good: 'up', noscore: true, tol: 0.1, src: 'ONS rents, Land Registry prices' }); return m && { ...m, extra: vsBond(m.value, g10, '10-year gilt') }; })(),
    (() => { const m = metric('ni_rent', on ? yoy(on.NI.idx, 12) : null, { label: 'Northern Ireland: rents, year on year', short: 'NI rents', unit: '%', kind: 'growth', freq: 'M', good: 'up', noscore: true, tol: 0.5, src: 'ONS' }); return m && { ...m, extra: `Average rent £${lastRent('NI')?.toLocaleString('en-GB')}/month` }; })(),
    // HM Land Registry's monthly UK HPI (about two months behind); BIS's quarterly copy if it can't be reached
    (() => { const lr = ok(LRU) ? yoyByDate(LRU) : []; return lr.length ? metric('uk_hpi', lr, { label: 'House prices, year on year', short: 'Prices', unit: '%', kind: 'growth', freq: 'M', good: 'up', tol: 0.5, src: 'HM Land Registry (UK HPI)' })
      : metric('uk_hpi', bisY('GB'), { label: 'House prices, year on year', short: 'Prices', unit: '%', kind: 'growth', freq: 'Q', good: 'up', tol: 0.5, src: 'BIS' }); })(),
    ...ukMom,
  ];
  const ieH = [
    metric('ie_rate', E.IE, { label: 'Mortgage rate on new loans', short: 'Mortgage rates', unit: '%', freq: 'M', good: 'down', tol: 0.15, src: 'ECB' }),
    nbMetric('ie_yield', 'Ireland', null, ''), rentM('IE'),
    ok(CP) ? metric('ie_hpi', CP, { label: 'House prices, year on year', short: 'Prices', unit: '%', kind: 'growth', freq: 'M', good: 'up', tol: 0.5, src: 'CSO (Residential Property Price Index)' })
      : metric('ie_hpi', bisY('IE'), { label: 'House prices, year on year', short: 'Prices', unit: '%', kind: 'growth', freq: 'Q', good: 'up', tol: 0.5, src: 'BIS' }),
    ...ieMom,
  ];
  const medRows = [...MED, ...MED_EXTRA].map(([cc, flag, name]) => {
    const r = E[cc], p = bisY(cc);
    return { cc, flag, name, yld: nbY(name), yldDate: nbY(name) != null ? nb.date : null, rent: rentY(cc)?.at(-1)?.[1] ?? null, rentDate: rentY(cc)?.at(-1)?.[0] ?? null, rate: r?.at(-1)?.[1] ?? null, rateDate: r?.at(-1)?.[0] ?? null, rateYr: r ? lastAt(r, 12) : null, px: p?.at(-1)?.[1] ?? null, pxDate: p?.at(-1)?.[0] ?? null, pxPrev: p && p.length > 1 ? p.at(-2)[1] : null };
  });
  const medM = [
    metric('ea_rate', E.U2, { label: 'Euro-area mortgage rate', short: 'Mortgage rates', unit: '%', freq: 'M', good: 'down', tol: 0.15, src: 'ECB' }),
    ...['ES', 'PT', 'IT', 'GR'].map((cc) => metric(`${cc.toLowerCase()}_hpi`, bisY(cc), { label: `${MED.find((m) => m[0] === cc)[2]} house prices, year on year`, short: `${MED.find((m) => m[0] === cc)[2]} prices`, unit: '%', kind: 'growth', freq: 'Q', good: 'up', tol: 0.5, hidden: true, src: 'BIS' })),
  ];
  // ---------- CRE ----------
  const usC = [
    metric('us_cre_dq', F.DRCRELEXFACBS, { label: 'Commercial property loan delinquency (banks, all types)', short: 'CRE delinquency', unit: '%', freq: 'Q', good: 'down', lead: true, tol: 0.05, src: 'Federal Reserve' }),
    metric('us_cre_px', F.COMRE ? yoy(F.COMRE, 4) : null, { label: 'Commercial property prices, year on year', short: 'CRE prices', unit: '%', kind: 'growth', freq: 'Q', good: 'up', tol: 0.5, src: 'BIS (CoStar index)' }),
  ];

  const R = (id, name, flag, metrics, st, extra = {}) => {
    const sig = regionSignal(metrics, st, WORDS);
    const mm = metrics.filter((m) => m && m.grp === 'mom' && !m.noscore);
    let momentum = null;
    if (mm.length) { const a = mm.reduce((t, m) => t + (m.trend || 0), 0) / mm.length; momentum = a >= 0.34 ? 'up' : a <= -0.34 ? 'down' : 'flat'; }
    return { id, name, flag, ...sig, momentum, metrics: metrics.filter(Boolean), stocks: st, ...extra };
  };
  const ai = stocks('ai');
  const aiAvg = (k) => { const xs = ai.filter((x) => x[k] != null); return xs.length ? xs.reduce((a, x) => a + x[k], 0) / xs.length : null; };
  const aiOff = aiAvg('offHigh'), ai3 = aiAvg('m3'), aiY = aiAvg('y1');
  const aiSignal = aiOff == null ? 'none' : aiOff < -25 ? 'red' : aiOff < -12 ? 'amber' : 'green';
  const deep = ai.filter((x) => x.offHigh != null && x.offHigh < -30).map((x) => x.name);
  const aiWhy = aiOff == null ? '' : `AI shares on average ${Math.abs(aiOff).toFixed(0)}% below their 12-month highs` + (deep.length ? `; ${deep.slice(0, 3).join(', ')} down 30%+` : '');

  const body = {
    fetched: new Date().toISOString(),
    sections: [
      { id: 'housing', title: 'Housing', icon: '🏠', regions: [
        R('us', 'United States', '🇺🇸', usH, stocks('us_h')),
        R('uk', 'UK and NI', '🇬🇧', ukH, stocks('uk_h'), { note: 'Arrears for the UK and Northern Ireland are published quarterly by the FCA and aren’t in a live feed yet.' }),
        R('ie', 'Ireland', '🇮🇪', ieH, stocks('ie_h')),
        R('med', 'Mediterranean', '🌊', medM, [], { table: medRows, note: 'Yield is gross rent ÷ price from Numbeo’s crowd-sourced survey (refreshed twice a year), averaged across city centre and outside. Rents y/y is official OECD data, quarterly, for Spain, Portugal, Italy and Greece. Albania and Montenegro have no official mortgage or price feeds.' }),
      ] },
      { id: 'cre', title: 'Commercial property', icon: '🏢', regions: [
        R('off_us', 'US offices', '🏙️', offUs, stocks('off_us'), { group: 'Offices', dd: true, avg: offAvg(stocks('off_us')), note: 'Office share prices are the market’s live view of office values: the bar shows how far each landlord is below its 12-month high. Trepp’s delinquency is the share of office loans in commercial mortgage-backed securities that are 30+ days late, published early each month.' }),
        R('off_eu', 'UK and Europe offices', '🇬🇧', [liveYield('offeu_dy', 'London office landlords’ dividend yield', stocks('off_eu').filter((x) => /\.L$/.test(x.sym)), g10, '10-year gilt')], stocks('off_eu'), { group: 'Offices', dd: true, avg: offAvg(stocks('off_eu')), note: 'London (Derwent, Great Portland), Paris (Gecina) and Madrid/Barcelona (Colonial) office landlords. Official office values in the UK and Europe are quarterly and paywalled.' }),
        R('us', 'US, all commercial property', '🇺🇸', [...usC, liveYield('reit_dy', 'US property REITs’ dividend yield (VNQ)', stocks('us_c'), t10, '10-year Treasury')], stocks('us_c'), { group: 'Other commercial property', note: 'Bank loans and prices across all property types: offices, shops, warehouses, flats and hotels.' }),
        R('uk', 'UK landlords', '🇬🇧', [liveYield('ukc_dy', 'UK landlords’ dividend yield', stocks('uk_c'), g10, '10-year gilt')], stocks('uk_c'), { group: 'Other commercial property', note: 'Judged on listed landlords’ share prices; official UK figures are quarterly.' }),
        R('med', 'Spain', '🇪🇸', [], stocks('med_c'), { group: 'Other commercial property', note: 'Judged on Merlin, Spain’s biggest listed landlord.' }),
      ] },
      { id: 'ai', title: 'AI bubble watch', icon: '🤖', regions: [
        { id: 'ai', name: 'AI shares', flag: '🤖', signal: aiSignal, why: aiWhy, metrics: [], stocks: ai, avg: { offHigh: aiOff, m3: ai3, y1: aiY } },
      ] },
    ],
    errors,
  };
  // trend lines for snapshot-only figures come from the stored history (skipped when building it)
  if (!new URL(req.url).searchParams.has('nohist')) mergeHistory(body, await loadHistory());
  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600', 'netlify-cdn-cache-control': 'public, s-maxage=1800, stale-while-revalidate=21600', 'access-control-allow-origin': '*' },
  });
};
export { csv, qDate, yoy };
