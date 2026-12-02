const nodemailer = require('nodemailer');
const env = require('../config/env');

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(env.SMTP_HOST && (env.SMTP_USER || env.SMTP_PORT === 1025));
}

function getTransporter() {
  if (!isSmtpConfigured()) {
    return null;
  }
  if (!cachedTransporter) {
    const config = {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
    };
    if (env.SMTP_USER && env.SMTP_PASS) {
      config.auth = {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      };
    }
    cachedTransporter = nodemailer.createTransport(config);
  }
  return cachedTransporter;
}

function buildMailtoLink({ to, subject, body }) {
  if (!to) return null;
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  return `mailto:${to}?${params.toString()}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendEmail({ to, subject, text, html, replyTo = null }) {
  const mailtoUrl = buildMailtoLink({ to, subject, body: text });
  const transporter = getTransporter();

  if (!transporter) {
    return {
      sent: false,
      skipped: true,
      reason: 'SMTP is not configured (set SMTP_HOST, SMTP_USER, SMTP_PASS in .env)',
      to,
      reply_to: replyTo,
      mailto_url: mailtoUrl,
    };
  }

  try {
    const info = await transporter.sendMail({
      from: env.SMTP_FROM,
      to,
      replyTo: replyTo || undefined,
      subject,
      text,
      html,
    });
    return {
      sent: true,
      skipped: false,
      message_id: info.messageId || null,
      to,
      reply_to: replyTo,
      mailto_url: mailtoUrl,
    };
  } catch (err) {
    return {
      sent: false,
      skipped: false,
      error: err.message || 'Failed to send email via SMTP',
      to,
      reply_to: replyTo,
      mailto_url: mailtoUrl,
    };
  }
}

async function sendFaqReplyEmail({
  toEmail,
  topic,
  replyAnswer,
  boardingName = null,
  landlordName = null,
  landlordEmail = null,
}) {
  if (!toEmail) {
    return {
      sent: false,
      skipped: true,
      reason: 'No user_email stored on this FAQ entry',
      to: null,
      reply_to: landlordEmail || null,
      mailto_url: null,
    };
  }

  const contextLabel = boardingName ? `${boardingName} (BoardingLK)` : 'BoardingLK Support';
  const subject = `Re: Your FAQ Question - ${topic}`;
  const text = [
    `Hello,`,
    '',
    `You received a reply from ${landlordName || contextLabel} regarding your FAQ question:`,
    boardingName ? `Boarding House: ${boardingName}` : null,
    `Question / Topic: ${topic}`,
    '',
    `Reply:`,
    replyAnswer,
    '',
    landlordEmail ? `You can reply directly to this email (${landlordEmail}).` : null,
    `— ${contextLabel}`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #222;">
      <p>Hello,</p>
      <p>You received a reply from <strong>${escapeHtml(landlordName || contextLabel)}</strong> regarding your FAQ question:</p>
      ${boardingName ? `<p><strong>Boarding House:</strong> ${escapeHtml(boardingName)}</p>` : ''}
      <p><strong>Question / Topic:</strong> ${escapeHtml(topic)}</p>
      <div style="background: #f6f8fa; border-left: 4px solid #2563eb; padding: 12px 16px; margin: 12px 0;">
        <strong>Reply:</strong><br/>
        ${escapeHtml(replyAnswer).replace(/\n/g, '<br/>')}
      </div>
      ${landlordEmail ? `<p style="color:#555;font-size:13px;">You can reply directly to ${escapeHtml(landlordEmail)}.</p>` : ''}
      <p>— ${escapeHtml(contextLabel)}</p>
    </div>
  `.trim();

  return sendEmail({
    to: toEmail,
    subject,
    text,
    html,
    replyTo: landlordEmail || null,
  });
}

async function sendFaqQuestionNotificationEmail({
  toLandlordEmail,
  askerEmail,
  topic,
  boardingName = null,
}) {
  if (!toLandlordEmail) {
    return {
      sent: false,
      skipped: true,
      reason: 'No target landlord email',
      to: null,
      reply_to: askerEmail || null,
      mailto_url: null,
    };
  }

  const subject = boardingName
    ? `New FAQ Question for ${boardingName}: ${topic}`
    : `New BoardingLK FAQ Question: ${topic}`;
  const text = [
    `Hello,`,
    '',
    `A user submitted a new FAQ question:`,
    boardingName ? `Boarding House: ${boardingName}` : null,
    `From Email: ${askerEmail}`,
    `Question / Topic: ${topic}`,
    '',
    `Log in to your BoardingLK Landlord Dashboard to reply and email the user.`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #222;">
      <p>Hello,</p>
      <p>A user submitted a new FAQ question:</p>
      ${boardingName ? `<p><strong>Boarding House:</strong> ${escapeHtml(boardingName)}</p>` : ''}
      <p><strong>From Email:</strong> ${escapeHtml(askerEmail)}</p>
      <p><strong>Question / Topic:</strong> ${escapeHtml(topic)}</p>
      <p>Log in to your BoardingLK Landlord Dashboard to reply and send the answer by email.</p>
    </div>
  `.trim();

  return sendEmail({
    to: toLandlordEmail,
    subject,
    text,
    html,
    replyTo: askerEmail || null,
  });
}

module.exports = {
  isSmtpConfigured,
  buildMailtoLink,
  sendEmail,
  sendFaqReplyEmail,
  sendFaqQuestionNotificationEmail,
};
