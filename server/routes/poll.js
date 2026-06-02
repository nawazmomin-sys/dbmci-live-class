const express = require('express');
const router = express.Router();
const Poll = require('../models/Poll');

// Get active poll for a class
router.get('/:classId/active', async (req, res) => {
  try {
    const activePoll = await Poll.findOne({ classId: req.params.classId, status: 'active' });
    res.json(activePoll);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create and launch poll
router.post('/', async (req, res) => {
  try {
    const { classId, question, options } = req.body;
    
    // End any existing active polls for this class
    await Poll.updateMany({ classId, status: 'active' }, { status: 'ended' });

    const newPoll = new Poll({
      classId,
      question,
      options: options.map(opt => ({ text: opt, votes: 0 })),
      status: 'active'
    });
    await newPoll.save();

    const io = req.app.get('io');
    io.to(classId).emit('poll_launched', newPoll);

    res.json(newPoll);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// End poll
router.put('/:pollId/end', async (req, res) => {
  try {
    const updatedPoll = await Poll.findByIdAndUpdate(
      req.params.pollId,
      { status: 'ended' },
      { new: true }
    );

    const io = req.app.get('io');
    io.to(updatedPoll.classId.toString()).emit('poll_ended', updatedPoll);

    res.json(updatedPoll);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Simulate student voting
router.post('/:pollId/vote', async (req, res) => {
  try {
    const { optionIndex } = req.body;
    const poll = await Poll.findById(req.params.pollId);
    if (!poll || poll.status !== 'active') return res.status(400).json({ error: 'Poll not active' });

    poll.options[optionIndex].votes += 1;
    await poll.save();

    const io = req.app.get('io');
    io.to(poll.classId.toString()).emit('poll_updated', poll);

    res.json(poll);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
