const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Chat = require('../models/Chat');
const Message = require('../models/Message');

// @route   GET /api/analytics/overview
// @desc    Get analytics overview (total customers, active chats today) for logged-in user
// @access  Private
exports.getOverview = async (req, res) => {
  try {
    const userId = req.user.userId;

    // Total customers for this user
    const totalCustomers = await Customer.countDocuments({ userId });

    // Active chats today (chats that have been updated today) for this user
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    // Get user's customer IDs
    const userCustomers = await Customer.find({ userId }).select('_id');
    const userCustomerIds = userCustomers.map(c => c._id);

    const activeChatsToday = await Chat.countDocuments({
      customerId: { $in: userCustomerIds },
      updatedAt: {
        $gte: startOfToday,
        $lte: endOfToday
      }
    });

    // Total messages today for this user
    const messagesToday = await Message.countDocuments({
      $or: [
        { senderId: userId, senderType: 'User' },
        { receiverId: userId, receiverType: 'User' }
      ],
      createdAt: {
        $gte: startOfToday,
        $lte: endOfToday
      }
    });

    res.json({
      totalCustomers,
      activeChatsToday,
      messagesToday
    });
  } catch (error) {
    console.error('Error fetching analytics overview:', error);
    res.status(500).json({ msg: 'Server error' });
  }
};

// @route   GET /api/analytics/messages-per-customer
// @desc    Get messages per customer for chart (for logged-in user)
// @access  Private
exports.getMessagesPerCustomer = async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.userId);

    // Get all customer IDs for this user
    const userCustomers = await Customer.find({ userId }).select('_id name');
    
    if (userCustomers.length === 0) {
      return res.json([]);
    }

    const customerIds = userCustomers.map(c => new mongoose.Types.ObjectId(c._id));
    const customerMap = new Map(userCustomers.map(c => [c._id.toString(), c.name]));

    // Aggregate messages per customer for this user
    const messagesPerCustomer = await Message.aggregate([
      {
        $match: {
          $or: [
            { senderId: userId, senderType: 'User', receiverId: { $in: customerIds } },
            { receiverId: userId, receiverType: 'User', senderId: { $in: customerIds } }
          ]
        }
      },
      {
        $group: {
          _id: {
            $cond: [
              { $eq: ['$senderType', 'Customer'] },
              '$senderId',
              '$receiverId'
            ]
          },
          messageCount: { $sum: 1 }
        }
      },
      {
        $project: {
          customerId: { $toString: '$_id' },
          messageCount: 1,
          _id: 0
        }
      },
      {
        $sort: { messageCount: -1 }
      },
      {
        $limit: 10 // Top 10 customers by message count
      }
    ]);

    // Map customer names from the customerMap
    const result = messagesPerCustomer.map(item => ({
      customerId: item.customerId,
      customerName: customerMap.get(item.customerId) || 'Unknown',
      messageCount: item.messageCount
    }));

    res.json(result);
  } catch (error) {
    console.error('Error fetching messages per customer:', error);
    res.status(500).json({ msg: 'Server error' });
  }
};

// @route   GET /api/analytics/messages-over-time
// @desc    Get messages over time (last 7 days) for logged-in user
// @access  Private
exports.getMessagesOverTime = async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const userId = new mongoose.Types.ObjectId(req.user.userId);
    const days = 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    const messagesOverTime = await Message.aggregate([
      {
        $match: {
          $or: [
            { senderId: userId, senderType: 'User' },
            { receiverId: userId, receiverType: 'User' }
          ],
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt'
            }
          },
          messageCount: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      },
      {
        $project: {
          date: '$_id',
          messageCount: 1,
          _id: 0
        }
      }
    ]);

    res.json(messagesOverTime);
  } catch (error) {
    console.error('Error fetching messages over time:', error);
    res.status(500).json({ msg: 'Server error' });
  }
};

