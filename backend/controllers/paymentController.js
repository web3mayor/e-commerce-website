'use strict';

const Order = require('../models/Order');
const { httpError, asyncHandler } = require('../utils/helpers');
const paystack = require('../utils/paystack');
const { markOrderPaid } = require('./orderController');

function assertOrderAccess(order, user) {
  const ownerId = order.user && order.user._id ? order.user._id.toString() : String(order.user);
  if (user.role !== 'admin' && ownerId !== user._id.toString()) {
    throw httpError(403, 'You do not have permission to pay for this order.');
  }
}

/**
 * Confirm a Paystack transaction really paid for this order:
 * status success, currency NGN, amount (kobo) matches the order total.
 * Only then mark the order paid (idempotently).
 */
async function confirmAndMarkPaid(order, transaction) {
  if (!transaction || transaction.status !== 'success') {
    return { paid: false, reason: `Transaction status is "${transaction && transaction.status}".` };
  }
  if (transaction.currency && transaction.currency !== 'NGN') {
    return { paid: false, reason: 'Transaction currency is not NGN.' };
  }
  const expectedKobo = Math.round(order.total * 100);
  if (Number(transaction.amount) !== expectedKobo) {
    return {
      paid: false,
      reason: 'Paid amount does not match the order total. Contact support with your order reference.',
    };
  }
  await markOrderPaid(order);
  return { paid: true };
}

// POST /api/payments/initialize  (auth) { orderId }
const initializePayment = asyncHandler(async (req, res) => {
  const { orderId } = req.body || {};
  if (!orderId) throw httpError(400, 'orderId is required.');

  const order = await Order.findById(orderId);
  if (!order) throw httpError(404, 'Order not found.');
  assertOrderAccess(order, req.user);
  if (order.status !== 'pending') {
    throw httpError(400, `This order cannot be paid because its status is "${order.status}".`);
  }
  if (order.total <= 0) throw httpError(400, 'Order total must be greater than zero.');

  // Unique Paystack reference per attempt so retries never collide.
  const reference = `${order.reference}-${Date.now().toString(36).toUpperCase()}`;
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5000').replace(/\/$/, '');
  const callbackUrl =
    process.env.PAYSTACK_CALLBACK_URL || `${clientUrl}/orders.html?reference=${reference}`;

  // Throws a clear 503 when PAYSTACK_SECRET_KEY is not configured.
  const data = await paystack.initializeTransaction({
    email: req.user.email,
    amountKobo: Math.round(order.total * 100),
    reference,
    callbackUrl,
    metadata: { orderId: order._id.toString(), orderReference: order.reference },
  });

  order.paymentReference = data.reference || reference;
  await order.save();

  res.json({
    authorization_url: data.authorization_url,
    access_code: data.access_code,
    reference: order.paymentReference,
    orderReference: order.reference,
  });
});

// GET /api/payments/verify/:reference  (auth)
const verifyPayment = asyncHandler(async (req, res) => {
  const { reference } = req.params;
  const order = await Order.findOne({
    $or: [{ paymentReference: reference }, { reference }],
  });
  if (!order) throw httpError(404, 'No order found for that payment reference.');
  assertOrderAccess(order, req.user);

  if (order.status !== 'pending' && order.stockDecremented) {
    return res.json({ paid: true, message: 'Payment already verified.', order });
  }

  const transaction = await paystack.verifyTransaction(
    order.paymentReference || reference
  );
  const result = await confirmAndMarkPaid(order, transaction);

  return res.json({
    paid: result.paid,
    message: result.paid
      ? 'Payment verified. Your order is confirmed.'
      : `Payment not confirmed: ${result.reason}`,
    order,
  });
});

/**
 * POST /api/payments/webhook
 * Mounted with a RAW body parser in server.js so the Paystack
 * HMAC-SHA512 signature can be verified over the exact bytes sent.
 */
const paystackWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-paystack-signature'];
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

  if (!paystack.isValidWebhookSignature(rawBody, signature)) {
    return res.status(401).json({ received: false, message: 'Invalid signature.' });
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch (_) {
    return res.status(400).json({ received: false, message: 'Invalid JSON payload.' });
  }

  if (event.event === 'charge.success' && event.data && event.data.reference) {
    const order = await Order.findOne({ paymentReference: event.data.reference });
    if (order) {
      // Re-verify amount/currency/status before marking paid (idempotent).
      await confirmAndMarkPaid(order, event.data);
    }
  }

  // Always acknowledge valid webhooks so Paystack stops retrying.
  return res.json({ received: true });
});

module.exports = { initializePayment, verifyPayment, paystackWebhook };
