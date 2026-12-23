'use strict';

const mongoose = require('mongoose');
const { slugify } = require('../utils/helpers');

const reviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, default: '', maxlength: 2000 },
  },
  { timestamps: true }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Product name is required'], trim: true, maxlength: 200 },
    slug: { type: String, unique: true, lowercase: true, trim: true },
    description: { type: String, required: [true, 'Product description is required'], trim: true },
    // Prices in Nigerian Naira (NGN), major unit (not kobo).
    price: { type: Number, required: [true, 'Product price is required'], min: [0, 'Price cannot be negative'] },
    compareAtPrice: { type: Number, min: 0, default: null },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Product category is required'],
    },
    // Denormalised for fast display/filtering without a join.
    categoryName: { type: String, trim: true, default: '' },
    images: [{ type: String, trim: true }],
    stock: { type: Number, required: true, min: [0, 'Stock cannot be negative'], default: 0 },
    sku: { type: String, unique: true, sparse: true, trim: true, uppercase: true },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0, min: 0 },
    reviews: [reviewSchema],
    featured: { type: Boolean, default: false },
    bestSeller: { type: Boolean, default: false },
    isNew: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, suppressReservedKeysWarning: true }
);

productSchema.pre('validate', function setSlug(next) {
  if (this.name && (!this.slug || this.isModified('name'))) {
    const base = slugify(this.name);
    // Keep slugs unique-ish when names repeat by suffixing the SKU/id tail.
    this.slug = this.sku ? `${base}-${slugify(this.sku)}` : base;
  }
  next();
});

/** Availability label derived from stock. */
productSchema.virtual('availability').get(function availability() {
  if (!this.isActive) return 'unavailable';
  return this.stock > 0 ? 'in_stock' : 'out_of_stock';
});

productSchema.set('toJSON', { virtuals: true });
productSchema.set('toObject', { virtuals: true });

productSchema.index({ name: 'text', description: 'text', categoryName: 'text' });
productSchema.index({ category: 1, price: 1 });
productSchema.index({ featured: 1, bestSeller: 1, isNew: 1, createdAt: -1 });

module.exports = mongoose.model('Product', productSchema);
