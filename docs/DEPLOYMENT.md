# Deployment Guide

## GitHub Pages

1. Open repository **Settings**.
2. Select **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Merge the app changes into the branch you publish from (currently `gh-pages`), then select that branch and `/ (root)`.
5. Save.

GitHub Pages serves the app over HTTPS, which is required for installation and offline support.

## Install on a phone

- **Android:** Open the deployed HTTPS address in Chrome, then choose **Install app** or **Add to Home screen** from the browser menu.
- **iPhone/iPad:** Open the deployed HTTPS address in Safari, tap **Share**, then **Add to Home Screen**.

The app is installed from the browser as a Progressive Web App (PWA); it is not an App Store or Play Store package.

## Daraja sandbox STK Push

The payment feature is sandbox-only. It supports a single configured PayBill or Buy Goods Till transaction type; it does not send real money and does not implement consumer Send Money, Pochi la Biashara, or B2C payouts.

1. In Daraja, create a sandbox app and enable the **Lipa na M-PESA Online / STK Push** API. Use the shortcode and passkey supplied for the sandbox; do not use live production credentials.
2. Deploy the Python backend to a host that supports Flask/Gunicorn and provides a public HTTPS URL. Add the variables from `.env.example` in the host’s secret/environment settings. Set `DARAJA_CALLBACK_BASE_URL` to the backend’s public HTTPS URL, `ALLOWED_ORIGINS` to `https://massive25.github.io`, and `DARAJA_TEST_MSISDN` to the Daraja sandbox test phone. Set `DARAJA_TRANSACTION_TYPE` to `CustomerPayBillOnline` or `CustomerBuyGoodsOnline` to match the configured sandbox shortcode.
3. Configure the backend host’s rate limits and persistent storage for its SQLite database. The example database is suitable for sandbox testing, not a multi-instance production payment service.
4. Set `API_BASE_URL` in `js/config.js` to the backend’s public HTTPS URL and deploy the updated static app to GitHub Pages.
5. Test using only the sandbox test phone and sandbox credentials. The backend rejects other phone numbers and caps each request at KES 10,000.

Run the backend locally with `pip install -r requirements.txt` and `python -m backend.app`. Daraja callbacks need a public HTTPS URL, so local tests require an HTTPS tunnel or a deployed backend. Run tests with `python -m unittest discover -s backend/tests`.

Never put consumer keys, consumer secrets, passkeys, or production credentials in browser JavaScript, GitHub Pages, or a committed `.env` file. This sandbox implementation is not production-ready: production use needs Safaricom approval, merchant credentials, authenticated customer access, persistent managed storage, stronger abuse controls, and payment reconciliation.

## Local server

```bash
python3 -m http.server 8000
```

## Troubleshooting

- A 404 means Pages is not enabled or the deployment is still running.
- Module or stylesheet issues usually indicate a file path or server problem.
- Service workers cache old files; use a hard refresh after deployment.
