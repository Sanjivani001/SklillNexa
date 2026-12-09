const mongoose = require('mongoose');

const passwordResetSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  otpHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  attempts: { type: Number, required: true, default: 0 },
  resendCount: { type: Number, required: true, default: 0 },
  resendWindowStartedAt: { type: Date, required: true, default: Date.now },
  lastSentAt: { type: Date, required: true, default: Date.now },
  verifiedAt: { type: Date, default: null },
  resetTokenHash: { type: String, select: false },
  resetTokenExpiresAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('PasswordReset', passwordResetSchema);
