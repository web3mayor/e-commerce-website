'use strict';

const mongoose = require('mongoose');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Order = require('../models/Order');
const { ORDER_STATUSES } = require('../models/Order');
const User = require('../models/User');
const Coupon = require('../models/Coupon');
const { httpError, asyncHandler, slugify } = require('../utils/helpers');

const PAID_STATUSES = ['paid', 'processing', 'shipped', 'delivered'];

// GET /api/admin/stats
const getStats = asyncHandler(async (req, res) => {
  const [revenueAgg, totalOrders, totalCustomers, totalProducts, recentOrders, statusAgg] =
    await Promise.all([
      Order.aggregate([
        { $match: { status: { $in: PAID_STATUSES } } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
      Order.countDocuments(),
      User.countDocuments({ role: 'customer' }),
      Product.countDocuments(),
      Order.find().sort({ createdAt: -1 }).limit(10).populate('user', 'name email'),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);

  const ordersByStatus = {};
  for (const status of ORDER_STATUSES) ordersByStatus[status] = 0;
  statusAgg.forEach((row) => { ordersByStatus[row._id] = row.count; });

  res.json({
    totalRevenue: revenueAgg.length ? revenueAgg[0].total : 0,
    totalOrders,
    totalCustomers,
    totalProducts,
    recentOrders,
    ordersByStatus,
  });
});

/** Validate + normalise product input shared by create/update. */
async function buildProductData(body, { partial = false } = {}) {
  const data = {};
  const required = ['name', 'description', 'price', 'category'];

  if (!partial) {
    for (const field of required) {
      if (body[field] === undefined || body[field] === '') {
        throw httpError(400, `Product field "${field}" is required.`);
      }
    }
  }

  if (body.name !== undefined) {
    if (!String(body.name).trim()) throw httpError(400, 'Product name cannot be empty.');
    data.name = String(body.name).trim();
  }
  if (body.description !== undefined) data.description = String(body.description).trim();
  if (body.price !== undefined) {
    const price = Number(body.price);
    if (Number.isNaN(price) || price < 0) throw httpError(400, 'Price must be a number of 0 or more.');
    data.price = price;
  }
  if (body.compareAtPrice !== undefined) {
    if (body.compareAtPrice === null || body.compareAtPrice === '') {
      data.compareAtPrice = null;
    } else {
      const compare = Number(body.compareAtPrice);
      if (Number.isNaN(compare) || compare < 0) {
        throw httpError(400, 'Compare-at price must be a number of 0 or more.');
      }
      data.compareAtPrice = compare;
    }
  }
  if (body.category !== undefined) {
    // Accept a category id, slug, or name.
    let category = null;
    if (mongoose.isValidObjectId(body.category)) {
      category = await Category.findById(body.category);
    }
    if (!category) {
      category = await Category.findOne({
        $or: [{ slug: String(body.category).toLowerCase() }, { name: String(body.category) }],
      });
    }
    if (!category) throw httpError(400, 'That category does not exist. Create it first.');
    data.category = category._id;
    data.categoryName = category.name;
  }
  if (body.images !== undefined) {
    const images = Array.isArray(body.images)
      ? body.images
      : String(body.images).split(',').map((s) => s.trim()).filter(Boolean);
    data.images = images.map(String);
  }
  if (body.stock !== undefined) {
    const stock = parseInt(body.stock, 10);
    if (Number.isNaN(stock) || stock < 0) throw httpError(400, 'Stock must be a whole number of 0 or more.');
    data.stock = stock;
  }
  if (body.sku !== undefined) data.sku = body.sku ? String(body.sku).trim().toUpperCase() : undefined;
  for (const flag of ['featured', 'bestSeller', 'isNew', 'isActive']) {
    if (body[flag] !== undefined) data[flag] = body[flag] === true || body[flag] === 'true';
  }
  if (data.name) {
    data.slug = data.sku ? `${slugify(data.name)}-${slugify(data.sku)}` : slugify(data.name);
  }
  return data;
}

// POST /api/admin/products
const createProduct = asyncHandler(async (req, res) => {
  const data = await buildProductData(req.body || {});
  if (data.stock === undefined) data.stock = 0;
  const product = await Product.create(data);
  res.status(201).json({ product });
});

// PUT /api/admin/products/:id
const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw httpError(404, 'Product not found.');
  const data = await buildProductData(req.body || {}, { partial: true });
  Object.assign(product, data);
  await product.save();
  res.json({ product });
});

// DELETE /api/admin/products/:id
const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) throw httpError(404, 'Product not found.');
  res.json({ message: `Product "${product.name}" deleted.` });
});

// POST /api/admin/products/upload-image  (multipart, field "image")
const uploadProductImage = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'No image file was uploaded. Use form field "image".');
  res.status(201).json({ url: `/uploads/${req.file.filename}` });
});

// POST /api/admin/categories
const createCategory = asyncHandler(async (req, res) => {
  const { name, description, image } = req.body || {};
  if (!name || !String(name).trim()) throw httpError(400, 'Category name is required.');
  const category = await Category.create({
    name: String(name).trim(),
    description: String(description || '').trim(),
    image: String(image || '').trim(),
  });
  res.status(201).json({ category });
});

