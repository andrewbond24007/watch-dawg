# WatchDawg

Live market watcher: prices, candles, news, economic calendar and market-health dashboard.

## Hosting

Deployed on Vercel from this repo (every push to `main` redeploys).

- `index.html` – the app (static)
- `netlify/functions/*.mjs` – data functions (web-standard `Request → Response` handlers)
- `api/*.mjs` – thin Vercel wrappers around those functions
- `vercel.json` – maps the app's existing `/.netlify/functions/<name>` calls to `/api/<name>`

The same code still deploys on Netlify unchanged (`netlify.toml`).

## DawgSniper tab

`js/dawgsniper.js` (+ pure helpers in `js/dsutil.js`) shows a read-only overview of the memecoin bot from its own API on the VPS (`GET /health`, `GET /overview` with `Authorization: Bearer …`). The address and token are typed in the tab's settings and saved only in the browser's localStorage (`wd.ds.base`, `wd.ds.token`); nothing about the bot lives in this repo. The bot must allow CORS from the app's origin (and the `Authorization` header). Without a connection the tab shows labelled demo data.
