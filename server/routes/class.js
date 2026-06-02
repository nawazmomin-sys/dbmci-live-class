const express = require('express');
const router = express.Router();
const Class = require('../models/Class');

// Get active class for a faculty
router.get('/:facultyId/active', async (req, res) => {
  try {
    const activeClass = await Class.findOne({ 
      facultyId: req.params.facultyId, 
      status: { $in: ['scheduled', 'live'] } 
    }).sort({ createdAt: -1 });
    
    res.json(activeClass);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create or Start a class
router.post('/', async (req, res) => {
  try {
    const { facultyId, title } = req.body;
    const newClass = new Class({
      facultyId,
      title,
      status: 'live',
      startedAt: new Date()
    });
    await newClass.save();
    
    const io = req.app.get('io');
    io.emit('class_started', newClass);
    
    res.json(newClass);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// End a class
router.put('/:classId/end', async (req, res) => {
  try {
    const updatedClass = await Class.findByIdAndUpdate(
      req.params.classId,
      { status: 'ended', endedAt: new Date() },
      { new: true }
    );
    
    const io = req.app.get('io');
    io.to(req.params.classId).emit('class_ended', updatedClass);
    
    res.json(updatedClass);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
