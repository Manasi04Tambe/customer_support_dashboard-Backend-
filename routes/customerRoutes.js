const express = require('express');
const router = express.Router();
const {
  getCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  deleteCustomer
} = require('../controllers/customerController');
const auth = require('../middleware/auth');

// All routes require authentication
router.use(auth);

// @route   GET /api/customers
// @desc    Get all customers
// @access  Private
router.get('/', getCustomers);

// @route   GET /api/customers/:id
// @desc    Get single customer
// @access  Private
router.get('/:id', getCustomer);

// @route   POST /api/customers
// @desc    Create new customer
// @access  Private
router.post('/', createCustomer);

// @route   PUT /api/customers/:id
// @desc    Update customer
// @access  Private
router.put('/:id', updateCustomer);

// @route   DELETE /api/customers/:id
// @desc    Delete customer
// @access  Private
router.delete('/:id', deleteCustomer);

module.exports = router;

