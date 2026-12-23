'use strict';

const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');
const { httpError, asyncHandler, roundMoney, generateOrderReference } = require('../utils/helpers');
const { deliveryFeeFor, discountForCoupon } = require('../utils/pricing');

/**
 * Mark an order paid and decrement stock exactly once.
 * Safe to call repeatedly (verify endpoint + webhook may both fire).
 * Returns true if this call performed the transition.
 */
async function markOrderPaid(order, note = 'Payment verified via Paystack') {
  if (order.stockDecremented && ['paid', 'processing', 'shipped', 'delivered'].includes(order.status)) {
    return false;
  }

  if (!order.stockDecremented) {
    for (const item of order.items) {
      // Decrement without ever driving stock below zero.
      await Product.updateOne(
        { _id: item.product },
        [{ $set: { stock: { $max: [0, { $subtract: ['$stock', item.quantity] }] } } }]
      );
    }
    order.stockDecremented = true;

    if (order.couponCode) {
      await Coupon.updateOne(
        { code: order.couponCode },
        { $inc: { usedCount: 1 } }
      );
    }
  }

  if (order.status === 'pending') {
    order.recordStatus('paid', note);
    order.paidAt = order.paidAt || new Date();
  }
  await order.save();
  return true;
}

// POST /api/orders  (auth)
// Prices, discount, delivery fee and total are computed server-side.
// Stock is checked (reserved by validation) here but only decremented
// after payment is verified, so unpaid orders never consume inventory.
const createOrder = asyncHandler(async (req, res) => {
  const { items, shippingAddress, shippingMethod = 'standard', couponCode } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    throw httpError(400, 'Your cart is empty. Add at least one item.');
  }
  if (!['standard', 'express'].includes(shippingMethod)) {
    throw httpError(400, 'Shipping method must be "standard" or "express".');
  }
  const requiredAddress = ['fullName', 'phone', 'address', 'city', 'state'];
  for (const field of requiredAddress) {
    if (!shippingAddress || !String(shippingAddress[field] || '').trim()) {
      throw httpError(400, `Shipping address field "${field}" is required.`);
    }
  }

  // Merge duplicate product lines and validate quantities.
  const quantityByProduct = new Map();
  for (const item of items) {
    const productId = item && (item.product || item.productId || item.id);
    const quantity = parseInt(item && item.quantity, 10);
    if (!productId || !mongoose.isValidObjectId(productId)) {
      throw httpError(400, 'Each item must include a valid product id.');
    }
    if (!quantity || quantity < 1 || quantity > 999) {
      throw httpError(400, 'Each item quantity must be between 1 and 999.');
    }
    quantityByProduct.set(
      String(productId),
      (quantityByProduct.get(String(productId)) || 0) + quantity
    );
  }

  const products = await Product.find({
    _id: { $in: [...quantityByProduct.keys()] },
    isActive: true,
  });
  const productById = new Map(products.map((p) => [p._id.toString(), p]));

  const orderItems = [];
  let subtotal = 0;
  for (const [productId, quantity] of quantityByProduct) {
    const product = productById.get(productId);
    if (!product) throw httpError(400, 'One of the products in your cart no longer exists.');
    if (product.stock < quantity) {
      throw httpError(
        400,
        product.stock === 0
          ? `"${product.name}" is out of stock.`
          : `Only ${product.stock} unit(s) of "${product.name}" are available.`
      );
    }
    subtotal += product.price * quantity;
    orderItems.push({
      product: product._id,
      name: product.name,
      image: (product.images && product.images[0]) || '',
      price: product.price,
      quantity,
    });
  }
  subtotal = roundMoney(subtotal);

  let discount = 0;
  let appliedCoupon = '';
  if (couponCode) {
    const coupon = await Coupon.findOne({ code: String(couponCode).trim().toUpperCase() });
    if (!coupon || !coupon.isUsable() || subtotal < (coupon.minSubtotal || 0)) {
      throw httpError(400, 'That coupon code is invalid or does not apply to this order.');
    }
    discount = discountForCoupon(coupon, subtotal);
    appliedCoupon = coupon.code;
  }

  const deliveryFee = deliveryFeeFor(shippingMethod, subtotal - discount);
  const total = roundMoney(subtotal - discount + deliveryFee);

  // Unique reference (retry on the rare collision).
  let order = null;
  for (let attempt = 0; attempt < 5 && !order; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      order = await Order.create({
        user: req.user._id,
        reference: generateOrderReference(),
        items: orderItems,
        shippingAddress: {
          fullName: String(shippingAddress.fullName).trim(),
          phone: String(shippingAddress.phone).trim(),
          address: String(shippingAddress.address).trim(),
          city: String(shippingAddress.city).trim(),
          state: String(shippingAddress.state).trim(),
          country: String(shippingAddress.country || 'Nigeria').trim(),
        },
        shippingMethod,
        subtotal,
        discount,
        deliveryFee,
        total,
        couponCode: appliedCoupon,
        status: 'pending',
        statusHistory: [{ status: 'pending', note: 'Order created, awaiting payment' }],
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  if (!order) throw httpError(500, 'Could not create the order. Please try again.');

  res.status(201).json({ order });
});

// GET /api/orders/my  (auth)
const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({ orders });
});

// GET /api/orders/:id  (auth; owner or admin). Also accepts a reference.
const getOrderById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const query = mongoose.isValidObjectId(id) ? { _id: id } : { reference: id };
  const order = await Order.findOne(query).populate('user', 'name email phone');
  if (!order) throw httpError(404, 'Order not found.');

  const ownerId = order.user && order.user._id ? order.user._id.toString() : String(order.user);
  if (req.user.role !== 'admin' && ownerId !== req.user._id.toString()) {
    throw httpError(403, 'You do not have permission to view this order.');
  }
  res.json({ order });
});

module.exports = { createOrder, getMyOrders, getOrderById, markOrderPaid };
