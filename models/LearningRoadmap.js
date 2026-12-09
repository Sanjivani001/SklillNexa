const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, maxlength: 160 },
  topic: { type: String, required: true, maxlength: 80 },
  weekNumber: { type: Number, required: true, min: 1 },
  dayNumber: { type: Number, required: true, min: 1, max: 5 },
  level: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
  learningObjective: { type: String, required: true, maxlength: 500 },
  estimatedMinutes: { type: Number, required: true, min: 10, max: 1440 },
  resourceName: { type: String, required: true, maxlength: 120 },
  resourceUrl: { type: String, required: true, maxlength: 500 },
  exercise: { type: String, required: true, maxlength: 500 },
  completed: { type: Boolean, default: false },
  completedAt: Date,
  prerequisites: [String]
}, { _id: true });

const learningRoadmapSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  targetRole: { type: String, required: true, maxlength: 100 },
  tasks: { type: [taskSchema], default: [] },
  progressPercentage: { type: Number, default: 0, min: 0, max: 100 },
  recalculatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

learningRoadmapSchema.index({ user: 1, targetRole: 1 });

module.exports = mongoose.model('LearningRoadmap', learningRoadmapSchema);
