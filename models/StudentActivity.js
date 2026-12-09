const mongoose = require('mongoose');

const studentActivitySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  eventKey: { type: String, required: true, trim: true, maxlength: 180 },
  activityType: {
    type: String,
    required: true,
    enum: ['assessment_completed', 'roadmap_task_completed']
  },
  label: { type: String, required: true, trim: true, maxlength: 160 },
  xp: { type: Number, required: true, min: 0, max: 100 },
  occurredAt: { type: Date, required: true, default: Date.now },
  activityDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  metadata: {
    skill: { type: String, maxlength: 80 },
    role: { type: String, maxlength: 100 },
    score: { type: Number, min: 0, max: 100 },
    taskTitle: { type: String, maxlength: 160 }
  }
}, { timestamps: true });

studentActivitySchema.index({ user: 1, eventKey: 1 }, { unique: true });
studentActivitySchema.index({ user: 1, occurredAt: -1 });

module.exports = mongoose.model('StudentActivity', studentActivitySchema);
