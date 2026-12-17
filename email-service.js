const nodemailer = require('nodemailer');

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function createEmailService() {
  const jsonTransport = process.env.EMAIL_TRANSPORT === 'json';
  const configured = jsonTransport || Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_FROM_EMAIL
  );
  const invitationUrl = (process.env.PUBLIC_INVITATION_URL ||
    'https://tommartin20droid-cell.github.io/gem-and-tom-invitation').replace(/\/$/, '');
  const fromEmail = process.env.SMTP_FROM_EMAIL || 'rsvp@example.com';
  const fromName = process.env.SMTP_FROM_NAME || 'Gem & Tom';
  const replyTo = process.env.SMTP_REPLY_TO || fromEmail;
  const maxBatch = Math.min(50, Number(process.env.EMAIL_MAX_BATCH || 50));

  const transport = configured
    ? jsonTransport
      ? nodemailer.createTransport({ jsonTransport: true })
      : nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 465),
        secure: process.env.SMTP_SECURE !== 'false',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000
      })
    : null;

  function isConfigured() {
    return configured;
  }

  async function sendGuestEmails({ responses, mode, recipientIds = [], subject, message, template }) {
    if (!configured) {
      return { configured: false, sent: 0, failed: 0, error: 'Email delivery is not configured on the server yet.' };
    }
    const ids = new Set(recipientIds);
    const candidates = responses.filter(response => {
      if (mode === 'selected') return ids.has(response.id);
      if (mode === 'all') return true;
      return response.attending;
    });
    const recipients = [...new Map(candidates
      .filter(response => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(response.email))
      .map(response => [response.email.toLowerCase(), response])).values()]
      .slice(0, maxBatch);
    if (!recipients.length) return { configured: true, sent: 0, failed: 0, error: 'There are no valid email addresses in this recipient group.' };

    let sent = 0;
    let failed = 0;
    const messages = [];
    const cleanSubject = subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
    const cleanMessage = message.trim().slice(0, 10000);
    const itineraryText = template === 'itinerary'
      ? `\n\nYou can view the latest itinerary, travel guidance and weekend details here:\n${invitationUrl}/#itinerary`
      : '';
    const itineraryHtml = template === 'itinerary'
      ? `<p><a href="${escapeHtml(invitationUrl)}/#itinerary" style="display:inline-block;padding:14px 22px;color:#fffdf7;background:#344a38;text-decoration:none;font-family:Arial,sans-serif;font-size:13px">View the latest itinerary</a></p>`
      : '';

    for (const recipient of recipients) {
      const firstName = recipient.guestName.trim().split(/\s+/)[0] || 'Guest';
      const text = `Dear ${firstName},\n\n${cleanMessage}${itineraryText}\n\nWith love,\nGem & Tom\n`;
      const html = `<div style="max-width:620px;margin:auto;padding:36px;color:#3f4034;background:#f8f2e7;font-family:Georgia,serif;line-height:1.65">
        <p style="color:#788052;font-family:Arial,sans-serif;font-size:11px;letter-spacing:.15em;text-transform:uppercase">Gem & Tom · 28 August 2027</p>
        <p>Dear ${escapeHtml(firstName)},</p>
        <p style="white-space:pre-wrap">${escapeHtml(cleanMessage)}</p>
        ${itineraryHtml}
        <p>With love,<br>Gem & Tom</p>
      </div>`;
      try {
        const result = await transport.sendMail({
          from: `${fromName} <${fromEmail}>`,
          to: recipient.email,
          replyTo,
          subject: cleanSubject,
          text,
          html
        });
        sent += 1;
        if (jsonTransport) messages.push(result);
      } catch (error) {
        failed += 1;
        console.error('Email delivery failed:', error.message);
      }
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    return { configured: true, sent, failed, messages };
  }

  return { isConfigured, sendGuestEmails };
}

module.exports = { createEmailService };
