import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const MAX_BODY_BYTES = 32 * 1024;
const PUBLIC_FILES = new Set([
  '/index.html',
  '/app.js',
  '/styles.css',
  '/sw.js',
  '/manifest.webmanifest',
  '/js/store.js',
  '/js/parser.js',
  '/js/format.js',
  '/js/views.js',
  '/js/export.js',
  '/tests/test.html',
]);
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function loadDotEnv() {
  let contents;
  try {
    contents = readFileSync(new URL('.env', import.meta.url), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1].startsWith('#') || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
      throw new HttpError(413, 'Request body is too large.');
    }
  }

  try {
    const value = JSON.parse(body);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Expected a JSON object.');
    }
    return value;
  } catch {
    throw new HttpError(400, 'Send a valid JSON object.');
  }
}

function requiredValue(value, name) {
  if (!value || !String(value).trim()) {
    throw new HttpError(400, `${name} is required.`);
  }
  return String(value).trim();
}

function amountValue(value) {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 150000) {
    throw new HttpError(400, 'Amount must be a whole number between 1 and 150,000 KES.');
  }
  return amount;
}

function normalizePhone(value) {
  const phone = requiredValue(value, 'Phone number').replace(/[\s()-]/g, '');
  const normalized = phone.startsWith('+') ? phone.slice(1) : phone.startsWith('0') ? `254${phone.slice(1)}` : phone;
  if (!/^254(?:7|1)\d{8}$/.test(normalized)) {
    throw new HttpError(400, 'Use a valid Kenyan phone number, such as 0712345678 or 254712345678.');
  }
  return normalized;
}

function dateFromDaraja(value) {
  const timestamp = String(value ?? '');
  if (!/^\d{14}$/.test(timestamp)) return new Date().toISOString().slice(0, 10);
  return `${timestamp.slice(0, 4)}-${timestamp.slice(4, 6)}-${timestamp.slice(6, 8)}`;
}

function metadataItems(callback) {
  return Object.fromEntries((callback?.CallbackMetadata?.Item ?? [])
    .filter(item => item && item.Name)
    .map(item => [item.Name, item.Value]));
}

function publicHttpsUrl(value, name) {
  let url;
  try {
    url = new URL(requiredValue(value, name));
  } catch {
    throw new HttpError(503, `${name} must be configured as a public HTTPS URL.`);
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new HttpError(503, `${name} must be configured as a public HTTPS URL.`);
  }
  return url.toString();
}

function maskedError(error) {
  if (error instanceof HttpError) return { status: error.status, message: error.message };
  return { status: 500, message: 'The server could not complete the request.' };
}

function createDarajaClient(config, fetchImpl) {
  let cachedToken = '';
  let tokenExpiry = 0;

  async function accessToken() {
    if (cachedToken && Date.now() < tokenExpiry) return cachedToken;
    const credentials = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString('base64');
    const response = await fetchImpl(`${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { authorization: `Basic ${credentials}` },
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.access_token) {
      throw new HttpError(502, result.error_description || 'Daraja authentication failed.');
    }
    cachedToken = result.access_token;
    tokenExpiry = Date.now() + Math.max(0, Number(result.expires_in || 3600) - 60) * 1000;
    return cachedToken;
  }

  return async function request(endpoint, payload) {
    const token = await accessToken();
    const response = await fetchImpl(`${config.baseUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new HttpError(502, result.errorMessage || result.error_description || 'Daraja rejected the request.');
    }
    return result;
  };
}

function formatTimestamp(date = new Date()) {
  const fields = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date).map(part => [part.type, part.value]));
  return `${fields.year}${fields.month}${fields.day}${fields.hour}${fields.minute}${fields.second}`;
}

function getStkTransaction(callback) {
  const metadata = metadataItems(callback);
  const code = metadata.MpesaReceiptNumber;
  const amount = Number(metadata.Amount);
  if (!code || !Number.isFinite(amount) || amount <= 0) return null;
  return {
    id: code,
    code,
    amount,
    type: 'received',
    party: metadata.PhoneNumber ? String(metadata.PhoneNumber) : '',
    category: 'Uncategorised',
    date: dateFromDaraja(metadata.TransactionDate),
    source: 'stk-push',
    createdAt: new Date().toISOString(),
  };
}

function getC2bTransaction(body) {
  const code = requiredValue(body.TransID, 'Transaction ID');
  const amount = Number(body.TransAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new HttpError(400, 'Daraja callback contained an invalid amount.');
  }
  const party = [body.FirstName, body.MiddleName, body.LastName].filter(Boolean).join(' ')
    || String(body.MSISDN ?? '');
  return {
    id: code,
    code,
    amount,
    type: 'received',
    party,
    category: 'Uncategorised',
    date: dateFromDaraja(body.TransTime),
    source: 'c2b',
    createdAt: new Date().toISOString(),
  };
}

