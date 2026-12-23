# ShopNaija — E-Commerce Website

A production-oriented e-commerce web application for selling physical products online, built with HTML5, CSS3, vanilla JavaScript (ES6+), Node.js, Express.js, MongoDB, and Paystack payments in Nigerian Naira (NGN).

Customers can browse, search, filter and sort products; manage a persistent cart; register and sign in; check out and pay securely through Paystack; and track their orders. A separate, role-protected admin dashboard lets the store owner manage products, categories, coupons, orders, customers, inventory, and view sales statistics.

> **Brand note:** "ShopNaija" is a placeholder brand name. See [Rebranding](#rebranding) to make it your own.

---

## Table of contents

- [Tech stack](#tech-stack)
- [Features](#features)
- [Folder structure](#folder-structure)
- [Prerequisites](#prerequisites)
- [Quick start (local development)](#quick-start-local-development)
- [Environment variables](#environment-variables)
- [Default admin account](#default-admin-account)
- [Paystack: test mode and going live](#paystack-test-mode-and-going-live)
- [API reference](#api-reference)
- [Order statuses](#order-statuses)
- [Deployment](#deployment)
- [Security notes](#security-notes)
- [Rebranding](#rebranding)
- [Troubleshooting](#troubleshooting)
- [Licence](#licence)

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, vanilla JavaScript (ES6+), no build step |
| Backend | Node.js 18+, Express.js |
| Database | MongoDB (local or MongoDB Atlas) with Mongoose models |
| Auth | JWT bearer tokens, bcrypt password hashing, role-based access control (`customer` / `admin`) |
| Payments | Paystack (NGN), server-side transaction verification |
| API style | REST, JSON |

## Features

**Storefront**
- Homepage with hero/promotions, featured products, categories, best sellers, new arrivals, offers, testimonials, and newsletter signup
- Product search, category filtering, price filtering, and sorting (price, popularity, newest)
- Product detail pages with images, ratings, reviews, stock/availability, quantity selection, and related products
- Persistent shopping cart (survives refresh/return visits), quantity controls, subtotals, discount coupons, delivery charges
- Customer registration, login/logout, forgot/reset password, profile management, saved delivery addresses, order history and status tracking
- Checkout with contact/delivery details, shipping method, order summary, Paystack payment, and order confirmation with a unique order reference

**Admin dashboard** (`/admin/`)
- Secure admin-only login (non-admin accounts are rejected with a clear message)
- Dashboard statistics: total revenue, orders, customers, products, recent orders, orders by status
- Product management: add/edit/delete, image upload, inline price and stock editing, search and pagination
- Category and coupon management (full CRUD)
- Order management: filter by status, view order detail, update fulfilment status
- Customer list with search

**Security & performance**
- bcrypt password hashing, JWT auth, role-based access control on every admin endpoint
- Input validation/sanitisation, rate limiting on sensitive endpoints, central error handling
- Secrets only in environment variables; Paystack secret key never reaches the frontend
- Payments are only marked paid after server-side verification with Paystack's verification API

## Folder structure

```
ecommerce-website/
├── frontend/                 # Customer storefront (static HTML/CSS/JS)
│   ├── index.html            # Homepage
│   ├── shop.html             # Product listing, search, filters, sorting
│   ├── product.html          # Product detail + related products
│   ├── cart.html             # Shopping cart
│   ├── checkout.html         # Checkout + Paystack payment
│   ├── login.html            # Customer login
│   ├── register.html         # Customer registration
│   ├── account.html          # Profile + saved addresses
│   ├── orders.html           # Customer order history / tracking
│   ├── css/
│   │   ├── style.css
│   │   ├── responsive.css
│   │   └── admin.css
│   ├── js/
│   │   ├── main.js
│   │   ├── products.js
│   │   ├── cart.js
│   │   ├── checkout.js
│   │   ├── auth.js
│   │   └── api.js
│   └── assets/
│       ├── images/
│       └── icons/
├── backend/                  # Node.js + Express API
│   ├── server.js             # App entry point (serves API + static frontend/admin)
│   ├── config/               # Database and app configuration
│   ├── controllers/          # Route handlers
│   ├── models/               # Mongoose models (User, Product, Category, Order, Coupon, …)
│   ├── routes/               # REST API routes
│   ├── middleware/           # Auth, admin guard, validation, rate limiting, errors
│   ├── utils/                # Helpers (tokens, email, Paystack, seed data, …)
│   └── seed.js               # Sample data + default admin seeder (npm run seed)
├── admin/                    # Admin dashboard (static HTML/CSS/JS)
│   ├── login.html
│   ├── dashboard.html
│   ├── products.html
│   ├── orders.html
│   ├── customers.html
│   ├── categories.html
│   ├── coupons.html
│   ├── css/admin.css
│   └── js/
│       ├── admin-api.js      # API client + auth guard
│       ├── dashboard.js
│       ├── products.js
│       ├── orders.js
│       ├── customers.js
│       ├── categories.js
│       └── coupons.js
├── .env.example              # Environment variable template (copy to .env)
├── .gitignore
├── package.json
└── README.md
```

## Prerequisites

- **Node.js 18 or newer** and npm — <https://nodejs.org>
- **MongoDB**, either:
  - a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (recommended, works everywhere), or
  - a local MongoDB installation
- **A Paystack account** — <https://paystack.com> (test keys are available immediately after signup; no activation needed for testing)

## Quick start (local development)

```bash
# 1. Enter the project folder
cd ecommerce-website

# 2. Install backend dependencies
npm install

# 3. Create your environment file from the template
cp .env.example .env
#    Then open .env and fill in your MongoDB URI, JWT secret and Paystack test keys
#    (see "Environment variables" below).

# 4. Seed sample products, categories, coupons and the default admin account
npm run seed

# 5. Start the server
npm start
```

Then open:

| Area | URL |
|---|---|
| Storefront | <http://localhost:5000/> (or the `PORT` in your `.env`) |
| Admin dashboard | <http://localhost:5000/admin/login.html> |
| API health/base | <http://localhost:5000/api/> |

> If your `PORT` differs, replace `5000` accordingly. The Express server serves the API, the storefront, and the admin dashboard from the same origin, so the frontend calls relative `/api/...` URLs and no CORS setup is needed in the default configuration.

**Development mode:** if a watch script is defined in `package.json`, use `npm run dev` for auto-restart on backend changes. Frontend/admin files are static — just refresh the browser.

## Environment variables

Copy `.env.example` to `.env` and fill in every value. **Never commit `.env` to git** (it is covered by `.gitignore`), and never put secret keys in frontend code.

| Variable | Required | Description |
|---|---|---|
| `PORT` | No (default `5000`) | Port the Express server listens on |
| `NODE_ENV` | No | `development` or `production` |
| `MONGODB_URI` | **Yes** | MongoDB connection string, e.g. `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/shopnaija` (Atlas) or `mongodb://127.0.0.1:27017/shopnaija` (local) |
| `JWT_SECRET` | **Yes** | Long random secret used to sign auth tokens. Generate one, e.g. `openssl rand -hex 32` |
| `JWT_EXPIRES_IN` | No | Token lifetime, e.g. `7d` |
| `PAYSTACK_PUBLIC_KEY` | **Yes** | Paystack **public** key (`pk_test_...` in test mode, `pk_live_...` when live). Safe to expose to the frontend. |
| `PAYSTACK_SECRET_KEY` | **Yes** | Paystack **secret** key (`sk_test_...` / `sk_live_...`). **Backend only — never expose.** |
| `CLIENT_URL` | Recommended | Public URL of the storefront, used for payment callbacks/links, e.g. `http://localhost:5000` locally |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Recommended | Credentials the seed script uses for the default admin account, if supported by your seed setup |

Exact variable names are defined in `.env.example` — treat that file as the source of truth and keep this table in sync if you rename anything.

## Default admin account

Running `npm run seed` creates sample data and a default administrator account. The seeded placeholder credentials are:

- **Email:** `admin@example.com`
- **Password:** defined by the backend seed script (or your `ADMIN_PASSWORD` env value) — **check the seed output in your terminal when you run `npm run seed`**

> ⚠️ **Change the admin password immediately** after your first login, and never use the seeded credentials on a public deployment. If you set `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` before seeding, those values are used instead.

Sign in at `/admin/login.html`. Customer accounts cannot access the dashboard: the login page rejects non-admin roles, and every `/api/admin/...` endpoint is protected server-side by role checks.

## Paystack: test mode and going live

### Test mode (default for development)

1. Create a Paystack account and open **Settings → API Keys & Webhooks** in the Paystack dashboard.
2. Copy your **test** public key (`pk_test_...`) and **test** secret key (`sk_test_...`) into `.env`.
3. Restart the server, add a product to the cart, and check out.
4. Pay with Paystack's test card: **4084 0840 8408 4081**, any future expiry date, any 3-digit CVV, PIN `0000`, OTP `123456` (see Paystack's test payments documentation for the full list of test cards and bank/transfer simulations).
5. The backend verifies the transaction with Paystack's verification API before marking the order **paid**. If verification fails or the amount/reference does not match, the order is **not** marked paid — there is no fake "payment succeeded" path.

### Going live checklist

- [ ] Activate your Paystack account (business verification) and switch the dashboard to **Live mode**
- [ ] Replace both keys in your production `.env` with `pk_live_...` / `sk_live_...`
- [ ] Set `NODE_ENV=production` and a strong, unique `JWT_SECRET`
- [ ] Use a production MongoDB Atlas cluster with a strong database user password and IP access list configured
- [ ] Serve the site over **HTTPS** (required for payments and secure cookies/tokens)
- [ ] Change the seeded admin password; remove or disable sample data you don't want
- [ ] Configure your Paystack webhook URL (if used) to point at your production domain, and confirm the callback URL matches `CLIENT_URL`
- [ ] Run one small real transaction end-to-end and confirm the order flips to **paid** only after verification, then refund it from the Paystack dashboard if needed
- [ ] Confirm email sending (password reset) works with your production mail settings, if enabled

## API reference

Base URL: `/api`. JSON in/out. Protected routes require `Authorization: Bearer <token>`.
Prices are in Nigerian Naira (₦). Admin routes additionally require the `admin` role.

### Auth

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register a customer `{name, email, password, phone?}` → `{token, user}` |
| POST | `/api/auth/login` | Public | Login `{email, password}` → `{token, user:{id, name, email, role}}` |
| GET | `/api/auth/me` | Signed in | Current user `{user}` |
| POST | `/api/auth/forgot-password` | Public | Request a password-reset email/link |
| POST | `/api/auth/reset-password` | Public | Reset password with a valid reset token |
| PUT | `/api/auth/profile` | Signed in | Update profile / saved addresses |

### Products & categories (public)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/products?search=&category=&minPrice=&maxPrice=&sort=&page=&limit=` | Public | List products → `{products, total, page, pages}` |
| GET | `/api/products/:id` | Public | Single product (with reviews/related data as implemented) |
| GET | `/api/categories` | Public | List categories |

Product object: `_id, name, description, price, compareAtPrice, category, images[], stock, rating, featured, bestSeller, isNew`.

### Orders & payments (customer)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/orders` | Signed in | Create an order from cart items + delivery details → order with unique `reference` |
| GET | `/api/orders/my` | Signed in | The customer's order history |
| GET | `/api/orders/:id` | Owner/admin | Order detail / tracking |
| POST | `/api/payments/initialize` | Signed in | Start a Paystack transaction for an order |
| GET/POST | `/api/payments/verify/:reference` | Signed in | Verify a Paystack transaction server-side; marks the order paid only on success |
| POST | `/api/coupons/validate` | Public/signed in | Validate a discount coupon against a subtotal |

> Payment/order route names follow the backend implementation; if a path differs in your build, the backend route files under `backend/routes/` are the source of truth.

### Admin

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/admin/stats` | Admin | `{totalRevenue, totalOrders, totalCustomers, totalProducts, recentOrders[], ordersByStatus{}}` |
| POST | `/api/admin/products` | Admin | Create a product |
| PUT | `/api/admin/products/:id` | Admin | Update a product (including inline price/stock edits) |
| DELETE | `/api/admin/products/:id` | Admin | Delete a product |
| POST | `/api/admin/products/upload-image` | Admin | Upload a product image (multipart field `image`) → `{url}` |
| POST | `/api/admin/categories` | Admin | Create a category `{name, description}` |
| PUT | `/api/admin/categories/:id` | Admin | Update a category |
| DELETE | `/api/admin/categories/:id` | Admin | Delete a category |
| GET | `/api/admin/orders` | Admin | All orders → `{orders}` |
| PUT | `/api/admin/orders/:id/status` | Admin | Update order status `{status}` |
| GET | `/api/admin/customers` | Admin | Registered customers → `{customers:[{id/_id, name, email, phone, createdAt, orderCount?}]}` |
| GET | `/api/admin/coupons` | Admin | List coupons |
| POST | `/api/admin/coupons` | Admin | Create a coupon `{code, discountType: "percentage"\|"fixed", discountValue, minSubtotal, expiresAt, isActive}` |
| PUT | `/api/admin/coupons/:id` | Admin | Update a coupon |
| DELETE | `/api/admin/coupons/:id` | Admin | Delete a coupon |

Order object: `_id, reference, customer{name, email}, items, total, status, createdAt, shippingAddress`.

## Order statuses

| Status | Meaning |
|---|---|
| `pending` | Order created, awaiting payment |
| `paid` | Paystack payment verified server-side |
| `processing` | Being prepared for dispatch |
| `shipped` | Handed to delivery |
| `delivered` | Received by the customer |
| `cancelled` | Cancelled (payment failed, refunded, or cancelled by admin/customer) |

Admins move orders through these statuses from **Admin → Orders**; customers see the same status in their order history.

## Deployment

The app is a single Node.js service: Express serves the API plus the static `frontend/` and `admin/` folders, so one deployment covers everything. You need a MongoDB database (Atlas recommended) and your environment variables set on the host.

### Option A — Render / Railway (easiest)

1. Push the project to a GitHub repository (confirm `.env` is **not** committed).
2. Create a MongoDB Atlas cluster, a database user, and allow network access from your host (or `0.0.0.0/0` while testing, then tighten it).
3. On Render: **New → Web Service** → connect the repo → build command `npm install`, start command `npm start`. (Railway: **New Project → Deploy from GitHub repo**, then set the start command if it isn't detected.)
4. Add every variable from `.env.example` in the host's environment settings, using your Atlas `MONGODB_URI` and Paystack keys.
5. Deploy, then run the seed once against production if you want sample data/admin: use the host's shell/one-off job to run `npm run seed`, or seed locally with the production `MONGODB_URI` in a temporary `.env`.
6. Open your deployed URL, sign in to `/admin/login.html`, change the admin password, and run the [going-live checklist](#going-live-checklist).

### Option B — VPS (Ubuntu + Nginx + PM2)

```bash
# On the server
git clone <your-repo-url> ecommerce-website
cd ecommerce-website
npm install --omit=dev
cp .env.example .env   # fill in production values
npm run seed           # optional, first deploy only
npm install -g pm2
pm2 start backend/server.js --name shopnaija
pm2 save && pm2 startup
```

Then put Nginx in front as a reverse proxy to the app port (e.g. `proxy_pass http://127.0.0.1:5000;`) and enable HTTPS with Let's Encrypt (`certbot --nginx`). Point your domain's DNS at the server before running Certbot.

### General production notes

- Set `NODE_ENV=production` and a long random `JWT_SECRET`.
- Use live Paystack keys only on the production host.
- Uploaded product images need persistent storage: on hosts with ephemeral disks (Render/Railway free tiers), move uploads to object storage (e.g. Cloudinary/S3) or a mounted volume, otherwise images disappear on redeploy.
- Back up your MongoDB database (Atlas automated backups or scheduled `mongodump`).

## Security notes

- **Passwords** are hashed with bcrypt; plaintext passwords are never stored or returned.
- **Auth** uses signed JWTs; admin endpoints check the `admin` role on the server for every request — hiding links in the UI is never the only protection.
- **Secrets** (`JWT_SECRET`, `PAYSTACK_SECRET_KEY`, database credentials) live only in `.env` / host environment settings. The Paystack secret key must never appear in frontend or admin JavaScript.
- **Payments** are verified server-side against Paystack before any order is marked paid; amounts and references are checked against the stored order.
- **Input** is validated and sanitised on the backend; sensitive endpoints (login, registration, password reset, payments) are rate-limited.
- **Before going live:** change the seeded admin password, remove sample accounts/data, enable HTTPS, tighten the Atlas IP access list, and review CORS settings if you ever serve the frontend from a different origin.
- Keep dependencies updated (`npm audit`, `npm update`) and review logs for failed logins and payment verification failures.

## Rebranding

"ShopNaija" is a placeholder. To make the store yours:

1. **Name/logo:** search the project for `ShopNaija` and replace it with your brand name (storefront header/footer, page titles, admin sidebar/login, emails, README).
2. **Colours:** update the CSS variables in `frontend/css/style.css` (storefront) and `admin/css/admin.css` (`--admin-brand`, `--admin-accent`, etc.).
3. **Contact/socials:** update the footer contact details and social links in the frontend pages.
4. **Sample data:** edit the seed data (products, categories, coupons, testimonials) or delete it after seeding and add your real catalogue in the admin dashboard.
5. **Domain/email:** point your domain at the deployment and update `CLIENT_URL` plus any email sender settings.

## Troubleshooting

| Problem | Likely cause & fix |
|---|---|
| `npm start` fails with a MongoDB connection error | `MONGODB_URI` is missing/wrong, the Atlas user/password is incorrect, or your IP isn't on the Atlas access list. Test the same URI with MongoDB Compass. |
| Site loads but products are empty | You haven't seeded yet — run `npm run seed`, or add products in the admin dashboard. |
| Admin login says "not an administrator" | You're signing in with a customer account. Use the seeded admin account (see [Default admin account](#default-admin-account)) or promote a user to `role: "admin"` in the database. |
| Login works locally but not after deploy | `JWT_SECRET` differs between environments, or the frontend is calling a different origin. Keep API and pages on the same origin, or configure CORS + absolute API base URLs. |
| Paystack checkout doesn't open / payment not marked paid | Check both keys are from the same mode (test vs live), the secret key is set on the backend, `CLIENT_URL` matches your real URL, and look at server logs for the verification response. Never mark orders paid from the frontend alone. |
| Image uploads fail or disappear after redeploy | Upload folder isn't writable, or the host disk is ephemeral — use a persistent volume or object storage (see Deployment notes). |
| Port already in use | Another process is on `PORT`. Change `PORT` in `.env` or stop the other process. |
| Password reset emails don't arrive | Mail settings aren't configured for your environment; check the backend mail configuration and spam folder. In development, reset links may be logged to the server console instead. |

## Licence

Placeholder — replace with your chosen licence before distributing or selling this project
(e.g. "© [Year] [Your Name/Company]. All rights reserved." for a private client project,
or an open-source licence such as MIT if you intend to share the code).
