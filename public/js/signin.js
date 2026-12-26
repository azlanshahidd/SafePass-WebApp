const passwordStep = document.getElementById('password-step');
const otpStep = document.getElementById('otp-step');
const passwordForm = document.getElementById('password-form');
const otpForm = document.getElementById('otp-form');
const alertPassword = document.getElementById('alert-password');
const alertOtp = document.getElementById('alert-otp');
const tumblers = Array.from(document.querySelectorAll('#otp-tumblers input'));
const resendBtn = document.getElementById('resend-btn');

function showAlert(el, message, type) {
  el.textContent = message;
  el.className = `form-alert show ${type}`;
}
function hideAlert(el) {
  el.className = 'form-alert';
}

// --- Step 1: password ---
passwordForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideAlert(alertPassword);
  const submitBtn = passwordForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  try {
    const data = await api.post('/api/auth/signin', { email, password });
    if (data.requiresOtp) {
      passwordStep.style.display = 'none';
      otpStep.style.display = 'block';
      tumblers[0].focus();
      startResendCooldown(60);
    } else {
      window.location.href = '/app.html';
    }
  } catch (err) {
    showAlert(alertPassword, err.message, 'error');
  } finally {
    submitBtn.disabled = false;
  }
});

// --- OTP tumbler UX: auto-advance / backspace / paste ---
tumblers.forEach((input, i) => {
  input.addEventListener('input', () => {
    input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (input.value && i < tumblers.length - 1) tumblers[i + 1].focus();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Backspace' && !input.value && i > 0) tumblers[i - 1].focus();
  });
  input.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = (e.clipboardData.getData('text') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    text.split('').slice(0, tumblers.length).forEach((ch, idx) => { tumblers[idx].value = ch; });
    tumblers[Math.min(text.length, tumblers.length - 1)].focus();
  });
});

// --- Step 2: verify code ---
otpForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideAlert(alertOtp);
  const code = tumblers.map((t) => t.value).join('');
  if (code.length !== 6) {
    showAlert(alertOtp, 'Enter all 6 characters of the code.', 'error');
    return;
  }
  const submitBtn = otpForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  try {
    await api.post('/api/auth/verify-otp', {
      code,
      trustDevice: document.getElementById('trust-device').checked,
    });
    window.location.href = '/app.html';
  } catch (err) {
    // Always show an explicit error — never a blank/empty success state.
    showAlert(alertOtp, err.message, 'error');
    const tumblerRow = document.getElementById('otp-tumblers');
    tumblerRow.classList.remove('shake');
    void tumblerRow.offsetWidth; // restart animation if triggered twice in a row
    tumblerRow.classList.add('shake');
    tumblers.forEach((t) => (t.value = ''));
    tumblers[0].focus();
    submitBtn.disabled = false;
  }
});

// --- Resend with cooldown ---
let cooldownTimer = null;
function startResendCooldown(seconds) {
  resendBtn.disabled = true;
  let remaining = seconds;
  resendBtn.textContent = `Resend code (${remaining}s)`;
  clearInterval(cooldownTimer);
  cooldownTimer = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      clearInterval(cooldownTimer);
      resendBtn.disabled = false;
      resendBtn.textContent = 'Resend code';
    } else {
      resendBtn.textContent = `Resend code (${remaining}s)`;
    }
  }, 1000);
}

resendBtn.addEventListener('click', async () => {
  hideAlert(alertOtp);
  try {
    const data = await api.post('/api/auth/resend-otp', {});
    showAlert(alertOtp, data.message || 'A new code was sent.', 'success');
    startResendCooldown(60);
  } catch (err) {
    showAlert(alertOtp, err.message, 'error');
  }
});
