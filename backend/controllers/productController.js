'use strict';

const mongoose = require('mongoose');
const Product = require('../models/Product');
const Category = require('../models/Category');
const { httpError, asyncHandler, escapeRegExp, toBoolean } = require('../utils/helpers');

const SORTS = {
  'price-asc': { price: 1 },
  'price-desc': { price: -1 },
  popular: { reviewCount: -1, rating: -1, createdAt: -1 },
  newest: { createdAt: -1 },
  rating: { rating: -1, reviewCount: -1 },
};

/** Resolve a category filter given as ObjectId, slug, or name. */
async function resolveCategoryId(value) {
  if (!value) return null;
  if (mongoose.isValidObjectId(value)) return value;
  const category = await Category.findOne({
    $or: [
      { slug: String(value).toLowerCase() },
      { name: new RegExp(`^${escapeRegExp(value)}$`, 'i') },
    ],
  }).select('_id');
  // Unknown category -> match nothing rather than everything.
  return category ? category._id : new mongoose.Types.ObjectId();
}

// GET /api/products
const getProducts = asyncHandler(async (req, res) => {
  const {
    search, category, minPrice, maxPrice, sort,
    page = 1, limit = 12, featured, bestSeller, newArrival,
  } = req.query;

  const filter = { isActive: true };

  if (search) {
    const pattern = new RegExp(escapeRegExp(search), 'i');
    filter.$or = [{ name: pattern }, { description: pattern }, { categoryName: pattern }];
  }
  const categoryId = await resolveCategoryId(category);
  if (categoryId) filter.category = categoryId;

  const min = Number(minPrice);
  const max = Number(maxPrice);
  if (minPrice !== undefined && !Number.isNaN(min)) filter.price = { ...(filter.price || {}), $gte: min };
  if (maxPrice !== undefined && !Number.isNaN(max)) filter.price = { ...(filter.price || {}), $lte: max };

  if (featured !== undefined) filter.featured = toBoolean(featured);
  if (bestSeller !== undefined) filter.bestSeller = toBoolean(bestSeller);
  if (newArrival !== undefined) filter.isNew = toBoolean(newArrival);

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 12));
  const sortBy = SORTS[sort] || SORTS.newest;

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort(sortBy)
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('category', 'name slug'),
    Product.countDocuments(filter),
  ]);

  res.json({
    products,
    total,
    page: pageNum,
    pages: Math.max(1, Math.ceil(total / limitNum)),
  });
});

// GET /api/products/:id  (also accepts a slug)
const getProduct = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const query = mongoose.isValidObjectId(id) ? { _id: id } : { slug: id.toLowerCase() };
  const product = await Product.findOne({ ...query, isActive: true })
    .populate('category', 'name slug')
    .populate('reviews.user', 'name');
  if (!product) throw httpError(404, 'Product not found.');
  res.json({ product });
});

// GET /api/products/:id/related
const getRelatedProducts = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const query = mongoose.isValidObjectId(id) ? { _id: id } : { slug: id.toLowerCase() };
  const product = await Product.findOne(query).select('category');
  if (!product) throw httpError(404, 'Product not found.');

  const products = await Product.find({
    _id: { $ne: product._id },
    category: product.category,
    isActive: true,
  })
    .sort({ rating: -1, reviewCount: -1 })
    .limit(8)
    .populate('category', 'name slug');

  res.json({ products });
});

// POST /api/products/:id/reviews  (auth)
const createReview = asyncHandler(async (req, res) => {
  const { rating, comment } = req.body || {};
  const ratingNum = Number(rating);
  if (!ratingNum || ratingNum < 1 || ratingNum > 5) {
    throw httpError(400, 'Rating must be a number between 1 and 5.');
  }

  const product = await Product.findById(req.params.id);
  if (!product || !product.isActive) throw httpError(404, 'Product not found.');

  const existing = product.reviews.find(
    (r) => r.user && r.user.toString() === req.user._id.toString()
  );
  if (existing) {
    existing.rating = ratingNum;
    existing.comment = String(comment || '').trim();
    existing.name = req.user.name;
  } else {
    product.reviews.push({
      user: req.user._id,
      name: req.user.name,
      rating: ratingNum,
      comment: String(comment || '').trim(),
    });
  }

  product.reviewCount = product.reviews.length;
  product.rating =
    Math.round(
      (product.reviews.reduce((sum, r) => sum + r.rating, 0) / product.reviewCount) * 10
    ) / 10;

  await product.save();
  res.status(existing ? 200 : 201).json({ product });
});

module.exports = { getProducts, getProduct, getRelatedProducts, createReview };
