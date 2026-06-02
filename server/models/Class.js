const mongoose = require('mongoose');

const classSchema = new mongoose.Schema({
  facultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', required: true },
  title: { type: String, required: true },
  status: { type: String, enum: ['scheduled', 'live', 'ended'], default: 'scheduled' },
  startedAt: { type: Date },
  endedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('Class', classSchema);
