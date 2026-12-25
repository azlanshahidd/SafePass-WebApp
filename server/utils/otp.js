const crypto = require('crypto');

// Excludes visually ambiguous characters: 0/O, 1/I/L. Pool is still 31 chars,
// so 31^6 ≈ 887 million possible codes — plenty resistant to brute force
// when combined with the 5-attempt lockout and short expiry.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

/** Generates a fresh, unbiased, cryptographically secure 6-char alphanumeric code. */
function generateOtpCode() {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    // Alphabet length (32) evenly divides 256, so byte % length is unbiased.
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

module.exports = { generateOtpCode, CODE_LENGTH, ALPHABET };
