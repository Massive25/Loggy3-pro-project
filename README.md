# Loggy3 M-PESA Expense Tracker

A private, browser-based M-PESA SMS parser and expense tracker.

## Features

- Paste M-PESA SMS messages and extract amount, code, date, party, type, and balance
- Assign categories such as transport, food, bills, shopping, and business
- Save transactions locally in browser storage
- Search and delete individual transactions
- Show transaction count, total outgoing spend, and latest balance
- Export all saved transactions as CSV
- Works on desktop and mobile without a backend

## Run locally

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Publish with GitHub Pages

1. Merge `fix/mpesa-parser` into `main`.
2. Open **Settings → Pages**.
3. Choose **Deploy from a branch**.
4. Select `main` and the `/ (root)` folder.

No M-PESA credentials or API keys are required. SMS text is processed locally in the browser and is not sent to a server.
