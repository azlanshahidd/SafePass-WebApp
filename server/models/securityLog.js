const store = require('../db/store');
const { sendEmail, securityEventEmail } = require('../utils/email');
const { env } = require('../config/env');
const { v4: uuidv4 } = require('uuid');

const EVENT_COPY = {
  new_device_login: {
    title: 'Sign-in from a new device',
    message: (d) => `Your account was signed in to from a device we haven't seen before${d.ip ? ` (IP ${d.ip})` : ''}.`,
  },
  trusted_device_added: {
    title: 'New trusted device added',
    message: () => `A device was marked as trusted and will skip the sign-in code for ${env.TRUSTED_DEVICE_DAYS} days.`,
  },
  password_changed: {
    title: 'Your password was changed',
    message: () => `Your platform account password was just changed.`,
  },
  provider_connected: {
    title: 'Cloud storage account connected',
    message: (d) => `You connected ${d.provider} to your account.`,
  },
  provider_disconnected: {
    title: 'Cloud storage account disconnected',
    message: (d) => `You disconnected ${d.provider} from your account. Access has been revoked.`,
  },
  otp_failed_multiple: {
    title: 'Multiple failed sign-in code attempts',
    message: () => `There were several incorrect sign-in code attempts on your account.`,
  },
};

async function record({ userId, userEmail, eventType, detail = {}, ipAddress }) {
  store.insert('security_events', {
    id: uuidv4(),
    user_id: userId,
    event_type: eventType,
    detail,
    ip_address: ipAddress || null,
    created_at: new Date().toISOString(),
  });

  const copy = EVENT_COPY[eventType];
  if (copy && userEmail) {
    const { subject, html } = securityEventEmail({
      title: copy.title,
      message: copy.message({ ...detail, ip: ipAddress }),
      settingsUrl: `${env.APP_BASE_URL}/settings`,
    });
    // Fire-and-forget: a slow/broken email provider should never block the request.
    sendEmail({ to: userEmail, subject, html }).catch((err) =>
      console.error('Failed to send security notification email:', err.message)
    );
  }
}

async function listForUser(userId, limit = 50) {
  const list = store.find('security_events', (e) => e.user_id === userId);
  list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return list.slice(0, limit).map((e) => ({
    event_type: e.event_type,
    detail: e.detail,
    ip_address: e.ip_address,
    created_at: e.created_at,
  }));
}

module.exports = { record, listForUser };
