const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const users = require('../models/users');
const otpStore = require('../models/otpStore');
const trustedDevices = require('../models/trustedDevices');
const securityLog = require('../models/securityLog');
const store = require('../db/store');

const { generateOtpCode } = require('../utils/otp');
const { sha256Hex, safeEqual } = require('../utils/crypto');
const { sendEmail, otpEmail } = require('../utils/email');
const {
  SESSION_COOKIE,
  TRUSTED_DEVICE_COOKIE,
  signSession,
  signTrustedDevice,
  verifyTrustedDevice,
  fingerprintRequest,
  cookieBaseOptions,
} = require('../utils/tokens');
const { requireAuth } = require('../middleware/requireAuth');
const { loginLimiter, otpVerifyLimiter, otpResendLimiter } = require('../middleware/rateLimit');
const { env } = require('../config/env');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_ROUNDS = 12;

function deviceLabelFromUA(ua = '') {
  // Rough, dependency-free UA summary — good enough for a human-readable label.
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Unknown browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : 'Unknown OS';
  return `${browser} on ${os}`;
}

// ---------------------------------------------------------------------------
// POST /api/auth/signup
// ---------------------------------------------------------------------------
router.post('/signup', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!password || password.length < 10) return res.status(400).json({ error: 'Password must be at least 10 characters.' });

    const existing = await users.findByEmail(email.toLowerCase());
    if (existing) return res.status(409).json({ error: 'An account with this email already exists.' });

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await users.createUser({ email: email.toLowerCase(), passwordHash });

    // Standard signup email-verification token (separate from login OTPs).
    const rawToken = uuidv4();
    store.insert('email_verification_tokens', {
      id: uuidv4(),
      user_id: user.id,
      token_hash: sha256Hex(rawToken),
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      used_at: null,
      created_at: new Date().toISOString(),
    });
    const verifyUrl = `${env.APP_BASE_URL}/signin?verify=${rawToken}&uid=${user.id}`;
    await sendEmail({
      to: user.email,
      subject: 'Verify your email',
      html: `<p>Welcome! Confirm your email to finish setting up your account:</p>
             <p><a href="${verifyUrl}">${verifyUrl}</a></p>
             <p>This link expires in 24 hours.</p>`,
    });

    res.status(201).json({ message: 'Account created. Check your email to verify your address, then connect a storage provider.', userId: user.id });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/verify-email
