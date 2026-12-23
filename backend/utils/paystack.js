'use strict';

const crypto = require('crypto');
const { httpError } = require('./helpers');

const PAYSTACK_BASE = 'https://api.paystack.co';

/**
 * Paystack integration (server-side only).
 * The secret key comes from PAYSTACK_SECRET_KEY and must never be
 * exposed to the frontend. Use sk_test_... keys for test mode.
 * If the key is unset, callers get a clear HTTP 503 — a payment is
 * NEVER faked or marked successful without Paystack verification.
 */
function getSecretKey() {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    throw httpError(
      503,
      'Payments are not configured. Set PAYSTACK_SECRET_KEY in the server .env file (use a Paystack test key while testing).'
    );
  }
  return key;
}

async function paystackRequest(path, options = {}) {
  const secretKey = getSecretKey();
  let response;
  try {
    response = await fetch(`${PAYSTACK_BASE}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    throw httpError(502, `Could not reach Paystack: ${err.message}`);
  }

  let body = null;
  try {
    body = await response.json();
  } catch (_) {
    /* non-JSON response handled below */
  }

  if (!response.ok || !body || body.status !== true) {
    const message =
      (body && body.message) || `Paystack request failed (HTTP ${response.status}).`;
    throw httpError(response.status === 401 ? 503 : 502, `Paystack: ${message}`);
  }
  return body.data;
}

/** Initialise a transaction. Amount is in kobo (NGN x 100). */
function initializeTransaction({ email, amountKobo, reference, callbackUrl, metadata }) {
  return paystackRequest('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email,
      amount: amountKobo,
      currency: 'NGN',
      reference,
      callback_url: callbackUrl || undefined,
      metadata: metadata || undefined,
    }),
  });
}

/** Verify a transaction by reference with Paystack's API. */
function verifyTransaction(reference) {
  return paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`, {
    method: 'GET',
  });
}

/**
 * Verify a webhook signature: HMAC SHA-512 of the RAW request body
 * using the secret key, compared in constant time.
 */
function isValidWebhookSignature(rawBody, signature) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey || !signature || !rawBody) return false;
  const expected = crypto
    .createHmac('sha512', secretKey)
    .update(rawBody)
    .digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { initializeTransaction, verifyTransaction, isValidWebhookSignature };
