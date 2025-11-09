const express = require('express');
const router = express.Router();
const {
  getOverview,
  getMessagesPerCustomer,
  getMessagesOverTime
} = require('../controllers/analyticsController');
const auth = require('../middleware/auth');

// All routes require authentication
router.use(auth);

// @route   GET /api/analytics/overview
// @desc    Get analytics overview
// @access  Private
router.get('/overview', getOverview);

// @route   GET /api/analytics/messages-per-customer
// @desc    Get messages per customer
// @access  Private
router.get('/messages-per-customer', getMessagesPerCustomer);

// @route   GET /api/analytics/messages-over-time
// @desc    Get messages over time
// @access  Private
router.get('/messages-over-time', getMessagesOverTime);

module.exports = router;