// PUT /api/admin/categories/:id
const updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) throw httpError(404, 'Category not found.');
  const { name, description, image, isActive } = req.body || {};
  if (name !== undefined) {
    if (!String(name).trim()) throw httpError(400, 'Category name cannot be empty.');
    category.name = String(name).trim();
  }
  if (description !== undefined) category.description = String(description).trim();
  if (image !== undefined) category.image = String(image).trim();
  if (isActive !== undefined) category.isActive = isActive === true || isActive === 'true';
  await category.save();
  // Keep denormalised product category names in sync.
  await Product.updateMany({ category: category._id }, { categoryName: category.name });
  res.json({ category });
});

// DELETE /api/admin/categories/:id
const deleteCategory = asyncHandler(async (req, res) => {
  const inUse = await Product.countDocuments({ category: req.params.id });
  if (inUse > 0) {
    throw httpError(400, `Cannot delete: ${inUse} product(s) still use this category. Move them first.`);
  }
  const category = await Category.findByIdAndDelete(req.params.id);
  if (!category) throw httpError(404, 'Category not found.');
  res.json({ message: `Category "${category.name}" deleted.` });
});

// GET /api/admin/orders?status=&page=&limit=
const getAdminOrders = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 50 } = req.query;
  const filter = {};
  if (status) {
    if (!ORDER_STATUSES.includes(status)) {
      throw httpError(400, `Status must be one of: ${ORDER_STATUSES.join(', ')}.`);
    }
    filter.status = status;
  }
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('user', 'name email phone'),
    Order.countDocuments(filter),
  ]);
  res.json({ orders, total, page: pageNum, pages: Math.max(1, Math.ceil(total / limitNum)) });
});

// PUT /api/admin/orders/:id/status { status }
const updateOrderStatus = asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  if (!ORDER_STATUSES.includes(status)) {
    throw httpError(400, `Status must be one of: ${ORDER_STATUSES.join(', ')}.`);
  }
  const order = await Order.findById(req.params.id);
  if (!order) throw httpError(404, 'Order not found.');
  if (status === 'paid' && order.status === 'pending' && !order.paidAt) {
    // Admins may mark paid manually (e.g. bank transfer confirmed offline);
    // note it clearly in history. Online payments verify via Paystack.
    order.paidAt = new Date();
  }
  order.recordStatus(status, 'Updated by admin');
  await order.save();
  res.json({ order });
});

// GET /api/admin/customers
const getCustomers = asyncHandler(async (req, res) => {
  const customers = await User.find({ role: 'customer' })
    .sort({ createdAt: -1 })
    .select('name email phone addresses role createdAt');
  res.json({
    customers: customers.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      email: c.email,
      phone: c.phone || '',
      addresses: c.addresses || [],
      role: c.role,
      createdAt: c.createdAt,
    })),
    total: customers.length,
  });
});

function buildCouponData(body, { partial = false } = {}) {
  const data = {};
  if (!partial) {
    for (const field of ['code', 'discountType', 'discountValue']) {
      if (body[field] === undefined || body[field] === '') {
        throw httpError(400, `Coupon field "${field}" is required.`);
      }
    }
  }
  if (body.code !== undefined) data.code = String(body.code).trim().toUpperCase();
  if (body.description !== undefined) data.description = String(body.description).trim();
  if (body.discountType !== undefined) {
    if (!['percentage', 'fixed'].includes(body.discountType)) {
      throw httpError(400, 'discountType must be "percentage" or "fixed".');
    }
    data.discountType = body.discountType;
  }
  if (body.discountValue !== undefined) {
    const value = Number(body.discountValue);
    if (Number.isNaN(value) || value < 0) throw httpError(400, 'discountValue must be 0 or more.');
    if ((data.discountType || body.discountType) === 'percentage' && value > 100) {
      throw httpError(400, 'A percentage discount cannot exceed 100.');
    }
    data.discountValue = value;
  }
  for (const field of ['minSubtotal', 'maxDiscount', 'usageLimit']) {
    if (body[field] !== undefined) {
      if (body[field] === null || body[field] === '') {
        data[field] = field === 'minSubtotal' ? 0 : null;
      } else {
        const value = Number(body[field]);
        if (Number.isNaN(value) || value < 0) throw httpError(400, `${field} must be 0 or more.`);
        data[field] = value;
      }
    }
  }
  if (body.active !== undefined) data.active = body.active === true || body.active === 'true';
  if (body.expiresAt !== undefined) {
    data.expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
    if (data.expiresAt && Number.isNaN(data.expiresAt.getTime())) {
      throw httpError(400, 'expiresAt must be a valid date.');
    }
  }
  return data;
}

// GET /api/admin/coupons
const getCoupons = asyncHandler(async (req, res) => {
  const coupons = await Coupon.find().sort({ createdAt: -1 });
  res.json({ coupons });
});

// POST /api/admin/coupons
const createCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.create(buildCouponData(req.body || {}));
  res.status(201).json({ coupon });
});

// PUT /api/admin/coupons/:id
const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) throw httpError(404, 'Coupon not found.');
  Object.assign(coupon, buildCouponData(req.body || {}, { partial: true }));
  await coupon.save();
  res.json({ coupon });
});

// DELETE /api/admin/coupons/:id
const deleteCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id);
  if (!coupon) throw httpError(404, 'Coupon not found.');
  res.json({ message: `Coupon "${coupon.code}" deleted.` });
});

module.exports = {
  getStats,
  createProduct,
  updateProduct,
  deleteProduct,
  uploadProductImage,
  createCategory,
  updateCategory,
  deleteCategory,
  getAdminOrders,
  updateOrderStatus,
  getCustomers,
  getCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
};
