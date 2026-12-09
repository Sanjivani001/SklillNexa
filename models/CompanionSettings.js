const mongoose = require('mongoose');

const companionSettingsSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  reducedMotion: { type: Boolean, default: false },
  pauseAnimations: { type: Boolean, default: false },
  muteSound: { type: Boolean, default: true },
  disableReminders: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('CompanionSettings', companionSettingsSchema);
