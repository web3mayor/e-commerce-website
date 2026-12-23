'use strict';

const express = require('express');
const { protect } = require('../middleware/auth');
const ctrl = require('../controllers/orderController');

const router = express.Router();

router.use(protect);
router.post('/', ctrl.createOrder);
router.get('/my', ctrl.getMyOrders);
router.get('/:id', ctrl.getOrderById);

module.exports = router;
