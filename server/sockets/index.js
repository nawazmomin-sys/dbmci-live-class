let Message;
try { Message = require('../models/Message'); } catch (_) {}

const memoryMessages = [];

async function saveMessage(classId, senderName, content) {
  if (Message) {
    try {
      const msg = new Message({ classId, senderName, content });
      await msg.save();
      return msg;
    } catch (_) {}
  }
  const msg = { _id: Date.now().toString(), classId, senderName, content, createdAt: new Date() };
  memoryMessages.push(msg);
  return msg;
}

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);

    socket.on('join_class', (classId) => {
      socket.join(classId);
      console.log(`Socket ${socket.id} joined class ${classId}`);
    });

    // Chat message — save text to DB, relay media as-is (base64)
    socket.on('send_message', async (data) => {
      try {
        const { classId, senderName, content, media } = data;
        const saved = await saveMessage(classId, senderName, content || '');
        // Include media payload in broadcast (not persisted to DB)
        io.to(classId).emit('receive_message', { ...saved, media: media || null });
      } catch (err) {
        console.error('Error handling message:', err);
      }
    });

    // Admin deletes a message — relay all identifiers so student can match
    socket.on('message_deleted', ({ classId, messageId, senderName, content }) => {
      socket.to(classId).emit('message_deleted', { messageId, senderName, content });
    });

    // Admin broadcasts live viewer count
    socket.on('viewer_count', ({ classId, count }) => {
      socket.to(classId).emit('viewer_count', { count });
    });

    // Admin toggles chat lock
    socket.on('chat_lock', ({ classId, locked }) => {
      socket.to(classId).emit('chat_lock_changed', { locked });
    });

    // Admin launches quiz
    socket.on('quiz_launch', ({ classId, quiz }) => {
      socket.to(classId).emit('quiz_launched', quiz);
    });

    // Live vote update as admin simulation runs
    socket.on('quiz_vote_update', ({ classId, quizId, voteCounts }) => {
      socket.to(classId).emit('quiz_vote_update', { quizId, voteCounts });
    });

    // Admin ends quiz — relay correct answer so students see their result
    socket.on('quiz_end', ({ classId, correctAnswer }) => {
      socket.to(classId).emit('quiz_ended', { correctAnswer });
    });

    socket.on('disconnect', () => {
      console.log(`Client disconnected: ${socket.id}`);
    });
  });
};
