const mongoose = require('mongoose');

const chatSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  lastMessage: {
    type: String,
    default: ''
  },
  lastMessageTime: {
    type: Date,
    default: Date.now
  },
  unreadCount: {
    type: Number,
    default: 0
  },
  lastReadByUser: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Ensure one chat per customer
chatSchema.index({ customerId: 1 }, { unique: true });

module.exports = mongoose.model('Chat', chatSchema);

