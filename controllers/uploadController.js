const upload = require('../middleware/upload');
const Message = require('../models/Message');
const Chat = require('../models/Chat');
const path = require('path');

// Single file upload
exports.uploadFile = upload.single('file');

// @route   POST /api/chat/upload
// @desc    Upload file and create message
// @access  Private
exports.handleFileUpload = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded'
      });
    }

    const userId = req.user.userId;
    const { customerId, message } = req.body;

    if (!customerId) {
      return res.status(400).json({
        success: false,
        message: 'Customer ID is required'
      });
    }

    // Determine file type
    const ext = path.extname(req.file.originalname).toLowerCase();
    let fileType = 'other';
    if (['.jpg', '.jpeg', '.png', '.gif'].includes(ext)) {
      fileType = 'image';
    } else if (ext === '.pdf') {
      fileType = 'pdf';
    } else if (['.doc', '.docx'].includes(ext)) {
      fileType = 'doc';
    }

    // Create file URL
    const fileUrl = `/uploads/${req.file.filename}`;

    // Save message to database
    const newMessage = new Message({
      senderId: userId,
      senderType: 'User',
      receiverId: customerId,
      receiverType: 'Customer',
      message: message || '',
      fileUrl: fileUrl,
      fileName: req.file.originalname,
      fileType: fileType
    });

    await newMessage.save();

    // Update or create chat (shared across users)
    let chat = await Chat.findOne({ customerId });
    if (!chat) {
      chat = new Chat({
        customerId
      });
    }
    chat.lastMessage = req.file.originalname;
    chat.lastMessageTime = new Date();
    if (chat.unreadCount === undefined) chat.unreadCount = 0;
    await chat.save();

    res.json({
      success: true,
      message: 'File uploaded successfully',
      data: {
        _id: newMessage._id,
        senderId: userId,
        senderType: 'User',
        receiverId: customerId,
        receiverType: 'Customer',
        message: message || '',
        fileUrl: fileUrl,
        fileName: req.file.originalname,
        fileType: fileType,
        read: false,
        createdAt: newMessage.createdAt
      }
    });
  } catch (error) {
    console.error('File upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while uploading file'
    });
  }
};

