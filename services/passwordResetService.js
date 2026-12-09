const crypto = require('crypto');

const OTP_TTL_MS = 5 * 60 * 1000;
const RESET_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const RESENDS_PER_HOUR = 4;
const MAX_OTP_ATTEMPTS = 5;
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const safeEqual = (left, right) => {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const generateOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const generateResetToken = () => crypto.randomBytes(32).toString('base64url');

const getQuestionCountForScore = (score) => {
  score = Number(score);
  if (!Number.isFinite(Number(score)) || Number(score) < 0 || Number(score) > 100) return 10;
  if (score < 40) return 20;
  if (score < 60) return 30;
  if (score < 75) return 40;
  if (score < 85) return 60;
  if (score < 95) return 80;
  return 100;
};

module.exports = { OTP_TTL_MS, RESET_TTL_MS, RESEND_COOLDOWN_MS, RESENDS_PER_HOUR, MAX_OTP_ATTEMPTS, hash, safeEqual, generateOtp, generateResetToken, getQuestionCountForScore };
