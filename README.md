# Loggy3 M-PESA Expense Tracker

A modular, installable, offline-capable browser application for entering, categorising, searching, reporting on, and exporting M-PESA transactions.

## Technology

- HTML5 and CSS3
- Modern JavaScript ES modules
- Browser `localStorage`
- Service worker caching
- Web App Manifest
- Node.js backend for Daraja sandbox APIs

## Source structure

- `index.html` — app shell and page markup
- `styles.css` — responsive design system
- `app.js` — application controller
- `server.mjs` — Daraja sandbox API and callback server
- `.env.example` — backend configuration template
- `package.json` — Node.js scripts
- `js/store.js` — browser persistence
- `js/parser.js` — SMS parsing and manual entries
- `js/format.js` — formatting and date utilities
- `js/views.js` — dashboard, table, and report rendering
- `js/export.js` — CSV download
- `sw.js` — offline cache
- `manifest.webmanifest` — install metadata
- `tests/test.html` — parser smoke tests
- `tests/server.test.mjs` — backend tests
- `docs/` — deployment, privacy, and testing guides

## Run locally

```bash
cp .env.example .env
# Add your Daraja sandbox credentials and callback URLs to .env.
npm start
```

Open `http://localhost:3000`. Node.js 18 or later is required. Do not commit `.env` or share Daraja credentials. Daraja callbacks require publicly reachable HTTPS URLs; a localhost URL will not work.

## Privacy

SMS text pasted into the app is processed locally in the browser. Daraja payment callbacks are stored by the backend in the ignored `data/` directory. Protect and back up that directory appropriately. Daraja does not provide personal M-PESA transaction-history import.

## Daraja backend endpoints

- `POST /api/mpesa/stkpush` — start an STK Push request
- `POST /api/mpesa/c2b/register` — register the configured C2B callback URLs
- `POST /api/mpesa/c2b/simulate` — simulate a C2B payment in sandbox
- `POST /api/mpesa/stk/callback` — receive STK Push results
- `POST /api/mpesa/c2b/validation` and `/api/mpesa/c2b/confirmation` — receive C2B callbacks
- `GET /api/mpesa/transactions` — list callback transactions saved by the backend

Use the **Daraja Sandbox** page in the browser UI to connect with the backend API token, test STK Push, register/simulate C2B, and sync callback transactions. The token stays in page memory and is cleared on refresh. Callback URLs do not use that token because Daraja calls them directly. See [the deployment guide](docs/DEPLOYMENT.md) for setup examples.