export async function createAppServer({
  env = process.env,
  fetchImpl = fetch,
  dataFile = resolve(ROOT, 'data/mpesa-transactions.json'),
} = {}) {
  const mode = env.MPESA_ENV || 'sandbox';
  if (mode !== 'sandbox') {
    throw new Error('This starter backend is sandbox-only; production payments are disabled.');
  }
  const config = {
    mode,
    baseUrl: 'https://sandbox.safaricom.co.ke',
    consumerKey: env.MPESA_CONSUMER_KEY || '',
    consumerSecret: env.MPESA_CONSUMER_SECRET || '',
    shortCode: env.MPESA_SHORTCODE || '',
    passkey: env.MPESA_PASSKEY || '',
    apiToken: env.MPESA_API_TOKEN || '',
    stkCallbackUrl: env.MPESA_STK_CALLBACK_URL || '',
    c2bConfirmationUrl: env.MPESA_C2B_CONFIRMATION_URL || '',
    c2bValidationUrl: env.MPESA_C2B_VALIDATION_URL || '',
  };
  const dataPath = resolve(dataFile);
  await mkdir(dirname(dataPath), { recursive: true, mode: 0o700 });
  let transactions;
  try {
    transactions = JSON.parse(await readFile(dataPath, 'utf8'));
    if (!Array.isArray(transactions)) throw new Error('Transaction data must be an array.');
  } catch (error) {
    if (error.code === 'ENOENT') transactions = [];
    else throw new Error(`Cannot read transaction data: ${error.message}`);
  }
  const stkStatuses = new Map();
  let writeQueue = Promise.resolve();
  const daraja = createDarajaClient(config, fetchImpl);

  function saveTransaction(transaction) {
    writeQueue = writeQueue.then(async () => {
      if (transactions.some(existing => existing.code === transaction.code)) return;
      transactions.push(transaction);
      const temporaryPath = `${dataPath}.tmp`;
      await writeFile(temporaryPath, JSON.stringify(transactions, null, 2), { mode: 0o600 });
      await rename(temporaryPath, dataPath);
    });
    return writeQueue;
  }

  function authorize(request) {
    if (!config.apiToken) throw new HttpError(503, 'Set MPESA_API_TOKEN before using protected API endpoints.');
    const provided = (request.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const expectedBuffer = Buffer.from(config.apiToken);
    const providedBuffer = Buffer.from(provided);
    const matches = providedBuffer.length === expectedBuffer.length
      && timingSafeEqual(providedBuffer, expectedBuffer);
    if (!matches) throw new HttpError(401, 'A valid bearer token is required.');
  }

  function requireDarajaCredentials({ passkey = false } = {}) {
    if (!config.consumerKey || !config.consumerSecret || !config.shortCode || (passkey && !config.passkey)) {
      throw new HttpError(503, 'Configure the Daraja consumer key, consumer secret, shortcode, and required passkey.');
    }
  }

  async function serveAsset(pathname, response) {
    const file = pathname === '/' ? '/index.html' : pathname;
    if (!PUBLIC_FILES.has(file)) {
      sendJson(response, 404, { error: 'Not found.' });
      return;
    }
    const absolutePath = resolve(ROOT, `.${file}`);
    if (!absolutePath.startsWith(`${ROOT}${sep}`)) {
      sendJson(response, 404, { error: 'Not found.' });
      return;
    }
    try {
      const content = await readFile(absolutePath);
      response.writeHead(200, {
        'content-type': MIME_TYPES[extname(file)] || 'application/octet-stream',
        'cache-control': ['.html', '.js', '.css'].includes(extname(file)) ? 'no-cache' : 'public, max-age=3600',
      });
      response.end(content);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      sendJson(response, 404, { error: 'Not found.' });
    }
  }

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      if (request.method === 'GET' && url.pathname === '/api/health') {
        sendJson(response, 200, {
          ok: true,
          environment: config.mode,
          darajaConfigured: Boolean(config.consumerKey && config.consumerSecret && config.shortCode),
          stkCallbackConfigured: Boolean(config.stkCallbackUrl),
          c2bCallbacksConfigured: Boolean(config.c2bConfirmationUrl && config.c2bValidationUrl),
        });
        return;
      }
      if (request.method === 'GET' && url.pathname === '/favicon.ico') {
        response.writeHead(204);
        response.end();
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/mpesa/transactions') {
        authorize(request);
        sendJson(response, 200, { transactions });
        return;
      }
      if (request.method === 'GET' && url.pathname.startsWith('/api/mpesa/stk/')) {
        authorize(request);
        const checkoutId = decodeURIComponent(url.pathname.slice('/api/mpesa/stk/'.length));
        const status = stkStatuses.get(checkoutId);
        sendJson(response, status ? 200 : 404, status || { error: 'STK Push status not found.' });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/mpesa/stkpush') {
        authorize(request);
        requireDarajaCredentials({ passkey: true });
        const input = await readJson(request);
        const amount = amountValue(input.amount);
        const phone = normalizePhone(input.phone);
        const accountReference = requiredValue(input.accountReference || 'Loggy3', 'Account reference');
        const description = requiredValue(input.description || 'M-PESA pay', 'Description');
        if (accountReference.length > 12 || description.length > 13) {
          throw new HttpError(400, 'Account reference must be at most 12 characters and description at most 13.');
        }
        const timestamp = formatTimestamp();
        const password = Buffer.from(`${config.shortCode}${config.passkey}${timestamp}`).toString('base64');
        const result = await daraja('/mpesa/stkpush/v1/processrequest', {
          BusinessShortCode: config.shortCode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerPayBillOnline',
          Amount: amount,
          PartyA: phone,
          PartyB: config.shortCode,
          PhoneNumber: phone,
          CallBackURL: publicHttpsUrl(config.stkCallbackUrl, 'MPESA_STK_CALLBACK_URL'),
          AccountReference: accountReference,
          TransactionDesc: description,
        });
        if (result.CheckoutRequestID) {
          stkStatuses.set(result.CheckoutRequestID, {
            checkoutRequestId: result.CheckoutRequestID,
            merchantRequestId: result.MerchantRequestID,
            resultCode: null,
            resultDescription: result.ResponseDescription || 'STK Push sent.',
          });
        }
        sendJson(response, 200, result);
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/mpesa/c2b/register') {
        authorize(request);
        requireDarajaCredentials();
        const result = await daraja('/mpesa/c2b/v1/registerurl', {
          ShortCode: config.shortCode,
          ResponseType: 'Completed',
          ConfirmationURL: publicHttpsUrl(config.c2bConfirmationUrl, 'MPESA_C2B_CONFIRMATION_URL'),
          ValidationURL: publicHttpsUrl(config.c2bValidationUrl, 'MPESA_C2B_VALIDATION_URL'),
        });
        sendJson(response, 200, result);
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/mpesa/c2b/simulate') {
        authorize(request);
        if (config.mode !== 'sandbox') throw new HttpError(403, 'C2B simulation is available only in sandbox mode.');
        requireDarajaCredentials();
        const input = await readJson(request);
        const result = await daraja('/mpesa/c2b/v1/simulate', {
          ShortCode: config.shortCode,
          CommandID: 'CustomerPayBillOnline',
          Amount: amountValue(input.amount),
          Msisdn: normalizePhone(input.phone),
          BillRefNumber: requiredValue(input.accountReference || 'LOGGY3', 'Account reference').slice(0, 20),
        });
        sendJson(response, 200, result);
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/mpesa/stk/callback') {
        const input = await readJson(request);
        const callback = input?.Body?.stkCallback;
        if (callback?.CheckoutRequestID) {
          const status = {
            checkoutRequestId: callback.CheckoutRequestID,
            merchantRequestId: callback.MerchantRequestID,
            resultCode: callback.ResultCode,
            resultDescription: callback.ResultDesc || '',
          };
          stkStatuses.set(callback.CheckoutRequestID, status);
          if (Number(callback.ResultCode) === 0) {
            const transaction = getStkTransaction(callback);
            if (transaction) await saveTransaction(transaction);
          }
        }
        sendJson(response, 200, { ResultCode: 0, ResultDesc: 'Accepted' });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/mpesa/c2b/validation') {
        sendJson(response, 200, { ResultCode: 0, ResultDesc: 'Accepted' });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/mpesa/c2b/confirmation') {
        const input = await readJson(request);
        await saveTransaction(getC2bTransaction(input));
        sendJson(response, 200, { ResultCode: 0, ResultDesc: 'Accepted' });
        return;
      }
      if (request.method === 'GET' && !url.pathname.startsWith('/api/')) {
        const pathname = url.pathname === '/daraja' ? '/index.html' : decodeURIComponent(url.pathname);
        await serveAsset(pathname, response);
        return;
      }
      sendJson(response, 404, { error: 'Not found.' });
    } catch (error) {
      const result = maskedError(error);
      if (result.status >= 500) console.error(error.message);
      if (!response.headersSent) sendJson(response, result.status, { error: result.message });
      else response.destroy();
    }
  });

  return server;
}

loadDotEnv();

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await createAppServer();
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  server.listen(port, host, () => {
    console.log(`Loggy3 server listening on http://${host}:${port}`);
  });
}
