const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema({
  questionId: { type: String, required: true },
  selectedOption: { type: Number, required: true, min: 0, max: 3 }
}, { _id: false });

const resultSchema = new mongoose.Schema({
  questionId: { type: String, required: true },
  correct: { type: Boolean, required: true },
  correctOption: { type: Number, required: true },
  explanation: { type: String, required: true, maxlength: 500 }
}, { _id: false });

const assessmentAttemptSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  skill: { type: String, required: true, trim: true, maxlength: 80 },
  category: { type: String, enum: ['technical', 'soft'], required: true },
  difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
  requestedQuestionCount: { type: Number, enum: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] },
  timedMinutes: { type: Number, enum: [0, 10, 15, 30], default: 0 },
  status: { type: String, enum: ['started', 'submitted'], default: 'started' },
  startedAt: { type: Date, default: Date.now },
  submittedAt: Date,
  questions: { type: Array, default: [] },
  answers: { type: [answerSchema], default: [] },
  results: { type: [resultSchema], default: [] },
  score: { type: Number, default: 0, min: 0 },
  total: { type: Number, default: 0, min: 0 },
  percentage: { type: Number, default: 0, min: 0, max: 100 },
  proficiencyLevel: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced', 'expert', 'not_assessed'],
    default: 'not_assessed'
  }
}, { timestamps: true });

assessmentAttemptSchema.index({ user: 1, startedAt: -1 });
assessmentAttemptSchema.index({ user: 1, skill: 1, submittedAt: -1 });

module.exports = mongoose.model('AssessmentAttempt', assessmentAttemptSchema);
