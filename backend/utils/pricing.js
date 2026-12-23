'use strict';

const { roundMoney } = require('./helpers');

/** Delivery pricing rules (NGN). Server is the source of truth. */
const DELIVERY = {
  standardFee: 1500,
  expressFee: 3500,
  freeStandardThreshold: 50000,
};

function deliveryFeeFor(shippingMethod, subtotalAfterDiscount) {
  if (shippingMethod === 'express') return DELIVERY.expressFee;
  // standard: free at/above the threshold
  return subtotalAfterDiscount >= DELIVERY.freeStandardThreshold
    ? 0
    : DELIVERY.standardFee;
}

/**
 * Discount amount for a coupon against a subtotal.
 * Returns 0 when the coupon does not apply.
 */
function discountForCoupon(coupon, subtotal) {
  if (!coupon || !coupon.active) return 0;
  if (coupon.expiresAt && coupon.expiresAt < new Date()) return 0;
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) return 0;
  if (subtotal < (coupon.minSubtotal || 0)) return 0;

  let discount =
    coupon.discountType === 'percentage'
      ? (subtotal * coupon.discountValue) / 100
      : coupon.discountValue;

  if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  return roundMoney(Math.min(discount, subtotal));
}

module.exports = { DELIVERY, deliveryFeeFor, discountForCoupon };
