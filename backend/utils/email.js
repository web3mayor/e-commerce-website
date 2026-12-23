'use strict';

/**
 * Optional email sending for password resets.
 * If SMTP_* env vars are configured, sends via nodemailer.
 * Otherwise logs the message to the server console (development).
 * TODO (production): set SMTP_HOST/SMTP_USER/SMTP_PASS in .env.
 */
async function sendEmail({ to, subject, text }) {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, EMAIL_FROM } =
    process.env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.log(
      `[email:not-configured] To: ${to}\nSubject: ${subject}\n${text}\n` +
        '(Set SMTP_HOST/SMTP_USER/SMTP_PASS in .env to send real email.)'
    );
    return { delivered: false, reason: 'SMTP not configured' };
  }

  // Required lazily so the app runs fine without SMTP configured.
  const nodemailer = require('nodemailer');
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: SMTP_SECURE === 'true',
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  await transporter.sendMail({
    from: EMAIL_FROM || SMTP_USER,
    to,
    subject,
    text,
  });
  return { delivered: true };
}

module.exports = { sendEmail };
