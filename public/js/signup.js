const form = document.getElementById('signup-form');
const alertBox = document.getElementById('alert');

function showAlert(message, type) {
  alertBox.textContent = message;
  alertBox.className = `form-alert show ${type}`;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  try {
    const data = await api.post('/api/auth/signup', { email, password });
    showAlert(data.message || 'Check your email to verify your address.', 'success');
    form.reset();
  } catch (err) {
    showAlert(err.message, 'error');
    submitBtn.disabled = false;
  }
});
