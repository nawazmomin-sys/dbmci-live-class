const express = require('express');
const router = express.Router();
const Message = require('../models/Message');

// Get chat history for a class
router.get('/:classId', async (req, res) => {
  try {
    const messages = await Message.find({ classId: req.params.classId }).sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Note: Posting messages is handled primarily via Socket.IO for real-time. 
// We can expose an endpoint just in case, but socket.io is the main entry.

module.exports = router;
