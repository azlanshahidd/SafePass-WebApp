const rateLimit = require('express-rate-limit');

// Applied to POST /api/auth/signin — slow down password-guessing.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
});

// Applied to POST /api/auth/verify-otp — slow down code-guessing at the network level
// (in addition to the per-code 5-attempt lockout enforced in the DB).
const otpVerifyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many code attempts. Please wait before trying again.' },
});

// Applied to POST /api/auth/resend-otp
const otpResendLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many code requests. Please wait before requesting another.' },
});

// Applied to POST /api/auth/request-password-reset
const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password reset requests. Please try again later.' },
});

module.exports = { loginLimiter, otpVerifyLimiter, otpResendLimiter, passwordResetLimiter };
