'use strict';

/** Create an Error with an HTTP status code for the central error handler. */
function httpError(status, message) {
  const err = new Error(message);
  err.statusCode = status;
  return err;
}

/** Wrap async route handlers so rejections reach the error handler. */
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/** URL-friendly slug from a name. */
function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Escape a user string before using it in a RegExp. */
function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Parse a boolean-ish query value ("true"/"1"/true). */
function toBoolean(value) {
  return value === true || value === 'true' || value === '1';
}

/** Round money to 2 decimal places (naira/kobo safe for display values). */
function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/** Unique order reference, e.g. ORD-20261222-AB12CD. */
function generateOrderReference() {
  const now = new Date();
  const ymd =
    now.getFullYear().toString() +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0');
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0');
  return `ORD-${ymd}-${suffix}`;
}

/**
 * Basic NoSQL-injection guard: recursively strip object keys that
 * start with "$" or contain "." from user-supplied JSON.
 */
function stripMongoOperators(value) {
  if (Array.isArray(value)) {
    value.forEach(stripMongoOperators);
    return value;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete value[key];
      } else {
        stripMongoOperators(value[key]);
      }
    }
  }
  return value;
}

module.exports = {
  httpError,
  asyncHandler,
  slugify,
  escapeRegExp,
  toBoolean,
  roundMoney,
  generateOrderReference,
  stripMongoOperators,
};
