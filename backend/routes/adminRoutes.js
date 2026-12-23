'use strict';

const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { uploadProductImage } = require('../middleware/upload');
const ctrl = require('../controllers/adminController');

const router = express.Router();

// Every admin route requires a logged-in administrator.
router.use(protect, authorize('admin'));

router.get('/stats', ctrl.getStats);

router.post('/products/upload-image', uploadProductImage, ctrl.uploadProductImage);
router.post('/products', ctrl.createProduct);
router.put('/products/:id', ctrl.updateProduct);
router.delete('/products/:id', ctrl.deleteProduct);

router.post('/categories', ctrl.createCategory);
router.put('/categories/:id', ctrl.updateCategory);
router.delete('/categories/:id', ctrl.deleteCategory);

router.get('/orders', ctrl.getAdminOrders);
router.put('/orders/:id/status', ctrl.updateOrderStatus);

router.get('/customers', ctrl.getCustomers);

router.get('/coupons', ctrl.getCoupons);
router.post('/coupons', ctrl.createCoupon);
router.put('/coupons/:id', ctrl.updateCoupon);
router.delete('/coupons/:id', ctrl.deleteCoupon);

module.exports = router;
