# WatchDawg: how the figures stay up to date

## Schedules

| What | How often | Where |
|---|---|---|
| Full refresh (Health, maps, nowcast, rates, CDS, source checks) | Every scheduled GitHub run (cron `7,37 * * * *`; GitHub usually starts one every 60–90 min) | `.github/workflows/refresh.yml` → `scripts/refresh.mjs` |
| Quick pass (rates, Polymarket/futures odds, news, today's DTCC CDS trades) | Every 10 min after each full refresh, run by the release watcher | `scripts/watch.mjs` → `scripts/pass.sh`, `FAST=1` |
| Release checks (targeted passes) | Every 2–5 min around each publication time until the new figure appears (see below) | `scripts/watch.mjs`, `lib/releases.mjs`, `ONLY=job,job` |
| Crypto, metals | Every 30 s in the app | CoinGecko, gold-api (browser) |
| Stocks, yields, FX | Every 60–120 s in the app; Twelve Data during US hours through `/api/td` (one shared call per 5-min slot) | `quotes`, `td` functions |
| News (full feed) | Built by each quick pass on GitHub and saved as `news.json`; the app reads it every 2 min. GitHub can start runs hours apart, so this can lag | `news` function → `news.json` |
| News (live layer) | Every 30 s in the app; read live on Cloudflare, shared for 20 s, at most 8 sources fetched per call | `news-live` function (see below) |
| Release actuals (CPI, jobs, PCE, GDP) | After a release: every 2 min for 30 min, then every 10 min for up to 6 h; only the late agency is asked | `actuals` function |
| Rates after a decision/release | Live refetch every 2 min for 4 h, shared 2-min cache slot; BLS only if US CPI is due | `rates` function |

### Release-aware schedule

`lib/releases.mjs` knows when each figure is published and which refresh job fetches it:

- **Exact dates**: Fed/BoE/ECB decisions (rates, every 2 min for 25 min), US CPI (rates with BLS forced, every 2 min), euro flash HICP (every 3 min for an hour), BoE mortgage approvals and the UK HPI from the housing calendar (health), the jobs report (recession radar), plus `next` times in the data itself (Freddie Mac on Thursdays, UK CPI). Big US releases and central-bank decisions also get the AI notes rewritten 12 min later.
- **Weekly slots**: jobless claims (Thu 8:30 ET) and the Fed balance sheet (Thu 4:30 pm ET) for the radar and liquidity tracker; EIA crude (Wed 10:30 ET).
- **Overdue figures**: anything the freshness check marks due or late that has a usual time of day (HMRC, CSO, ECB mortgage rates, Land Registry, ONS rents, BoE, FHFA, EIA, Fed H.4.1) is checked at that time every weekday until it turns up.

A window ends early once the figure's fingerprint (date and value) changes. The watcher normally stops 50 min after the run starts, but stays on (to 2 h 45 max; job timeout 3 h) while a window opens in the next 90 min, because GitHub may not start the next run in time. Manual runs can do the same with the `watch` input. `watch.json` records what's being watched and what was picked up (Health → sources shows it).

### Rate decisions (within seconds)

The daily rate series (NY Fed effective rate, BoE and ECB databases) only show a decision the next working day. `lib/decisions.mjs` reads the statement itself: the Fed press release `monetaryYYYYMMDDa.htm` (or the press feed), the BoE news feed title / Monetary Policy Summary, the ECB press feed's "Monetary policy decisions". The app calls `/rates?decision=fed|boe|ecb` every 5 s from a minute before each meeting (times from the rates data and the News timeline) until the decision is read, then updates the bank card and timeline and shows a banner. The full rates build also applies the statement for 3 days after a meeting, until the daily series catches up. If a bank changes its wording, adjust `parseFed` / `parseBoe` / `parseEcb` (tests in `tests/decisions.test.mjs`).

US data releases on the timeline are now asked for every 15 s for the first 10 minutes, and results show as soon as they're out.

### Firecrawl (optional, free plan)

With the `FIRECRAWL_KEY` secret set, full refreshes use Firecrawl (`lib/firecrawl.mjs`) for two things, capped at 600 credits a month (the free plan gives 1,000; this chat's Firecrawl connector draws on the same account):
- **Safety net for page-read sources** (Trepp, Kastle): if the plain read stops finding the figure, the page is read through Firecrawl instead, at most once a day per source (about 1–2 credits). Pages that refuse automated access (401/403/429) are left alone.
- **CDS news check**: each day, a web search for the two companies whose last news-reported CDS level is oldest (2 credits each, about 120 a month). These levels pin the DTCC reading (see CDS above).
Usage is in `firecrawl.json` on the data branch (month, credits used, last use per source, recent log). Without the key nothing changes.

### Freshness (overdue figures)

`lib/freshness.mjs` gives every figure an expected rhythm: an age limit (e.g. HMRC sales 95 days from the start of the month they cover, BoE 100, UK HPI 115, FHFA 125, daily market data 3 missing weekdays) or, where the data names its next release (CPI, Freddie Mac), "late if that time passed 3 h ago and nothing new arrived". `status.json` keeps `track` (when each figure last changed) and `fresh` (ok / due / late). The app tags late figures **Overdue** and lists them under Health → sources. If a publisher changes its timetable and a figure is flagged wrongly, adjust its limit in `H_RULES` / `R_RULES`.

CDS: names that trade only 2- or 4-year protection on a day (CoreWeave often does) get a 5-year level from those trades scaled by the company's own recent 5-year/other ratio (needs two days with both in the last 6 months); the app notes "from 2-year trades".

All `/api/*` answers are edge-cached on Vercel (check with the Probe workflow: `head:/.netlify/functions/<name>`).

## Earnings

`earnings.json` (data branch) is refreshed twice a day. Twelve Data's free plan only answers for Apple; add a free Finnhub key as the GitHub secret `FINNHUB_KEY` to cover Nvidia, Tesla, Alphabet and TSMC. Yahoo refuses GitHub's machines, so it isn't used.

## Optional free keys (each switches a feature on when present)

| Name | Where | What it does |
|---|---|---|
| `FINNHUB_KEY` | GitHub + Vercel | Earnings (GitHub); live US stock prices without Twelve Data's cap (Vercel) |
| `BLS_KEY` | GitHub + Vercel | BLS v2 API: 500 calls/day instead of ~25 |
| `FRED_KEY` | Vercel | First choice for Fed arrears and FHFA prices; backup for the Freddie mortgage rate |
| `BEA_KEY` | Vercel | GDP and PCE from BEA's API instead of its web pages |
| `GEMINI_KEY` | GitHub | AI layer: one Gemini call per full refresh (≤ every 50 min, only when inputs change) writes `ai.json` — News brief, Macro/Health takeaways, release explainers, unusual-move reasons. Notes hide after 3 hours |
| `EIA_KEY` | Vercel | Weekly US crude inventories in Big events, with the actual change |

## Rate limits to respect

- **BLS** keyless API: ~25 calls/day. The refresh only asks when US CPI is due or the copy is 8 h old (`?nobls=1` otherwise).
- **Twelve Data**: 800 credits/day, shared bucket cache.
- **Vercel Hobby**: 12 functions (all used), 100 deploys/day; the data branch never deploys.

## Source checks and alerts

`status.json` (data branch) records every source each run (and, separately, whether each figure is overdue; see Freshness above): Health, Rates, CDS, each news feed (`news:*`, flagged when it returns nothing) and the hand-kept date lists (`schedule:*`, flagged 40 days before they run out). The Health tab shows a source as failing only after 24 h, so brief outages don't alarm.

## Hand-kept lists to top up

When a `Calendar:` source is flagged in Health → sources, add the next dates:

- `netlify/functions/rates.mjs`: `FOMC`, `MPC`, `ECBM`, `US_CPI` (also feed the calendar automatically)
- `netlify/functions/calendar.mjs`: `SCHEDULE` (jobs, PCE/GDP, PPI, JOLTS), `HEALTH` (housing releases)

Official sources: bls.gov/schedule, bea.gov/news/schedule, federalreserve.gov FOMC calendar, BoE MPC dates, ECB meeting calendar.

### Live news and major headlines

`netlify/functions/news-live.mjs` runs on the Cloudflare Worker (`/api/news-live`). It reads the newest ~15 posts of the fast Telegram channels (the war and geopolitics monitors in `WORLD` in `news.mjs`, plus Market Feed, Watcher Guru, FinancialJuice and BWEnews) and BBC World headlines, so breaking news shows within a minute even when the GitHub run that builds `news.json` is late. To stay inside Cloudflare's free CPU allowance (about 10 ms a call) it only reads the end of each page and fetches at most 8 sources per call; the others come from the Worker copy's memory of its last read (under a minute old). The answer lists each source's age and any error under `sources`.

The world channels (`WORLD`) are also in the full feed (2 pages each), so the week-long archive and the 48-hour list keep them. They were picked for speed and English text: War Monitor, Clash Report, Rerum Novarum, Geopolitics Watch, OSINTdefender, Al Jazeera English, and Mannie Fabian (Times of Israel's military correspondent). State outlets (Press TV, the IDF channel) and the most one-sided channels were left out. `cleanPost` removes their ads and sign-offs (War Monitor's casino line, "@GeoPWatch", Al Jazeera's "Tap the link") and skips posts with no words of their own.

In the app (`js/news.js`), `loadLive` merges live posts with the saved feed. `findMajors` groups only the last 3 hours (over 48 hours, common names such as Trump chain unrelated stories together) and `buildThreads` marks a story **major** when it is developing fast: one event reported by 3 or more separate sources in the last 3 hours, or a running story with 6 or more reports from 4 or more sources in the last 90 minutes (daily digests and round-ups never count). Up to 4 majors show at the top of Top news with their newest reports. A story carried only by war monitors is labelled Unconfirmed. A new major while the app is open shows a banner and a dot on the News tab. War and attack stories get extra weight in `importance` (`IMP_GEO`), and there is a World category. Tests: `tests/newslive.test.mjs`, `tests/newsgroup.test.mjs` (using the real posts from the night of 1–2 Jan 2027).

## Known source quirks

- ECB moved euro-area inflation to the `HICP` dataset (key `M.U2.N.000000.4D0.ANR`) in Feb 2026; the old `ICP` stopped at Dec 2025.
- BLS has no October 2025 CPI (shutdown): the Oct 2026 yearly rate is estimated from Sep/Nov 2025 and shown with ≈.
- Telegram marked @WalterBloomberg fake (no posts); it was removed.
- DTCC public swap data: personal use only.
- Google News feeds (Reuters, Bloomberg, Kitco) retry with US settings, then fall back to the saved archive when throttled.
- News mood (v3): FinBERT (ProsusAI/finbert, run by `scripts/finbert.py` in the refresh, model cached by Actions) plus the word list, blended and rescaled weekly by `tuneMood` (50 = typical day). Unusual moves use `vol.json` (90-day daily volatility per asset). News mood earlier versions weighted sources and relevance; changing the method (bump `MOOD_VERSION`) rescores and re-backfills.
- Monthly sources now used instead of quarterly BIS where possible: UK (Land Registry UK HPI), Ireland (CSO RPPI).
