# Loggy3 M-PESA Expense Tracker

A modular, installable, offline-capable browser application for entering, categorising, searching, reporting on, and exporting M-PESA transactions.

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
- `tests/test.html` — parser smoke tests
- `docs/` — deployment, privacy, and testing guides

## Run locally

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`. The application and parser work locally; an initial load over HTTP or HTTPS is required before the service worker can provide offline access.

## Privacy

SMS text pasted into the app is processed locally in the browser. It is not transmitted to a server or M-PESA API. Transaction data is stored in browser `localStorage` and can be removed by clearing the site's browser data.
