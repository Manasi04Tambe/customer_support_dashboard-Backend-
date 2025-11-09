const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const connectDB = require('./config/db');
const Message = require('./models/Message');
const Chat = require('./models/Chat');
require('dotenv').config();

const app = express();
const server = http.createServer(app);

// Socket.io setup with CORS
const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files
app.use('/uploads', express.static('uploads'));

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/customers', require('./routes/customerRoutes'));
app.use('/api/chat', require('./routes/chatRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ message: 'Server is running' });
});

// Connect to MongoDB
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/customersupport';
connectDB(MONGO_URI);

// Socket.io authentication middleware
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  
  if (!token) {
    return next(new Error('Authentication error'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key-change-in-production');
    socket.userId = decoded.userId;
    socket.userType = 'User'; // Admin/User
    next();
  } catch (err) {
    next(new Error('Authentication error'));
  }
});

// Store online users and typing status
const onlineUsers = new Map(); // userId -> socketId
const onlineCustomers = new Map(); // customerId -> Set of userIds (for future customer connections)
const typingUsers = new Map(); // userId -> { customerId, timestamp }
const customerTyping = new Map(); // customerId -> { userId, timestamp }

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`User connected: ${socket.userId}`);

  // Add user to online list
  onlineUsers.set(socket.userId, socket.id);
  io.emit('user-online', { userId: socket.userId });

  // Join user's personal room
  socket.join(`user-${socket.userId}`);

  // Handle joining a chat room
  socket.on('join-chat', async ({ customerId }) => {
    const roomId = `chat-${socket.userId}-${customerId}`;
    socket.join(roomId);
    console.log(`User ${socket.userId} joined chat with customer ${customerId}`);
    
    // For demo purposes, mark customer as online when admin joins chat
    // In production, this would be set when customer actually connects
    if (!onlineCustomers.has(customerId)) {
      onlineCustomers.set(customerId, new Set());
    }
    onlineCustomers.get(customerId).add(socket.userId);
    // Emit to the socket that joined (admin) and broadcast to room
    socket.emit('customer-online', { customerId });
    io.emit('customer-online', { customerId });
  });

  // Handle leaving a chat room
  socket.on('leave-chat', ({ customerId }) => {
    const roomId = `chat-${socket.userId}-${customerId}`;
    socket.leave(roomId);
    
    // Remove customer online status if no one is in the chat
    if (onlineCustomers.has(customerId)) {
      onlineCustomers.get(customerId).delete(socket.userId);
      if (onlineCustomers.get(customerId).size === 0) {
        socket.to(roomId).emit('customer-offline', { customerId });
      }
    }
  });

  // Handle sending a message
  socket.on('send-message', async ({ customerId, message, fileUrl, fileName, fileType }) => {
    try {
      // Save message to database
      const newMessage = new Message({
        senderId: socket.userId,
        senderType: 'User',
        receiverId: customerId,
        receiverType: 'Customer',
        message: message ? message.trim() : '',
        fileUrl: fileUrl || null,
        fileName: fileName || null,
        fileType: fileType || null
      });

      await newMessage.save();

      // Update or create chat (shared across users)
      let chat = await Chat.findOne({ customerId });
      if (!chat) {
        chat = new Chat({
          customerId
        });
      }
      chat.lastMessage = message ? message.trim() : (fileName || 'File');
      chat.lastMessageTime = new Date();
      // Increment unread count for customer (they haven't read it yet)
      if (chat.unreadCount === undefined) chat.unreadCount = 0;
      await chat.save();

      // Emit message to the chat room
      const roomId = `chat-${socket.userId}-${customerId}`;
      const messageData = {
        _id: newMessage._id,
        senderId: socket.userId,
        senderType: 'User',
        receiverId: customerId,
        receiverType: 'Customer',
        message: message ? message.trim() : '',
        fileUrl: newMessage.fileUrl || null,
        fileName: newMessage.fileName || null,
        fileType: newMessage.fileType || null,
        read: false,
        createdAt: newMessage.createdAt
      };
      io.to(roomId).emit('receive-message', messageData);
      
      // Emit conversation update
      io.emit('conversation-updated', { userId: socket.userId, customerId });

      // Also emit to customer if they're online (for future customer app)
      io.to(`customer-${customerId}`).emit('receive-message', messageData);
    } catch (error) {
      console.error('Error sending message:', error);
      socket.emit('message-error', { error: 'Failed to send message' });
    }
  });

  // Handle typing indicator (when admin is typing)
  socket.on('typing-start', ({ customerId }) => {
    typingUsers.set(socket.userId, { customerId, timestamp: Date.now() });
    const roomId = `chat-${socket.userId}-${customerId}`;
    // Emit to customer that admin is typing
    socket.to(roomId).emit('admin-typing', { customerId, isTyping: true });
    // Also emit to admin's own room for UI update
    socket.emit('typing-status', { customerId, isTyping: true, who: 'admin' });
  });

  socket.on('typing-stop', ({ customerId }) => {
    typingUsers.delete(socket.userId);
    const roomId = `chat-${socket.userId}-${customerId}`;
    // Emit to customer that admin stopped typing
    socket.to(roomId).emit('admin-typing', { customerId, isTyping: false });
    // Also emit to admin's own room for UI update
    socket.emit('typing-status', { customerId, isTyping: false, who: 'admin' });
  });

  // Handle customer typing (for when customer app connects)
  socket.on('customer-typing-start', ({ customerId }) => {
    customerTyping.set(customerId, { userId: socket.userId, timestamp: Date.now() });
    const roomId = `chat-${socket.userId}-${customerId}`;
    io.to(roomId).emit('customer-typing', { customerId, isTyping: true });
  });

  socket.on('customer-typing-stop', ({ customerId }) => {
    customerTyping.delete(customerId);
    const roomId = `chat-${socket.userId}-${customerId}`;
    io.to(roomId).emit('customer-typing', { customerId, isTyping: false });
  });

  // Simulate customer typing for testing
  socket.on('simulate-customer-typing', ({ customerId }) => {
    const roomId = `chat-${socket.userId}-${customerId}`;
    io.to(roomId).emit('customer-typing', { customerId, isTyping: true });
  });

  socket.on('simulate-customer-typing-stop', ({ customerId }) => {
    const roomId = `chat-${socket.userId}-${customerId}`;
    io.to(roomId).emit('customer-typing', { customerId, isTyping: false });
  });

  // Handle when customer sends a message (for testing - simulate customer message)
  socket.on('simulate-customer-message', async ({ customerId, message }) => {
    try {
      const newMessage = new Message({
        senderId: customerId,
        senderType: 'Customer',
        receiverId: socket.userId,
        receiverType: 'User',
        message: message.trim()
      });
      await newMessage.save();

      // Update chat (shared across users)
      let chat = await Chat.findOne({ customerId });
      if (!chat) {
        chat = new Chat({
          customerId
        });
      }
      chat.lastMessage = message.trim();
      chat.lastMessageTime = new Date();
      chat.unreadCount = (chat.unreadCount || 0) + 1;
      await chat.save();

      const roomId = `chat-${socket.userId}-${customerId}`;
      const messageData = {
        _id: newMessage._id,
        senderId: customerId,
        senderType: 'Customer',
        receiverId: socket.userId,
        receiverType: 'User',
        message: message.trim(),
        read: false,
        createdAt: newMessage.createdAt
      };
      
      io.to(roomId).emit('receive-message', messageData);
      io.emit('conversation-updated', { userId: socket.userId, customerId, unreadCount: chat.unreadCount });
    } catch (error) {
      console.error('Error simulating customer message:', error);
    }
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.userId}`);
    onlineUsers.delete(socket.userId);
    typingUsers.delete(socket.userId);
    
    // Remove from customer online lists
    onlineCustomers.forEach((userSet, customerId) => {
      userSet.delete(socket.userId);
      if (userSet.size === 0) {
        onlineCustomers.delete(customerId);
        io.emit('customer-offline', { customerId });
      }
    });
    
    io.emit('user-offline', { userId: socket.userId });
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Socket.io server ready`);
});

