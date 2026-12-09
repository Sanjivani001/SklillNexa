const mongoose = require('mongoose');

const progressSnapshotSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  snapshotDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  roleName: { type: String, default: '', maxlength: 100 },
  profileCompletion: { type: Number, required: true, min: 0, max: 100 },
  assessmentAverage: { type: Number, min: 0, max: 100, default: null },
  skillGapPercentage: { type: Number, required: true, min: 0, max: 100 },
  roadmapCompletion: { type: Number, required: true, min: 0, max: 100 }
}, { timestamps: true });

progressSnapshotSchema.index({ user: 1, snapshotDate: 1 }, { unique: true });

module.exports = mongoose.model('ProgressSnapshot', progressSnapshotSchema);
