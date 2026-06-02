const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Faculty = require('../models/Faculty');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretjwtkey';

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // For MVP, if faculty doesn't exist, we auto-create them to simplify testing
    let faculty = await Faculty.findOne({ email });
    if (!faculty) {
      const hashedPassword = await bcrypt.hash(password, 10);
      faculty = new Faculty({ email, password: hashedPassword, name: email.split('@')[0] });
      await faculty.save();
    } else {
      const isMatch = await bcrypt.compare(password, faculty.password);
      if (!isMatch) return res.status(400).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: faculty._id }, JWT_SECRET, { expiresIn: '1d' });
    res.json({ token, faculty: { id: faculty._id, name: faculty.name, email: faculty.email } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