// ---------------------------------------------------------------------------
router.post('/verify-email', async (req, res, next) => {
  try {
    const { userId, token } = req.body || {};
    if (!userId || !token) return res.status(400).json({ error: 'Missing verification details.' });

    const nowIso = new Date().toISOString();
    const tokenRecord = store.findOne(
      'email_verification_tokens',
      (t) => t.user_id === userId && t.token_hash === sha256Hex(token) && !t.used_at && t.expires_at > nowIso
    );
    if (!tokenRecord) return res.status(400).json({ error: 'This verification link is invalid or has expired.' });

    store.update('email_verification_tokens', tokenRecord.id, { used_at: nowIso });
    await users.markEmailVerified(userId);

    res.json({ message: 'Email verified. You can now sign in.' });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/signin  — step 1: password check + trusted-device check
// ---------------------------------------------------------------------------
router.post('/signin', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Enter your email and password.' });

    const user = await users.findByEmail(email.toLowerCase());
    // Constant-shape response whether or not the account exists, to avoid
    // leaking which emails are registered.
    const genericError = { error: 'Incorrect email or password.' };
    if (!user) return res.status(401).json(genericError);

    const passwordOk = await bcrypt.compare(password, user.password_hash);
    if (!passwordOk) return res.status(401).json(genericError);

    // Check trusted-device cookie.
    const trustCookie = req.cookies?.[TRUSTED_DEVICE_COOKIE];
    const trustPayload = trustCookie ? verifyTrustedDevice(trustCookie) : null;
    if (trustPayload) {
      const record = await trustedDevices.findActiveById(trustPayload.did);
      if (record && record.user_id === user.id && safeEqual(sha256Hex(trustCookie), record.trust_token_hash)) {
        // Trusted and not expired/revoked — skip OTP entirely.
        res.cookie(SESSION_COOKIE, signSession(user.id), {
          ...cookieBaseOptions,
          maxAge: env.SESSION_IDLE_TIMEOUT_MINUTES * 60 * 1000,
        });
        return res.json({ status: 'signed_in', requiresOtp: false });
      }
    }

    // Not trusted — issue a fresh OTP and email it.
    const deviceFingerprint = fingerprintRequest(req);
    await otpStore.invalidatePendingOtps(user.id, deviceFingerprint);
    const code = generateOtpCode();
    await otpStore.createOtp({ userId: user.id, codeHash: sha256Hex(code), deviceFingerprint });

    const { subject, html } = otpEmail(code, env.OTP_TTL_MINUTES);
    await sendEmail({ to: user.email, subject, html });

    await securityLog.record({
      userId: user.id,
      userEmail: user.email,
      eventType: 'new_device_login',
      detail: { userAgent: req.headers['user-agent'] },
      ipAddress: req.ip,
    });

    // Short-lived pending-auth token identifies "who is mid-login" without
    // granting any access — required by the OTP-verify endpoint below.
    res.cookie('pending_uid', user.id, { ...cookieBaseOptions, maxAge: env.OTP_TTL_MINUTES * 60 * 1000 });

    res.json({ status: 'otp_required', requiresOtp: true, message: 'Enter the 6-character code we emailed you.' });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/verify-otp — step 2
// ---------------------------------------------------------------------------
router.post('/verify-otp', otpVerifyLimiter, async (req, res, next) => {
  try {
    const { code, trustDevice } = req.body || {};
    const userId = req.cookies?.pending_uid;
    if (!userId) return res.status(400).json({ error: 'Your sign-in attempt expired. Please sign in again.' });
    if (!code || code.length !== 6) return res.status(400).json({ error: 'Enter the 6-character code.' });

    const deviceFingerprint = fingerprintRequest(req);
    const otp = await otpStore.getActiveOtp(userId, deviceFingerprint);
    const user = await users.findById(userId);

    if (!otp || !user) {
      return res.status(400).json({ error: 'This code has expired. Request a new one.' });
    }

    const matches = safeEqual(sha256Hex(code.toUpperCase()), otp.code_hash);
    if (!matches) {
      const updated = await otpStore.incrementAttempt(otp.id);
      if (updated.attempt_count >= updated.max_attempts) {
        await otpStore.lockOtp(otp.id);
        await securityLog.record({
          userId: user.id,
          userEmail: user.email,
          eventType: 'otp_failed_multiple',
          ipAddress: req.ip,
        });
        return res.status(429).json({ error: 'Too many incorrect attempts. Request a new code to try again.' });
      }
      return res.status(400).json({ error: 'Incorrect code, please try again.', attemptsRemaining: updated.max_attempts - updated.attempt_count });
    }

    await otpStore.consumeOtp(otp.id);
    res.clearCookie('pending_uid', { path: '/' });

    // Grant session.
    res.cookie(SESSION_COOKIE, signSession(user.id), {
      ...cookieBaseOptions,
      maxAge: env.SESSION_IDLE_TIMEOUT_MINUTES * 60 * 1000,
    });

    // Optional: mark this device trusted for TRUSTED_DEVICE_DAYS.
    if (trustDevice === true) {
      const record = await trustedDevices.createTrustedDevice({
        userId: user.id,
        deviceFingerprint,
        deviceLabel: deviceLabelFromUA(req.headers['user-agent']),
        ipAddress: req.ip,
        trustTokenHash: 'pending', // placeholder, replaced below once we have the signed token
      });
      const trustToken = signTrustedDevice(record.id);
      store.update('trusted_devices', record.id, { trust_token_hash: sha256Hex(trustToken) });

      res.cookie(TRUSTED_DEVICE_COOKIE, trustToken, {
        ...cookieBaseOptions,
        maxAge: env.TRUSTED_DEVICE_DAYS * 24 * 60 * 60 * 1000,
      });

      await securityLog.record({
        userId: user.id,
        userEmail: user.email,
        eventType: 'trusted_device_added',
        ipAddress: req.ip,
      });
    }

    res.json({ status: 'signed_in' });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/resend-otp
// ---------------------------------------------------------------------------
router.post('/resend-otp', otpResendLimiter, async (req, res, next) => {
  try {
    const userId = req.cookies?.pending_uid;
    if (!userId) return res.status(400).json({ error: 'Your sign-in attempt expired. Please sign in again.' });

    const user = await users.findById(userId);
    if (!user) return res.status(400).json({ error: 'Your sign-in attempt expired. Please sign in again.' });

    const deviceFingerprint = fingerprintRequest(req);

    const recent = await otpStore.getMostRecentOtp(userId, deviceFingerprint);
    if (recent) {
      const secondsSince = (Date.now() - new Date(recent.created_at).getTime()) / 1000;
      if (secondsSince < env.OTP_RESEND_COOLDOWN_SECONDS) {
        return res.status(429).json({
          error: `Please wait ${Math.ceil(env.OTP_RESEND_COOLDOWN_SECONDS - secondsSince)}s before requesting another code.`,
        });
      }
    }

    await otpStore.invalidatePendingOtps(userId, deviceFingerprint);
    const code = generateOtpCode();
    await otpStore.createOtp({ userId, codeHash: sha256Hex(code), deviceFingerprint });

    const { subject, html } = otpEmail(code, env.OTP_TTL_MINUTES);
    await sendEmail({ to: user.email, subject, html });

    res.json({ message: 'A new code has been sent to your email.' });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/signout
// ---------------------------------------------------------------------------
router.post('/signout', (req, res) => {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ message: 'Signed out.' });
});

// ---------------------------------------------------------------------------
// GET /api/auth/me
// ---------------------------------------------------------------------------
router.get('/me', requireAuth, (req, res) => {
  res.json({ id: req.user.id, email: req.user.email, emailVerified: !!req.user.email_verified_at });
});

// ---------------------------------------------------------------------------
// POST /api/auth/change-password
// ---------------------------------------------------------------------------
router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!newPassword || newPassword.length < 10) return res.status(400).json({ error: 'New password must be at least 10 characters.' });

    const ok = await bcrypt.compare(currentPassword || '', req.user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Current password is incorrect.' });

    const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await users.updatePassword(req.user.id, newHash);

    await securityLog.record({
      userId: req.user.id,
      userEmail: req.user.email,
      eventType: 'password_changed',
      ipAddress: req.ip,
    });

    res.json({ message: 'Password updated.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
