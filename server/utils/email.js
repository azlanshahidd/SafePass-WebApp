const fetch = require('node-fetch');
const { env } = require('../config/env');

/**
 * Minimal transactional email sender. Defaults to Resend's HTTP API.
 * Swap this function out for Brevo/SES/etc. without touching call sites —
 * every caller just calls sendEmail({ to, subject, html }).
 */
async function sendEmail({ to, subject, html }) {
  if (!env.RESEND_API_KEY) {
    // No key configured (e.g. local dev) — log instead of throwing so the
    // rest of the flow (OTP issuance, etc.) can still be exercised locally.
    const plainText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    console.log(
      `\n========== DEV MODE — EMAIL NOT SENT (no RESEND_API_KEY set) ==========\n` +
      `To:      ${to}\n` +
      `Subject: ${subject}\n` +
      `Message: ${plainText}\n` +
      `=========================================================================\n`
    );
    return { devMode: true };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, html }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Email send failed (${res.status}): ${body}`);
  }
  return res.json();
}

function otpEmail(code, minutesValid) {
  return {
    subject: 'Your sign-in code',
    html: `
      <p>Someone (hopefully you) is signing in to your account.</p>
      <p style="font-size:28px;letter-spacing:6px;font-family:monospace;font-weight:bold;">${code}</p>
      <p>This code expires in ${minutesValid} minutes and can only be used once.</p>
      <p>If you didn't request this, you can ignore this email — no one can access your account without this code.</p>
    `,
  };
}

function securityEventEmail({ title, message, settingsUrl }) {
  return {
    subject: `Security alert: ${title}`,
    html: `
      <p><strong>${title}</strong></p>
      <p>${message}</p>
      <p>If this wasn't you, review and secure your account here: <a href="${settingsUrl}">${settingsUrl}</a></p>
    `,
  };
}

module.exports = { sendEmail, otpEmail, securityEventEmail };
