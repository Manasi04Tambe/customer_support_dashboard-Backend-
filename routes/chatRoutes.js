const express = require('express');
const router = express.Router();
const {
  getConversations,
  getMessages,
  startConversation
} = require('../controllers/chatController');
const {
  uploadFile,
  handleFileUpload
} = require('../controllers/uploadController');
const auth = require('../middleware/auth');

// All routes require authentication
router.use(auth);

router.get('/conversations', getConversations);
router.get('/messages/:customerId', getMessages);
router.post('/start/:customerId', startConversation);
router.post('/upload', uploadFile, handleFileUpload);

module.exports = router;

