import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAppServer } from '../server.mjs';

async function withServer(options, run) {
  const directory = await mkdtemp(join(tmpdir(), 'loggy3-server-'));
  const server = await createAppServer({ ...options, dataFile: join(directory, 'transactions.json') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
}

test('health endpoint does not reveal credentials', async () => {
  await withServer({ env: { MPESA_CONSUMER_KEY: 'secret-key', MPESA_CONSUMER_SECRET: 'secret' } }, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/health`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.darajaConfigured, false);
    assert.equal(JSON.stringify(body).includes('secret'), false);
  });
});

test('short Daraja route serves the app shell', async () => {
  await withServer({ env: {} }, async baseUrl => {
    const response = await fetch(`${baseUrl}/daraja`);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, /Daraja Sandbox/);
    assert.match(html, /app\.js\?v=9/);
  });
});

test('production mode is rejected by the sandbox backend', async () => {
  await assert.rejects(
    createAppServer({ env: { MPESA_ENV: 'production' } }),
    /sandbox-only/,
  );
});

test('C2B confirmation saves an incoming transaction once', async () => {
  await withServer({ env: { MPESA_API_TOKEN: 'test-token' } }, async baseUrl => {
    const callback = {
      TransID: 'AB12CD34',
      TransAmount: '25',
      TransTime: '20270101123456',
      MSISDN: '254712345678',
      FirstName: 'Test',
    };
    for (let index = 0; index < 2; index += 1) {
      const response = await fetch(`${baseUrl}/api/mpesa/c2b/confirmation`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(callback),
      });
      assert.equal(response.status, 200);
    }
    const response = await fetch(`${baseUrl}/api/mpesa/transactions`, {
      headers: { authorization: 'Bearer test-token' },
    });
    const { transactions } = await response.json();
    assert.equal(transactions.length, 1);
    assert.equal(transactions[0].type, 'received');
    assert.equal(transactions[0].amount, 25);
    assert.equal(transactions[0].date, '2027-01-01');
  });
});

test('successful STK callback is saved as incoming merchant payment', async () => {
  await withServer({ env: { MPESA_API_TOKEN: 'test-token' } }, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/mpesa/stk/callback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        Body: {
          stkCallback: {
            CheckoutRequestID: 'checkout-test',
            ResultCode: 0,
            ResultDesc: 'Success',
            CallbackMetadata: {
              Item: [
                { Name: 'Amount', Value: 10 },
                { Name: 'MpesaReceiptNumber', Value: 'STK12345' },
                { Name: 'TransactionDate', Value: 20270101123456 },
                { Name: 'PhoneNumber', Value: 254712345678 },
              ],
            },
          },
        },
      }),
    });
    assert.equal(response.status, 200);
    const transactionsResponse = await fetch(`${baseUrl}/api/mpesa/transactions`, {
      headers: { authorization: 'Bearer test-token' },
    });
    const { transactions } = await transactionsResponse.json();
    assert.equal(transactions[0].type, 'received');
    assert.equal(transactions[0].amount, 10);
  });
});

test('C2B registration and simulation call the sandbox endpoints', async () => {
  const requests = [];
  const fetchImpl = async (url, options = {}) => {
    requests.push({ url, options });
    if (String(url).includes('/oauth/')) {
      return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: '3600' }));
    }
    return new Response(JSON.stringify({ ResponseCode: '0', ResponseDescription: 'Accepted' }));
  };
  const env = {
    MPESA_ENV: 'sandbox',
    MPESA_API_TOKEN: 'test-api-token',
    MPESA_CONSUMER_KEY: 'test-consumer-key',
    MPESA_CONSUMER_SECRET: 'test-consumer-secret',
    MPESA_SHORTCODE: '174379',
    MPESA_C2B_CONFIRMATION_URL: 'https://example.test/api/mpesa/c2b/confirmation',
    MPESA_C2B_VALIDATION_URL: 'https://example.test/api/mpesa/c2b/validation',
  };
  await withServer({ env, fetchImpl }, async baseUrl => {
    const headers = {
      authorization: 'Bearer test-api-token',
      'content-type': 'application/json',
    };
    const registration = await fetch(`${baseUrl}/api/mpesa/c2b/register`, { method: 'POST', headers });
    assert.equal(registration.status, 200);
    const simulation = await fetch(`${baseUrl}/api/mpesa/c2b/simulate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ phone: '0712345678', amount: 1, accountReference: 'Loggy3' }),
    });
    assert.equal(simulation.status, 200);
    const registerBody = JSON.parse(requests[1].options.body);
    assert.equal(registerBody.ConfirmationURL, env.MPESA_C2B_CONFIRMATION_URL);
    const simulateBody = JSON.parse(requests[2].options.body);
    assert.equal(simulateBody.Msisdn, '254712345678');
    assert.equal(simulateBody.ShortCode, env.MPESA_SHORTCODE);
  });
});

test('STK Push requires the configured bearer token', async () => {
  await withServer({ env: { MPESA_API_TOKEN: 'test-token' } }, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/mpesa/stkpush`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: '0712345678', amount: 1 }),
    });
    assert.equal(response.status, 401);
  });
});

test('server does not serve environment files', async () => {
  await withServer({ env: {} }, async baseUrl => {
    const response = await fetch(`${baseUrl}/.env`);
    assert.equal(response.status, 404);
  });
});

test('STK Push uses server-side credentials and returns Daraja response', async () => {
  const requests = [];
  const fetchImpl = async (url, options = {}) => {
    requests.push({ url, options });
    if (String(url).includes('/oauth/')) {
      return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: '3600' }));
    }
    return new Response(JSON.stringify({
      ResponseCode: '0',
      CheckoutRequestID: 'ws_CO_test',
      ResponseDescription: 'Success. Request accepted for processing',
    }));
  };
  const env = {
    MPESA_ENV: 'sandbox',
    MPESA_API_TOKEN: 'test-api-token',
    MPESA_CONSUMER_KEY: 'test-consumer-key',
    MPESA_CONSUMER_SECRET: 'test-consumer-secret',
    MPESA_SHORTCODE: '174379',
    MPESA_PASSKEY: 'test-passkey',
    MPESA_STK_CALLBACK_URL: 'https://example.test/api/mpesa/stk/callback',
  };
  await withServer({ env, fetchImpl }, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/mpesa/stkpush`, {
      method: 'POST',
      headers: {
        authorization: 'Bearer test-api-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ phone: '0712345678', amount: 1 }),
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.CheckoutRequestID, 'ws_CO_test');
    assert.equal(requests.length, 2);
    assert.equal(requests[1].options.headers.authorization, 'Bearer test-access-token');
    const payload = JSON.parse(requests[1].options.body);
    assert.equal(payload.PhoneNumber, '254712345678');
    assert.equal(payload.CallBackURL, env.MPESA_STK_CALLBACK_URL);
    assert.equal(payload.Password.includes(env.MPESA_PASSKEY), false);
  });
});
