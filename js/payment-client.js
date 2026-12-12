import { API_BASE_URL } from './config.js';

function apiUrl(path) {
  const base = API_BASE_URL.trim().replace(/\/+$/, '');
  if (!base) {
    throw new Error('Sandbox payments are not connected yet. Configure the backend URL first.');
  }
  if (!/^https:\/\//i.test(base) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(base)) {
    throw new Error('The payment backend must use HTTPS.');
  }
  return `${base}${path}`;
}

async function requestJson(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error('Could not reach the payment backend. Check its URL and deployment.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || 'The payment request could not be completed.');
  }
  return result;
}

export async function createSandboxPayment({ phone, amount, reference, description }) {
  return requestJson(apiUrl('/api/payments/stk-push'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, amount, reference, description }),
  });
}

export async function getSandboxPayment(paymentId) {
  return requestJson(apiUrl(`/api/payments/${encodeURIComponent(paymentId)}`));
}
