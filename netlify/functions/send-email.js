const { Resend } = require('resend');

// Where contact-form messages go. Override in the Netlify dashboard
// (Site configuration > Environment variables) without touching code.
const CONTACT_TO = process.env.CONTACT_TO || 'iwacu27@gmail.com';
// The site maintainer gets a silent copy so delivery can be confirmed.
// Set CONTACT_BCC to "none" in Netlify to turn this off.
const CONTACT_BCC = process.env.CONTACT_BCC || 'billyjoseph243@gmail.com';
// Sends from the business domain (verified in Resend).
const CONTACT_FROM =
  process.env.CONTACT_FROM || 'Everett Home Staffing Website <notifications@everetthomestaffing.com>';

// Last-resort path if the business-domain send is ever rejected:
// Resend's shared sender can only deliver to the Resend account owner.
const FALLBACK_FROM = 'Everett Home Staffing Website <onboarding@resend.dev>';
const FALLBACK_TO = 'billyjoseph243@gmail.com';

const ALLOWED_SUBJECTS = ['Service Inquiry', 'Job Application', 'General Question', 'Partnership'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const clean = (value, max) =>
  String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, max);

const escapeHtml = (value) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function buildEmail({ name, email, phone, subject, message }) {
  const row = (label, value) => `
          <tr>
            <td style="padding: 10px 12px; border: 1px solid #e5ddd0; background: #faf7f2; width: 120px;"><strong>${label}</strong></td>
            <td style="padding: 10px 12px; border: 1px solid #e5ddd0;">${value}</td>
          </tr>`;

  const html = `
      <div style="font-family: Arial, Helvetica, sans-serif; color: #1a2332; max-width: 600px;">
        <h2 style="margin: 0 0 16px;">New message from the website</h2>
        <table style="border-collapse: collapse; width: 100%;">${row('Name', escapeHtml(name))}${row(
    'Email',
    `<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>`
  )}${row('Phone', phone ? escapeHtml(phone) : 'Not provided')}${row('Subject', escapeHtml(subject))}
        </table>
        <h3 style="margin: 24px 0 8px;">Message</h3>
        <p style="white-space: pre-wrap; margin: 0; line-height: 1.5;">${
          message ? escapeHtml(message) : 'No message provided'
        }</p>
        <hr style="margin: 24px 0; border: 0; border-top: 1px solid #e5ddd0;">
        <p style="color: #666; font-size: 12px; margin: 0;">
          Sent from the contact form at everetthomestaffing.com.
          Reply to this email to answer ${escapeHtml(name)} directly.
        </p>
      </div>`;

  const text = [
    'New message from the website',
    '',
    `Name: ${name}`,
    `Email: ${email}`,
    `Phone: ${phone || 'Not provided'}`,
    `Subject: ${subject}`,
    '',
    'Message:',
    message || 'No message provided',
    '',
    'Sent from the contact form at everetthomestaffing.com.',
    `Reply to this email to answer ${name} directly.`,
  ].join('\n');

  return { html, text };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method Not Allowed' });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Invalid request body' });
  }

  // Honeypot: real visitors never see or fill this field. Pretend success so bots move on.
  if (clean(payload.company_website, 200)) {
    return json(200, { success: true });
  }

  const name = clean(payload.name, 120);
  const email = clean(payload.email, 200);
  const phone = clean(payload.phone, 40);
  const message = clean(payload.message, 5000);
  const requestedSubject = clean(payload.subject, 80);
  const subject = ALLOWED_SUBJECTS.includes(requestedSubject) ? requestedSubject : 'General Question';

  if (!name || !EMAIL_PATTERN.test(email)) {
    return json(400, { error: 'Please provide your name and a valid email address.' });
  }

  if (!process.env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY is not set');
    return json(500, { error: 'Email is not configured' });
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const { html, text } = buildEmail({ name, email, phone, subject, message });
  const emailSubject = `New Contact Request: ${subject} (${name.replace(/[\r\n]+/g, ' ')})`;
  const bcc = CONTACT_BCC && CONTACT_BCC.toLowerCase() !== 'none' && CONTACT_BCC !== CONTACT_TO ? [CONTACT_BCC] : undefined;

  try {
    const primary = await resend.emails.send({
      from: CONTACT_FROM,
      to: [CONTACT_TO],
      bcc,
      replyTo: email,
      subject: emailSubject,
      html,
      text,
    });

    if (!primary.error) {
      return json(200, { success: true, delivery: 'primary', messageId: primary.data && primary.data.id });
    }

    // Never drop a lead: if the business-domain send is rejected, fall back to the
    // known-good path and say so loudly in the subject line.
    console.error('Primary send failed, using fallback:', primary.error);
    const fallback = await resend.emails.send({
      from: FALLBACK_FROM,
      to: [FALLBACK_TO],
      replyTo: email,
      subject: `[NOT DELIVERED TO ${CONTACT_TO} - please forward] ${emailSubject}`,
      html,
      text,
    });

    if (!fallback.error) {
      return json(200, { success: true, delivery: 'fallback', messageId: fallback.data && fallback.data.id });
    }

    console.error('Fallback send failed:', fallback.error);
    return json(502, { error: 'Failed to send email' });
  } catch (error) {
    console.error('Function error:', error);
    return json(500, { error: 'Internal server error' });
  }
};
