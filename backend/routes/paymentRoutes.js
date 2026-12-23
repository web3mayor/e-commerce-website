'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { protect } = require('../middleware/auth');
const ctrl = require('../controllers/paymentController');

const router = express.Router();

const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many payment requests. Please wait and try again.' },
});

// NOTE: POST /webhook is mounted separately in server.js with a raw
// body parser so the Paystack signature can be verified. It must not
// go through the JSON parser first.
router.post('/initialize', paymentLimiter, protect, ctrl.initializePayment);
router.get('/verify/:reference', paymentLimiter, protect, ctrl.verifyPayment);

module.exports = router;
