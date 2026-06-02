const mongoose = require('mongoose');

const quizSchema = new mongoose.Schema({
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
  title: { type: String, required: true },
  questions: [{
    questionText: String,
    options: [String],
    correctOptionIndex: Number
  }],
  status: { type: String, enum: ['draft', 'active', 'ended'], default: 'draft' },
  responses: [{
    studentName: String,
    score: Number,
    answers: [Number] // indices of selected options
  }]
}, { timestamps: true });

module.exports = mongoose.model('Quiz', quizSchema);
