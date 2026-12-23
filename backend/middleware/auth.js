'use strict';

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { httpError, asyncHandler } = require('../utils/helpers');

/** Sign a JWT for a user id. */
function signToken(userId) {
  if (!process.env.JWT_SECRET) {
    throw httpError(500, 'Server authentication is not configured (JWT_SECRET missing).');
  }
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

/** Require a valid Bearer token; attaches req.user. */
const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    throw httpError(401, 'Not authorised. Please log in.');
  }
  const token = header.slice('Bearer '.length).trim();
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    throw httpError(401, 'Session expired or invalid. Please log in again.');
  }
  const user = await User.findById(decoded.id);
  if (!user) throw httpError(401, 'Account no longer exists. Please log in again.');
  req.user = user;
  next();
});

/** Require one of the given roles (use after `protect`). */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(httpError(403, 'You do not have permission to perform this action.'));
    }
    return next();
  };
}

module.exports = { signToken, protect, authorize };
