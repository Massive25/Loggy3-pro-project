# Loggy3 M-PESA Expense Tracker

A modular, installable, offline-first browser application for entering, categorising, searching, reporting on, and exporting M-PESA transactions.

## Technology

- HTML5 and CSS3
- Modern JavaScript ES modules
- Browser `localStorage`
- Service worker caching
- Web App Manifest

## Source structure

- `index.html` — app shell and page markup
- `styles.css` — responsive design system
- `app.js` — application controller
- `js/store.js` — browser persistence
- `js/parser.js` — SMS parsing and manual entries
- `js/format.js` — formatting and date utilities
- `js/views.js` — dashboard, table, and report rendering
- `js/export.js` — CSV download
- `sw.js` — offline cache
- `manifest.webmanifest` — install metadata

## Daraja sandbox

The optional STK Push flow is sandbox-only and requires a separately deployed Python backend. Follow `docs/DEPLOYMENT.md`; do not put Daraja credentials in the browser app. This test integration does not make live payments.

## Run locally

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Privacy

SMS text is processed locally. Nothing is uploaded to a server.
