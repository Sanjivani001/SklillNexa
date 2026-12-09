const mongoose = require('mongoose');
const { SKILL_CATEGORIES } = require('../services/skillExtraction');

const extractedSkillSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  category: {
    type: String,
    required: true,
    enum: SKILL_CATEGORIES
  },
  evidence: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  sourceResume: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Resume',
    required: true
  },
});

const skillExtractionSchema = new mongoose.Schema({
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'empty', 'failed'],
    default: 'pending'
  },
  extractedSkills: {
    type: [extractedSkillSchema],
    default: []
  },
  extractionDate: {
    type: Date,
    default: null
  },
  sourceTextHash: {
    type: String,
    default: '',
    select: false
  },
  errorMessage: {
    type: String,
    default: '',
    maxlength: 300
  }
}, { _id: false });

const resumeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    originalFilename: {
      type: String,
      required: true,
      maxlength: 255
    },
    storedFilename: {
      type: String,
      required: true,
      unique: true,
      match: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:pdf|docx)$/
    },
    fileType: {
      type: String,
      required: true,
      enum: ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
      max: 5 * 1024 * 1024
    },
    uploadedAt: {
      type: Date,
      default: Date.now
    },
    processingStatus: {
      type: String,
      enum: ['processing', 'completed', 'failed'],
      default: 'processing'
    },
    extractionStatus: {
      type: String,
      enum: ['pending', 'extracted', 'empty', 'failed'],
      default: 'pending'
    },
    extractedText: {
      type: String,
      default: '',
      maxlength: 200000,
      select: false
    },
    skillExtraction: {
      type: skillExtractionSchema,
      default: () => ({})
    }
  },
  { timestamps: true }
);

resumeSchema.index({ user: 1, uploadedAt: -1 });

module.exports = mongoose.model('Resume', resumeSchema);
