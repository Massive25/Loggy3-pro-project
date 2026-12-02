# Loggy3 M-PESA Expense Tracker

A private, installable, browser-based M-PESA SMS parser and expense tracker.

## Features

- Parse common M-PESA SMS confirmations
- Manually enter any transaction if the SMS format is not recognised
- Assign categories and search transactions
- Track outgoing spend, received money, and latest balance
- Delete individual entries or clear all data
- Export transactions to CSV
- Store data locally in browser storage
- Install and use as an offline Progressive Web App

## Run locally

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Privacy

SMS text is processed entirely in the browser. No SMS content is sent to a server or M-PESA API.
