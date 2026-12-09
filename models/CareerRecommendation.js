const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema({
  roleName: { type: String, required: true, maxlength: 100 },
  matchPercentage: { type: Number, required: true, min: 0, max: 100 },
  matchingSkills: [String],
  missingSkills: [String],
  weakSkills: [String],
  explanation: { type: String, required: true, maxlength: 1000 }
}, { _id: false });

const careerRecommendationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  roles: { type: [roleSchema], default: [] },
  algorithmVersion: { type: String, default: 'rule-v1' },
  generatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('CareerRecommendation', careerRecommendationSchema);
