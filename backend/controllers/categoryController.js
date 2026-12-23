'use strict';

const Category = require('../models/Category');
const Product = require('../models/Product');
const { asyncHandler } = require('../utils/helpers');

// GET /api/categories  (with live product counts)
const getCategories = asyncHandler(async (req, res) => {
  const categories = await Category.find({ isActive: true }).sort({ name: 1 }).lean();
  const counts = await Product.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));
  res.json({
    categories: categories.map((c) => ({
      ...c,
      productCount: countById.get(String(c._id)) || 0,
    })),
  });
});

module.exports = { getCategories };
