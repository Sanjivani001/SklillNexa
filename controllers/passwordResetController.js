const bcrypt = require('bcrypt');
const crypto = require('crypto');
const defaultModels = { User: require('../models/User'), PasswordReset: require('../models/PasswordReset') };
let models = defaultModels;
const setModels = (overrides = {}) => { models = { ...defaultModels, ...overrides }; };
const emailService = require('../services/emailService');
let emailServiceFactory = () => emailService.createEmailService();
const { OTP_TTL_MS, RESET_TTL_MS, hash, safeEqual, generateOtp, generateResetToken } = require('../services/passwordResetService');

const genericMessage = 'If an account matches that email, a verification code will be sent.';
const renderForm = (res, view, options = {}) => res.status(options.status || 200).render(`pages/${view}`, {
  title: `SkillNexa | ${view.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ')}`,
  errorMessage: options.error || '', successMessage: options.success || '',
  email: options.email || '', csrfToken: options.csrfToken || ''
});

const getToken = (req) => {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
};

exports.getForgotPassword = (req, res) => renderForm(res, 'forgot-password', { csrfToken: getToken(req) });

exports.postForgotPassword = async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const token = req.session.csrfToken;
  if (!token || !safeEqual(token, String(req.body._csrf || ''))) return renderForm(res, 'forgot-password', { status: 403, error: 'Refresh the page and try again.', csrfToken: getToken(req) });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return renderForm(res, 'forgot-password', { status: 400, error: 'Enter a valid email address.', csrfToken: getToken(req) });

  try {
    const user = await models.User.findOne({ email });
    if (user) {
      const previous = await models.PasswordReset.findOne({ user: user._id });
      const now = Date.now();
      if (previous && now - new Date(previous.lastSentAt).getTime() < 60_000) {
        return renderForm(res, 'forgot-password', { success: genericMessage, csrfToken: getToken(req) });
      }
      if (previous && previous.resendCount >= 4 && now - new Date(previous.resendWindowStartedAt || previous.createdAt).getTime() < 60 * 60_000) {
        return renderForm(res, 'forgot-password', { success: genericMessage, csrfToken: getToken(req) });
      }
      const otp = generateOtp();
      const resetWindowExpired = !previous || now - new Date(previous.resendWindowStartedAt || previous.createdAt).getTime() >= 60 * 60_000;
      const record = await models.PasswordReset.findOneAndUpdate({ user: user._id }, {
        $set: { otpHash: hash(otp), expiresAt: new Date(now + OTP_TTL_MS), attempts: 0, verifiedAt: null, resetTokenHash: null, resetTokenExpiresAt: null, lastSentAt: new Date(now), ...(resetWindowExpired ? { resendWindowStartedAt: new Date(now), resendCount: 1 } : {}) },
        ...(resetWindowExpired ? {} : { $inc: { resendCount: 1 } }), $setOnInsert: { user: user._id }
      }, { upsert: true, new: true, setDefaultsOnInsert: true });
      try {
        await emailServiceFactory().sendPasswordResetOtp(user.email, otp);
      } catch {
        await models.PasswordReset.deleteOne({ _id: record._id });
        return renderForm(res, 'forgot-password', { status: 503, error: 'We could not send the email right now. Please try again later.', csrfToken: getToken(req) });
      }
      req.session.resetEmail = email;
      return req.session.save(() => res.redirect('/verify-otp'));
    }
    return renderForm(res, 'forgot-password', { success: genericMessage, csrfToken: getToken(req) });
  } catch {
    return renderForm(res, 'forgot-password', { status: 503, error: 'Password reset is temporarily unavailable. Please try again later.', csrfToken: getToken(req) });
  }
};

exports.getVerifyOtp = (req, res) => renderForm(res, 'verify-otp', { email: req.session.resetEmail || '', csrfToken: getToken(req) });

