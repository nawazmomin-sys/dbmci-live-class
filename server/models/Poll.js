const mongoose = require('mongoose');

const pollSchema = new mongoose.Schema({
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
  question: { type: String, required: true },
  options: [{ text: String, votes: { type: Number, default: 0 } }],
  status: { type: String, enum: ['draft', 'active', 'ended'], default: 'draft' }
}, { timestamps: true });

module.exports = mongoose.model('Poll', pollSchema);
