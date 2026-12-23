'use strict';

const Coupon = require('../models/Coupon');
const { httpError, asyncHandler } = require('../utils/helpers');
const { discountForCoupon } = require('../utils/pricing');

// POST /api/coupons/validate { code, subtotal }
const validateCoupon = asyncHandler(async (req, res) => {
  const { code, subtotal } = req.body || {};
  if (!code || !String(code).trim()) throw httpError(400, 'Coupon code is required.');
  const subtotalNum = Number(subtotal);
  if (Number.isNaN(subtotalNum) || subtotalNum < 0) {
    throw httpError(400, 'A valid subtotal is required.');
  }

  const coupon = await Coupon.findOne({ code: String(code).trim().toUpperCase() });
  if (!coupon || !coupon.isUsable()) {
    return res.json({
      valid: false,
      message: 'This coupon is invalid, expired, or no longer available.',
      discountAmount: 0,
    });
  }
  if (subtotalNum < (coupon.minSubtotal || 0)) {
    return res.json({
      valid: false,
      message: `This coupon needs a minimum subtotal of ₦${coupon.minSubtotal.toLocaleString('en-NG')}.`,
      discountAmount: 0,
    });
  }

  return res.json({
    valid: true,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountAmount: discountForCoupon(coupon, subtotalNum),
  });
});

module.exports = { validateCoupon };
