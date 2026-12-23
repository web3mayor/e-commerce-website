'use strict';

const crypto = require('crypto');
const User = require('../models/User');
const { signToken } = require('../middleware/auth');
const { httpError, asyncHandler } = require('../utils/helpers');
const { sendEmail } = require('../utils/email');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateCredentials({ name, email, password }, { requireName = false } = {}) {
  if (requireName && (!name || !String(name).trim())) {
    throw httpError(400, 'Name is required.');
  }
  if (!email || !EMAIL_RE.test(String(email).trim())) {
    throw httpError(400, 'A valid email address is required.');
  }
  if (!password || String(password).length < 6) {
    throw httpError(400, 'Password must be at least 6 characters.');
  }
}

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  validateCredentials({ name, email, password }, { requireName: true });

  const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (existing) throw httpError(409, 'An account with that email already exists. Please log in.');

  const user = await User.create({
    name: String(name).trim(),
    email: String(email).toLowerCase().trim(),
    password,
    role: 'customer',
  });

  res.status(201).json({ token: signToken(user._id), user: user.toPublicJSON() });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw httpError(400, 'Email and password are required.');

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
  if (!user || !(await user.matchPassword(password))) {
    throw httpError(401, 'Invalid email or password.');
  }
  res.json({ token: signToken(user._id), user: user.toPublicJSON() });
});

// GET /api/auth/me
const getMe = asyncHandler(async (req, res) => {
  res.json({ user: req.user.toPublicJSON() });
});

// PUT /api/auth/profile
const updateProfile = asyncHandler(async (req, res) => {
  const { name, email, phone } = req.body || {};
  const user = req.user;

  if (name !== undefined) {
    if (!String(name).trim()) throw httpError(400, 'Name cannot be empty.');
    user.name = String(name).trim();
  }
  if (email !== undefined) {
    const nextEmail = String(email).toLowerCase().trim();
    if (!EMAIL_RE.test(nextEmail)) throw httpError(400, 'A valid email address is required.');
    if (nextEmail !== user.email) {
      const taken = await User.findOne({ email: nextEmail, _id: { $ne: user._id } });
      if (taken) throw httpError(409, 'That email is already in use by another account.');
      user.email = nextEmail;
    }
  }
  if (phone !== undefined) user.phone = String(phone).trim();

  await user.save();
  res.json({ user: user.toPublicJSON() });
});

// POST /api/auth/forgot-password
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body || {};
  if (!email || !EMAIL_RE.test(String(email).trim())) {
    throw httpError(400, 'A valid email address is required.');
  }

  const user = await User.findOne({ email: String(email).toLowerCase().trim() });
  // Always respond generically so accounts cannot be enumerated.
  const response = {
    message: 'If an account exists for that email, password reset instructions have been sent.',
  };
  if (!user) return res.json(response);

  const resetToken = crypto.randomBytes(32).toString('hex');
  user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  user.resetPasswordExpire = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  await user.save({ validateBeforeSave: false });

  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5000').replace(/\/$/, '');
  const resetUrl = `${clientUrl}/login.html?resetToken=${resetToken}`;
  try {
    await sendEmail({
      to: user.email,
      subject: 'Password reset request',
      text:
        `Hello ${user.name},\n\n` +
        `You requested a password reset. Use this link within 1 hour:\n${resetUrl}\n\n` +
        'If you did not request this, please ignore this email.',
    });
  } catch (err) {
    console.error(`Failed to send reset email: ${err.message}`);
  }

  // Development convenience only — never expose tokens in production.
  if (process.env.NODE_ENV !== 'production') response.resetToken = resetToken;
  return res.json(response);
});

// POST /api/auth/reset-password
const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body || {};
  if (!token) throw httpError(400, 'Reset token is required.');
  if (!password || String(password).length < 6) {
    throw httpError(400, 'Password must be at least 6 characters.');
  }

  const hashed = crypto.createHash('sha256').update(String(token)).digest('hex');
  const user = await User.findOne({
    resetPasswordToken: hashed,
    resetPasswordExpire: { $gt: new Date() },
  }).select('+resetPasswordToken +resetPasswordExpire');

  if (!user) throw httpError(400, 'Reset token is invalid or has expired. Request a new one.');

  user.password = password; // hashed by the model's pre-save hook
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  res.json({ message: 'Password reset successful. Please log in with your new password.' });
});

function validateAddress(body) {
  const required = ['fullName', 'phone', 'address', 'city', 'state'];
  for (const field of required) {
    if (!body || !String(body[field] || '').trim()) {
      throw httpError(400, `Address field "${field}" is required.`);
    }
  }
  return {
    label: String(body.label || 'Home').trim(),
    fullName: String(body.fullName).trim(),
    phone: String(body.phone).trim(),
    address: String(body.address).trim(),
    city: String(body.city).trim(),
    state: String(body.state).trim(),
    country: String(body.country || 'Nigeria').trim(),
    postalCode: String(body.postalCode || '').trim(),
    isDefault: body.isDefault === true,
  };
}

// GET /api/auth/addresses
const getAddresses = asyncHandler(async (req, res) => {
  res.json({ addresses: req.user.addresses || [] });
});

// POST /api/auth/addresses
const addAddress = asyncHandler(async (req, res) => {
  const address = validateAddress(req.body || {});
  const user = req.user;
  if (address.isDefault) user.addresses.forEach((a) => { a.isDefault = false; });
  if (user.addresses.length === 0) address.isDefault = true;
  user.addresses.push(address);
  await user.save();
  res.status(201).json({ addresses: user.addresses });
});

// DELETE /api/auth/addresses/:id
const deleteAddress = asyncHandler(async (req, res) => {
  const user = req.user;
  const before = user.addresses.length;
  user.addresses = user.addresses.filter((a) => a._id.toString() !== req.params.id);
  if (user.addresses.length === before) throw httpError(404, 'Address not found.');
  await user.save();
  res.json({ addresses: user.addresses });
});

module.exports = {
  register,
  login,
  getMe,
  updateProfile,
  forgotPassword,
  resetPassword,
  getAddresses,
  addAddress,
  deleteAddress,
};
