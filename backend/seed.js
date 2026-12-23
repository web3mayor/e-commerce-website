'use strict';

/**
 * Seed script: `npm run seed`
 * Creates/updates (idempotently, by email/SKU/code):
 *  - an admin user (ADMIN_EMAIL / ADMIN_PASSWORD from .env)
 *  - product categories
 *  - 12 realistic sample products for the Nigerian market (NGN)
 *  - coupons WELCOME10 and SAVE20
 * It does NOT delete existing orders or customers.
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Category = require('./models/Category');
const Product = require('./models/Product');
const Coupon = require('./models/Coupon');

const CATEGORIES = [
  { name: 'Electronics', description: 'Phones, audio, gadgets and accessories' },
  { name: 'Fashion', description: 'Clothing, shoes and accessories' },
  { name: 'Home & Kitchen', description: 'Appliances and essentials for the home' },
  { name: 'Beauty & Personal Care', description: 'Skincare, grooming and wellness' },
  { name: 'Sports & Fitness', description: 'Fitness gear and outdoor essentials' },
];

// Prices in NGN. Images are placeholder paths the frontend ships with;
// replace them via the admin dashboard (upload) when going live.
const PRODUCTS = [
  {
    name: 'Wireless Bluetooth Earbuds with Charging Case',
    category: 'Electronics', price: 18500, compareAtPrice: 25000, stock: 120,
    sku: 'ELEC-EB-001', rating: 4.6, reviewCount: 214, featured: true, bestSeller: true,
    description: 'Bluetooth 5.3 earbuds with deep bass, touch controls, IPX5 splash resistance and up to 30 hours total playtime with the charging case. Perfect for calls, music and workouts.',
  },
  {
    name: 'Smartphone 6.7" Display, 128GB, Dual SIM',
    category: 'Electronics', price: 145000, compareAtPrice: 169000, stock: 35,
    sku: 'ELEC-PH-002', rating: 4.5, reviewCount: 168, featured: true,
    description: '6.7-inch HD+ display, 128GB storage, 8GB RAM, 50MP AI camera and 5000mAh battery. Dual SIM, fingerprint unlock, and fast charging — built for everyday Nigerian life.',
  },
  {
    name: 'Portable Power Bank 20000mAh Fast Charge',
    category: 'Electronics', price: 22000, compareAtPrice: 28500, stock: 200,
    sku: 'ELEC-PB-003', rating: 4.7, reviewCount: 402, bestSeller: true,
    description: '20000mAh power bank with 22.5W fast charging, USB-C and USB-A ports, and an LED battery indicator. Charges most phones 4–5 times — no more fear of NEPA taking light.',
  },
  {
    name: 'Ankara Print Men\'s Shirt — Premium Cotton',
    category: 'Fashion', price: 15000, compareAtPrice: 20000, stock: 80,
    sku: 'FASH-SH-004', rating: 4.4, reviewCount: 96, isNew: true,
    description: 'Premium cotton Ankara shirt with a tailored fit and vibrant, fade-resistant print. Breathable fabric for Lagos weather; sizes M–XXL. Hand wash recommended.',
  },
  {
    name: 'Women\'s Running Sneakers — Lightweight',
    category: 'Fashion', price: 32000, compareAtPrice: 42000, stock: 60,
    sku: 'FASH-SN-005', rating: 4.5, reviewCount: 143, featured: true,
    description: 'Lightweight breathable running sneakers with cushioned soles and strong grip. Ideal for jogging, gym sessions and all-day comfort. Sizes 38–44.',
  },
  {
    name: 'Leather Crossbody Bag',
    category: 'Fashion', price: 27500, compareAtPrice: null, stock: 45,
    sku: 'FASH-BG-006', rating: 4.3, reviewCount: 58, isNew: true,
    description: 'Elegant genuine-leather crossbody bag with adjustable strap, secure zip compartments and room for phone, wallet and makeup essentials.',
  },
  {
    name: 'Electric Blender 2-in-1 with Grinder',
    category: 'Home & Kitchen', price: 38000, compareAtPrice: 48000, stock: 70,
    sku: 'HOME-BL-007', rating: 4.6, reviewCount: 231, bestSeller: true, featured: true,
    description: 'Powerful 2-in-1 blender and grinder with stainless steel blades and a 1.5L jar. Blends smoothies, peppers and tomatoes in seconds; grinds beans, crayfish and spices with ease.',
  },
  {
    name: 'Non-Stick Cookware Set — 10 Pieces',
    category: 'Home & Kitchen', price: 65000, compareAtPrice: 82000, stock: 40,
    sku: 'HOME-CW-008', rating: 4.7, reviewCount: 187, bestSeller: true,
    description: '10-piece non-stick cookware set with glass lids and heat-resistant handles. Even heat distribution for jollof, soups and stews; easy to clean and built to last.',
  },
  {
    name: 'Rechargeable Standing Fan with Remote',
    category: 'Home & Kitchen', price: 55000, compareAtPrice: 68000, stock: 55,
    sku: 'HOME-FN-009', rating: 4.5, reviewCount: 176,
    description: '16-inch rechargeable standing fan with remote control, LED light and up to 12 hours battery backup. Stay cool through power cuts, day and night.',
  },
  {
    name: 'Vitamin C Brightening Serum 30ml',
    category: 'Beauty & Personal Care', price: 12500, compareAtPrice: 16000, stock: 150,
    sku: 'BEAU-SE-010', rating: 4.4, reviewCount: 289, featured: true, isNew: true,
    description: 'Lightweight vitamin C serum that helps brighten dull skin and even out tone. Suitable for daily morning use under moisturiser and sunscreen. 30ml dropper bottle.',
  },
  {
    name: 'Shea Butter Body Lotion 500ml',
    category: 'Beauty & Personal Care', price: 8500, compareAtPrice: 11000, stock: 180,
    sku: 'BEAU-BL-011', rating: 4.6, reviewCount: 324, bestSeller: true,
    description: 'Rich shea butter body lotion for deep, long-lasting moisture. Softens dry skin and leaves a healthy glow without a greasy feel. Made for African skin and weather.',
  },
  {
    name: 'Adjustable Dumbbell Set 20kg',
    category: 'Sports & Fitness', price: 48000, compareAtPrice: 60000, stock: 30,
    sku: 'SPRT-DB-012', rating: 4.8, reviewCount: 112, isNew: true,
    description: 'Adjustable dumbbell set up to 20kg with secure spin-lock collars and comfortable grip handles. Build strength at home without a gym membership.',
  },
];

const COUPONS = [
  {
    code: 'WELCOME10',
    description: '10% off your first order',
    discountType: 'percentage',
    discountValue: 10,
    minSubtotal: 0,
    maxDiscount: 20000,
    active: true,
  },
  {
    code: 'SAVE20',
    description: '20% off orders of ₦50,000 and above',
    discountType: 'percentage',
    discountValue: 20,
    minSubtotal: 50000,
    maxDiscount: 50000,
    active: true,
  },
];

async function seed() {
  await connectDB();

  // --- Admin user ---
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin123!';
  let admin = await User.findOne({ email: adminEmail }).select('+password');
  if (!admin) {
    admin = await User.create({
      name: process.env.ADMIN_NAME || 'Store Admin',
      email: adminEmail,
      password: adminPassword,
      role: 'admin',
    });
    console.log(`Admin created: ${adminEmail} (change the password after first login!)`);
  } else {
    admin.role = 'admin';
    await admin.save();
    console.log(`Admin already exists: ${adminEmail} (role ensured, password unchanged)`);
  }

  // --- Categories ---
  const categoryByName = new Map();
  for (const cat of CATEGORIES) {
    // eslint-disable-next-line no-await-in-loop
    const doc = await Category.findOneAndUpdate(
      { name: cat.name },
      { $set: { description: cat.description, isActive: true } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    categoryByName.set(cat.name, doc);
  }
  console.log(`Categories ready: ${[...categoryByName.keys()].join(', ')}`);

  // --- Products ---
  let index = 0;
  for (const item of PRODUCTS) {
    index += 1;
    const category = categoryByName.get(item.category);
    const data = {
      name: item.name,
      description: item.description,
      price: item.price,
      compareAtPrice: item.compareAtPrice,
      category: category._id,
      categoryName: category.name,
      images: [`/assets/images/product-${index}.svg`],
      stock: item.stock,
      sku: item.sku,
      rating: item.rating,
      reviewCount: item.reviewCount,
      featured: Boolean(item.featured),
      bestSeller: Boolean(item.bestSeller),
      isNew: Boolean(item.isNew),
      isActive: true,
    };
    // eslint-disable-next-line no-await-in-loop
    const existing = await Product.findOne({ sku: item.sku });
    if (existing) {
      Object.assign(existing, data);
      // eslint-disable-next-line no-await-in-loop
      await existing.save();
    } else {
      // eslint-disable-next-line no-await-in-loop
      await Product.create(data);
    }
  }
  console.log(`Products ready: ${PRODUCTS.length} sample products`);

  // --- Coupons ---
  for (const coupon of COUPONS) {
    // eslint-disable-next-line no-await-in-loop
    await Coupon.findOneAndUpdate(
      { code: coupon.code },
      { $set: coupon },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }
  console.log(`Coupons ready: ${COUPONS.map((c) => c.code).join(', ')}`);

  console.log('\nSeed complete. Start the server with: npm start');
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error(`Seed failed: ${err.message}`);
  try { await mongoose.disconnect(); } catch (_) { /* ignore */ }
  process.exit(1);
});
