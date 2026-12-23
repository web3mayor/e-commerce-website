'use strict';

const express = require('express');
const { protect } = require('../middleware/auth');
const ctrl = require('../controllers/productController');

const router = express.Router();

router.get('/', ctrl.getProducts);
router.get('/:id/related', ctrl.getRelatedProducts);
router.get('/:id', ctrl.getProduct);
router.post('/:id/reviews', protect, ctrl.createReview);

module.exports = router;
