const express = require('express');
const router = express.Router();
const Quiz = require('../models/Quiz');

// Get active quiz
router.get('/:classId/active', async (req, res) => {
  try {
    const activeQuiz = await Quiz.findOne({ classId: req.params.classId, status: 'active' });
    res.json(activeQuiz);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create and launch quiz
router.post('/', async (req, res) => {
  try {
    const { classId, title, questions } = req.body;

    await Quiz.updateMany({ classId, status: 'active' }, { status: 'ended' });

    const newQuiz = new Quiz({
      classId,
      title,
      questions,
      status: 'active',
      responses: []
    });
    await newQuiz.save();

    const io = req.app.get('io');
    io.to(classId).emit('quiz_launched', newQuiz);

    res.json(newQuiz);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// End quiz
router.put('/:quizId/end', async (req, res) => {
  try {
    const updatedQuiz = await Quiz.findByIdAndUpdate(
      req.params.quizId,
      { status: 'ended' },
      { new: true }
    );

    const io = req.app.get('io');
    io.to(updatedQuiz.classId.toString()).emit('quiz_ended', updatedQuiz);

    res.json(updatedQuiz);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Simulate student submitting quiz
router.post('/:quizId/submit', async (req, res) => {
  try {
    const { studentName, answers } = req.body;
    const quiz = await Quiz.findById(req.params.quizId);
    if (!quiz || quiz.status !== 'active') return res.status(400).json({ error: 'Quiz not active' });

    // Calculate score
    let score = 0;
    answers.forEach((ans, idx) => {
      if (quiz.questions[idx].correctOptionIndex === ans) {
        score++;
      }
    });

    const response = { studentName, score, answers };
    quiz.responses.push(response);
    await quiz.save();

    const io = req.app.get('io');
    io.to(quiz.classId.toString()).emit('quiz_response_added', quiz);

    res.json(quiz);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
