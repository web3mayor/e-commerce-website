'use strict';

/**
 * E-commerce server.
 * - REST API under /api
 * - Serves frontend/ (storefront) and admin/ (dashboard) statically
 *   so the whole project deploys as one Node app.
 * - Secrets come only from environment variables (.env).
 */

const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { stripMongoOperators } = require('./utils/helpers');
const { paystackWebhook } = require('./controllers/paymentController');

const app = express();
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
if (isProduction) app.set('trust proxy', 1);

// Security headers. CSP is relaxed enough for the bundled static
// frontend/admin (inline styles/scripts in same-origin files) while
// still blocking framing and MIME sniffing. Tighten if you add CDNs.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'https://api.paystack.co'],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

// CORS: allow the configured storefront origin (same-origin by default).
const clientUrl = process.env.CLIENT_URL;
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true); // same-origin / curl / mobile apps
      if (!clientUrl || origin === clientUrl.replace(/\/$/, '')) {
        return callback(null, true);
      }
      if (!isProduction && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);

// Paystack webhook MUST receive the raw body for signature checks,
// so it is mounted before the JSON parser.
app.post(
  '/api/payments/webhook',
  express.raw({ type: 'application/json', limit: '1mb' }),
  paystackWebhook
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Strip NoSQL operator keys ($..., a.b) from incoming JSON/query data.
app.use((req, res, next) => {
  if (req.body) stripMongoOperators(req.body);
  if (req.query) stripMongoOperators(req.query);
  next();
});

// General API rate limit (auth/payment routes have stricter limits).
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests. Please try again later.' },
  })
);

// Health check.
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    paymentsConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY),
    timestamp: new Date().toISOString(),
  });
});

// API routes.
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/categories', require('./routes/categoryRoutes'));
app.use('/api/coupons', require('./routes/couponRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));

// Uploaded product images.
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Static storefront + admin dashboard (single-deploy friendly).
const rootDir = path.join(__dirname, '..');
const frontendDir = path.join(rootDir, 'frontend');
const adminDir = path.join(rootDir, 'admin');
if (fs.existsSync(adminDir)) app.use('/admin', express.static(adminDir));
if (fs.existsSync(frontendDir)) app.use(express.static(frontendDir));

// Unknown API routes -> JSON 404 (static fallthrough handled above).
app.use('/api', notFound);
app.use(errorHandler);

async function start() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT} (${process.env.NODE_ENV || 'development'})`);
    if (!process.env.PAYSTACK_SECRET_KEY) {
      console.warn(
        'WARNING: PAYSTACK_SECRET_KEY is not set — payment endpoints will return 503 until configured.'
      );
    }
    if (!process.env.JWT_SECRET) {
      console.warn('WARNING: JWT_SECRET is not set — authentication will fail until configured.');
    }
  });
}

if (require.main === module) {
  start();
}

module.exports = app;
