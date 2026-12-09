const assert = require('node:assert/strict');
const test = require('node:test');
const { createEmailService, createGmailTransport } = require('../services/emailService');
const { OTP_TTL_MS, generateOtp, hash, safeEqual, getQuestionCountForScore } = require('../services/passwordResetService');
const PasswordReset = require('../models/PasswordReset');
const resetController = require('../controllers/passwordResetController');

test('OTP generator returns six digits and OTP hashes are one-way comparison values', () => {
  const otp = generateOtp();
  assert.match(otp, /^\d{6}$/);
  assert.equal(OTP_TTL_MS, 300000);
  assert.notEqual(hash(otp), otp);
  assert.equal(safeEqual(hash(otp), hash(otp)), true);
  assert.equal(safeEqual(hash(otp), hash('000000')), false);
});

test('Gmail transport requires the local app password and uses STARTTLS settings', () => {
  assert.throws(() => createGmailTransport({ SMTP_USER: 'incomeproject842@gmail.com' }), /not configured/);
  const transport = createGmailTransport({ SMTP_USER: 'incomeproject842@gmail.com', SMTP_PASS: 'test-only', SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '587', SMTP_SECURE: 'false' });
  assert.equal(transport.options.host, 'smtp.gmail.com');
  assert.equal(transport.options.port, 587);
  assert.equal(transport.options.secure, false);
  assert.equal(transport.options.requireTLS, true);
});

test('email service sends a professional HTML and text email through a mocked transport', async () => {
  let message;
  const service = createEmailService({ transport: { sendMail: async (options) => { message = options; return { messageId: 'mock' }; } } });
  await service.sendPasswordResetOtp('controlled@example.test', '123456');
  assert.match(message.subject, /SkillNexa/);
  assert.match(message.text, /123456/);
  assert.match(message.html, /5 minutes/);
  assert.match(message.html, /If you did not request/);
});

test('password reset schema stores OTP hashes privately with expiration and attempt fields', () => {
  assert.equal(PasswordReset.schema.path('otpHash').options.select, false);
  assert.ok(PasswordReset.schema.path('expiresAt'));
  assert.ok(PasswordReset.schema.path('attempts'));
  assert.equal(PasswordReset.schema.path('user').options.unique, true);
});

test('adaptive count utility safely maps percentages to allowed count bands', () => {
  assert.deepEqual([0,39,40,59,60,74,75,84,85,94,95,100].map(getQuestionCountForScore), [20,20,30,30,40,40,60,60,80,80,100,100]);
  assert.equal(getQuestionCountForScore(NaN), 10);
  assert.equal(typeof resetController.postVerifyOtp, 'function');
});