exports.postVerifyOtp = async (req, res) => {
  const csrfToken = req.session.csrfToken;
  if (!csrfToken || !safeEqual(csrfToken, String(req.body._csrf || ''))) return renderForm(res, 'verify-otp', { status: 403, error: 'Refresh the page and try again.', email: req.session.resetEmail, csrfToken: getToken(req) });
  const email = req.session.resetEmail;
  const otp = String(req.body.otp || '').trim();
  if (!email || !/^\d{6}$/.test(otp)) return renderForm(res, 'verify-otp', { status: 400, error: 'Enter the six-digit code.', email, csrfToken: getToken(req) });
  try {
    const user = await models.User.findOne({ email });
    const reset = user && await models.PasswordReset.findOne({ user: user._id }).select('+otpHash');
    if (!reset || reset.verifiedAt || reset.expiresAt <= new Date() || reset.attempts >= 5) return renderForm(res, 'verify-otp', { status: 400, error: 'That code is invalid or expired. Request a new code.', email, csrfToken: getToken(req) });
    if (!safeEqual(reset.otpHash, hash(otp))) {
      reset.attempts += 1;
      await reset.save();
      return renderForm(res, 'verify-otp', { status: 400, error: 'That code is invalid or expired. Request a new code.', email, csrfToken: getToken(req) });
    }
    delete req.session.resetEmail;
    const resetToken = generateResetToken();
    reset.verifiedAt = new Date();
    reset.otpHash = hash(crypto.randomBytes(32).toString('hex'));
    reset.resetTokenHash = hash(resetToken);
    reset.resetTokenExpiresAt = new Date(Date.now() + RESET_TTL_MS);
    await reset.save();
    req.session.passwordResetToken = resetToken;
    return req.session.save(() => res.redirect('/reset-password'));
  } catch {
    return renderForm(res, 'verify-otp', { status: 503, error: 'Verification is temporarily unavailable. Please try again.', email, csrfToken: getToken(req) });
  }
};

exports.getNewPassword = (req, res) => renderForm(res, 'new-password', { csrfToken: getToken(req) });

exports.postNewPassword = async (req, res) => {
  const csrfToken = req.session.csrfToken;
  if (!csrfToken || !safeEqual(csrfToken, String(req.body._csrf || ''))) return renderForm(res, 'new-password', { status: 403, error: 'Refresh the page and try again.', csrfToken: getToken(req) });
  const password = String(req.body.password || '');
  const confirmation = String(req.body.confirmPassword || '');
  if (password.length < 8 || password.length > 128 || password !== confirmation) return renderForm(res, 'new-password', { status: 400, error: password.length < 8 ? 'Password must be at least 8 characters.' : 'Passwords do not match.', csrfToken: getToken(req) });
  try {
    const token = req.session.passwordResetToken;
    if (!token) return renderForm(res, 'new-password', { status: 403, error: 'Verify a current code before setting a new password.', csrfToken: getToken(req) });
    const reset = await models.PasswordReset.findOne({ resetTokenHash: hash(token), verifiedAt: { $ne: null }, resetTokenExpiresAt: { $gt: new Date() } });
    if (!reset) return renderForm(res, 'new-password', { status: 403, error: 'Your verification has expired. Request a new code.', csrfToken: getToken(req) });
    const user = await models.User.findById(reset.user);
    if (!user) return renderForm(res, 'new-password', { status: 403, error: 'Your verification has expired. Request a new code.', csrfToken: getToken(req) });
    user.password = password;
    await user.save();
    // Remove all persistent sessions containing this user's id; the currently used reset session is included.
    const sessions = await req.app.get('sessionStore').collectionP;
    const cursor = sessions.find({});
    for await (const sessionDoc of cursor) {
      let data = sessionDoc.session;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch { data = null; }
      }
      if (data && String(data.userId || '') === String(user._id)) {
        await sessions.deleteOne({ _id: sessionDoc._id });
      }
    }
    await models.PasswordReset.deleteOne({ _id: reset._id });
    delete req.session.passwordResetToken;
    delete req.session.resetEmail;
    delete req.session.csrfToken;
    return req.session.destroy((error) => {
      if (error) return renderForm(res, 'new-password', { status: 503, error: 'Password updated, but session cleanup could not finish. Please log in again.', csrfToken: '' });
      res.clearCookie(process.env.SESSION_NAME || 'skillnexa.sid');
      return res.redirect('/login?reset=success');
    });
  } catch {
    return renderForm(res, 'new-password', { status: 503, error: 'We could not update the password right now. Please try again.', csrfToken: getToken(req) });
  }
};

exports.setModels = setModels;
exports.setEmailServiceFactory = (factory) => { emailServiceFactory = factory || (() => emailService.createEmailService()); };
