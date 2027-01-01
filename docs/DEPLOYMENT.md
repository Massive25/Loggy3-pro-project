# Deployment Guide

## GitHub Pages

1. Open repository **Settings**.
2. Select **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select `main` and `/ (root)`.
5. Save.

## Local server

```bash
cp .env.example .env
# Edit .env with your Daraja sandbox credentials.
npm start
```

The server listens on `http://localhost:3000` by default. It uses Node.js 18 or later and has no external package dependencies. This starter backend is sandbox-only; it will refuse production mode.

### Daraja sandbox setup

1. Copy the Consumer Key, Consumer Secret, shortcode, and STK Passkey from the Daraja sandbox into `.env`.
2. Generate a private API token (for example, `openssl rand -hex 32`) and set `MPESA_API_TOKEN`. Never put the Daraja credentials or this token in browser JavaScript.
3. Expose the server through a public HTTPS tunnel or deploy it over HTTPS. Set the resulting callback URLs in `.env`:

   ```text
   MPESA_STK_CALLBACK_URL=https://your-public-host/api/mpesa/stk/callback
   MPESA_C2B_CONFIRMATION_URL=https://your-public-host/api/mpesa/c2b/confirmation
   MPESA_C2B_VALIDATION_URL=https://your-public-host/api/mpesa/c2b/validation
   ```

4. Restart the server and register C2B URLs:

   ```bash
   curl -X POST http://localhost:3000/api/mpesa/c2b/register \
     -H "Authorization: Bearer replace-with-your-private-token"
   ```

5. Start a sandbox STK Push:

   ```bash
   curl -X POST http://localhost:3000/api/mpesa/stkpush \
     -H "Authorization: Bearer replace-with-your-private-token" \
     -H "Content-Type: application/json" \
     -d '{"phone":"0712345678","amount":1,"accountReference":"Loggy3","description":"Test payment"}'
   ```

   The phone must be a sandbox test number. Daraja calls the callback URLs after processing the request. C2B simulation can be invoked at `/api/mpesa/c2b/simulate` with the same bearer token and JSON fields `phone`, `amount`, and optional `accountReference`.

Replace the example bearer token with the value of `MPESA_API_TOKEN` from `.env`. `/api/mpesa/transactions` returns the callbacks saved in the server's `data/` directory and also requires the bearer token. The browser's **Daraja Sandbox** page accepts this token for the current page session only; it is not written to local storage. Daraja callback routes are unauthenticated so Daraja can call them; treat this as sandbox-only and add callback verification and user authentication before using it for real transactions. This does not import personal M-PESA history.

## Troubleshooting

- A 404 means Pages is not enabled or the deployment is still running.
- Module or stylesheet issues usually indicate a file path or server problem.
- Daraja cannot reach callbacks on `localhost`; use a public HTTPS tunnel or deployed HTTPS server.
- Check `GET /api/health` for configuration status without exposing secret values.
