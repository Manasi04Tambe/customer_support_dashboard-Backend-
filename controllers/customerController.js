const Customer = require('../models/Customer');

// @route   GET /api/customers
// @desc    Get all customers for the logged-in user
// @access  Private
exports.getCustomers = async (req, res) => {
  try {
    const userId = req.user.userId;
    const customers = await Customer.find({ userId }).sort({ createdAt: -1 });
    res.json({
      success: true,
      count: customers.length,
      data: customers
    });
  } catch (error) {
    console.error('Get customers error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching customers'
    });
  }
};

// @route   GET /api/customers/:id
// @desc    Get single customer (only if belongs to logged-in user)
// @access  Private
exports.getCustomer = async (req, res) => {
  try {
    const userId = req.user.userId;
    const customer = await Customer.findOne({ _id: req.params.id, userId });
    
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    res.json({
      success: true,
      data: customer
    });
  } catch (error) {
    console.error('Get customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching customer'
    });
  }
};

// @route   POST /api/customers
// @desc    Create new customer for the logged-in user
// @access  Private
exports.createCustomer = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { name, email, mobile, city, status } = req.body;

    // Validation
    if (!name || !email || !mobile || !city) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, mobile, and city'
      });
    }

    // Check if customer with email already exists for this user
    const existingCustomer = await Customer.findOne({ 
      userId, 
      email: email.toLowerCase() 
    });
    if (existingCustomer) {
      return res.status(400).json({
        success: false,
        message: 'Customer with this email already exists'
      });
    }

    const customer = new Customer({
      userId,
      name: name.trim(),
      email: email.toLowerCase().trim(),
      mobile: mobile.trim(),
      city: city.trim(),
      status: status || 'Active'
    });

    await customer.save();

    res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      data: customer
    });
  } catch (error) {
    console.error('Create customer error:', error);
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Customer with this email already exists'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error while creating customer'
    });
  }
};

// @route   PUT /api/customers/:id
// @desc    Update customer (only if belongs to logged-in user)
// @access  Private
exports.updateCustomer = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { name, email, mobile, city, status } = req.body;

    // Validation
    if (!name || !email || !mobile || !city) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, mobile, and city'
      });
    }

    // Check if customer exists and belongs to user
    const customer = await Customer.findOne({ _id: req.params.id, userId });
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    // Check if email is being changed and if it already exists for this user
    if (customer.email !== email.toLowerCase()) {
      const existingCustomer = await Customer.findOne({ 
        userId, 
        email: email.toLowerCase(),
        _id: { $ne: req.params.id }
      });
      if (existingCustomer) {
        return res.status(400).json({
          success: false,
          message: 'Customer with this email already exists'
        });
      }
    }

    const updatedCustomer = await Customer.findOneAndUpdate(
      { _id: req.params.id, userId },
      {
        name: name.trim(),
        email: email.toLowerCase().trim(),
        mobile: mobile.trim(),
        city: city.trim(),
        status: status || customer.status
      },
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      message: 'Customer updated successfully',
      data: updatedCustomer
    });
  } catch (error) {
    console.error('Update customer error:', error);
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Customer with this email already exists'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error while updating customer'
    });
  }
};

// @route   DELETE /api/customers/:id
// @desc    Delete customer (only if belongs to logged-in user)
// @access  Private
exports.deleteCustomer = async (req, res) => {
  try {
    const userId = req.user.userId;
    const customer = await Customer.findOne({ _id: req.params.id, userId });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    await Customer.findOneAndDelete({ _id: req.params.id, userId });

    res.json({
      success: true,
      message: 'Customer deleted successfully'
    });
  } catch (error) {
    console.error('Delete customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting customer'
    });
  }
};

