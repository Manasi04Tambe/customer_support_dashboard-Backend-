const Message = require('../models/Message');
const Chat = require('../models/Chat');
const Customer = require('../models/Customer');

// @route   GET /api/chat/conversations
// @desc    Get all conversations (shared across all users)
// @access  Private
exports.getConversations = async (req, res) => {
  try {
    const userId = req.user.userId;
    
    // Get all chats (shared across users)
    const conversations = await Chat.find()
      .populate('customerId', 'name email mobile city status')
      .sort({ lastMessageTime: -1 })
      .lean();
    
    // Filter conversations to only show customers that belong to this user
    const userCustomers = await Customer.find({ userId }).select('_id');
    const userCustomerIds = userCustomers.map(c => c._id.toString());
    
    const filteredConversations = conversations.filter(conv => 
      userCustomerIds.includes(conv.customerId._id.toString())
    );
    
    // Calculate unread count for each conversation
    for (let conv of filteredConversations) {
      const unreadMessages = await Message.countDocuments({
        senderId: conv.customerId._id,
        receiverId: userId,
        senderType: 'Customer',
        receiverType: 'User',
        read: false
      });
      conv.unreadCount = unreadMessages || 0;
    }

    res.json({
      success: true,
      data: filteredConversations
    });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching conversations'
    });
  }
};

// @route   GET /api/chat/messages/:customerId
// @desc    Get messages between user and customer
// @access  Private
exports.getMessages = async (req, res) => {
  try {
    const userId = req.user.userId;
    const customerId = req.params.customerId;

    // Verify customer belongs to this user
    const customer = await Customer.findOne({ _id: customerId, userId });
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    const messages = await Message.find({
      $or: [
        { senderId: userId, receiverId: customerId },
        { senderId: customerId, receiverId: userId }
      ]
    })
    .sort({ createdAt: 1 })
    .limit(100);

    // Mark messages as read (only customer messages to user)
    await Message.updateMany(
      {
        senderId: customerId,
        receiverId: userId,
        senderType: 'Customer',
        receiverType: 'User',
        read: false
      },
      { read: true }
    );

    // Update chat unread count to 0
    const chat = await Chat.findOne({ customerId });
    if (chat) {
      chat.unreadCount = 0;
      chat.lastReadByUser = new Date();
      await chat.save();
    }

    res.json({
      success: true,
      data: messages
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching messages'
    });
  }
};

// @route   POST /api/chat/start/:customerId
// @desc    Start a new conversation
// @access  Private
exports.startConversation = async (req, res) => {
  try {
    const userId = req.user.userId;
    const customerId = req.params.customerId;

    // Check if customer exists and belongs to this user
    const customer = await Customer.findOne({ _id: customerId, userId });
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    // Check if chat already exists (shared across users)
    let chat = await Chat.findOne({ customerId });
    
    if (!chat) {
      chat = new Chat({
        customerId
      });
      await chat.save();
    }

    await chat.populate('customerId', 'name email mobile city status');

    res.json({
      success: true,
      data: chat
    });
  } catch (error) {
    console.error('Start conversation error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while starting conversation'
    });
  }
};

