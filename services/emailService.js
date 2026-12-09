const nodemailer = require('nodemailer');

const sender = 'incomeproject842@gmail.com';

const createGmailTransport = (environment = process.env) => {
  const user = environment.SMTP_USER || sender;
  const pass = environment.SMTP_PASS;
  if (!pass || !String(pass).trim()) throw new Error('Email service is not configured.');
  return nodemailer.createTransport({
    host: environment.SMTP_HOST || 'smtp.gmail.com',
    port: Number(environment.SMTP_PORT || 587),
    secure: String(environment.SMTP_SECURE || 'false').toLowerCase() === 'true',
    requireTLS: Number(environment.SMTP_PORT || 587) === 587,
    auth: { user, pass },
    from: environment.SMTP_FROM || `SkillNexa <${user}>`
  });
};

let defaultTransportFactory = () => createGmailTransport();

const createEmailService = ({ transport, environment = process.env } = {}) => ({
  async sendPasswordResetOtp(to, otp) {
    const mailer = transport || (environment === process.env ? defaultTransportFactory() : createGmailTransport(environment));
    const expiry = '5 minutes';
    const text = `Your SkillNexa password reset code is ${otp}. It expires in ${expiry}. If you did not request this, ignore this email and secure your account.`;
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0f172a"><h1 style="color:#0e7490">SkillNexa password reset</h1><p>Use this verification code to reset your password:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;background:#f1f5f9;padding:18px;text-align:center">${otp}</p><p>This code expires in <strong>${expiry}</strong> and can only be used once.</p><p>If you did not request a password reset, ignore this message and consider securing your account.</p><hr><p style="font-size:12px;color:#64748b">SkillNexa account security</p></div>`;
    return mailer.sendMail({ from: environment.SMTP_FROM || `SkillNexa <${userFrom(environment)}>`, to, subject: 'Your SkillNexa password reset code', text, html });
  },
  async verify() {
    const mailer = transport || (environment === process.env ? defaultTransportFactory() : createGmailTransport(environment));
    return mailer.verify();
  }
});

function userFrom(environment) { return environment.SMTP_USER || sender; }

module.exports = { createEmailService, createGmailTransport, setDefaultTransportFactory: (factory) => { defaultTransportFactory = factory; } };
