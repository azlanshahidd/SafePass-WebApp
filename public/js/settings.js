const ALL_PROVIDERS = ['google', 'dropbox', 'pcloud'];

const EVENT_LABELS = {
  new_device_login:      'Sign-in from a new device',
  trusted_device_added:  'Device marked as trusted',
  password_changed:      'Password changed',
  provider_connected:    'Storage provider connected',
  provider_disconnected: 'Storage provider disconnected',
  otp_failed_multiple:   'Multiple failed code attempts',
};

// Panels that exist and the loader to call when first shown
const PANELS = {
  storage:  loadProviders,
  devices:  loadDevices,
  log:      loadLog,
  password: () => {}, // no async load needed
};

// Track which panels have been loaded so we don't double-fetch
const loaded = new Set();

async function requireSession() {
  try { await api.get('/api/auth/me'); } catch { window.location.href = '/signin.html'; }
}

// --- Panel switching ---
function showPanel(id) {
  if (!PANELS[id]) id = 'storage';

  // Update nav buttons
  document.querySelectorAll('.settings-nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-panel') === id);
  });

  // Swap visible panel
  document.querySelectorAll('.settings-panel').forEach((el) => {
    el.style.display = el.id === `panel-${id}` ? 'block' : 'none';
  });

  // Load data the first time this panel is shown
  if (!loaded.has(id)) {
    loaded.add(id);
    PANELS[id]();
  }

  // Keep URL hash in sync without adding a history entry on first load
  const hash = `#${id}`;
  if (location.hash !== hash) history.replaceState(null, '', hash);
}

// Nav clicks
document.getElementById('settings-nav-list').addEventListener('click', (e) => {
  const btn = e.target.closest('.settings-nav-btn');
  if (!btn) return;
  showPanel(btn.getAttribute('data-panel'));
});

// Back / forward navigation
window.addEventListener('hashchange', () => {
  showPanel(location.hash.slice(1));
});

// --- Connected storage ---
async function loadProviders() {
  const { connections } = await api.get('/api/settings/providers');
  const wrap = document.getElementById('providers-list');

  wrap.innerHTML = ALL_PROVIDERS.map((p) => {
    const conn = connections.find((c) => c.provider === p);
    if (conn) {
      return `
        <div class="list-row">
          <div>
            <div class="title"><span class="logo">${PROVIDER_LOGOS[p]}</span>${PROVIDER_LABELS[p]}</div>
            <div class="meta">${escapeHtml(conn.account_label || 'Connected')} · since ${new Date(conn.connected_at).toLocaleDateString()}</div>
          </div>
          <div style="display:flex; align-items:center; gap:12px;">
            <span class="pill connected">Connected</span>
            <button class="btn btn-danger" data-disconnect="${p}">Disconnect</button>
          </div>
        </div>`;
    }
    return `
      <div class="list-row">
        <div class="title"><span class="logo">${PROVIDER_LOGOS[p]}</span>${PROVIDER_LABELS[p]}</div>
        <a class="btn btn-outline" href="/api/providers/${p}/connect">Connect</a>
      </div>`;
  }).join('');

  wrap.querySelectorAll('[data-disconnect]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const provider = btn.getAttribute('data-disconnect');
      if (!confirm(`Disconnect ${PROVIDER_LABELS[provider]}? You can also revoke access directly from ${PROVIDER_LABELS[provider]}'s own settings.`)) return;
      btn.disabled = true;
      try {
        const data = await api.del(`/api/settings/providers/${provider}`);
        if (data.revokeUrl) {
          alert(`${PROVIDER_LABELS[provider]} disconnected. For extra peace of mind, you can also review access here: ${data.revokeUrl}`);
        }
        loaded.delete('storage');
        loadProviders();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    });
  });
}

// --- Trusted devices ---
async function loadDevices() {
  const { devices } = await api.get('/api/settings/trusted-devices');
  const wrap = document.getElementById('devices-list');
  const active = devices.filter((d) => !d.revoked_at && new Date(d.expires_at) > new Date());

  if (active.length === 0) {
    wrap.innerHTML = `<p style="font-size:14px; color:var(--text-faint); margin:0;">No trusted devices. Every sign-in currently requires a one-time code.</p>`;
    return;
  }

  wrap.innerHTML = active.map((d) => `
    <div class="list-row">
      <div>
        <div class="title">${escapeHtml(d.device_label || 'Unknown device')} <span class="pill wax-seal" style="margin-left:6px;">Trusted</span></div>
        <div class="meta">Added ${new Date(d.created_at).toLocaleDateString()} · expires ${new Date(d.expires_at).toLocaleDateString()}${d.ip_address ? ` · ${d.ip_address}` : ''}</div>
      </div>
      <button class="btn btn-danger" data-revoke="${d.id}">Revoke</button>
    </div>
  `).join('');

  wrap.querySelectorAll('[data-revoke]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await api.del(`/api/settings/trusted-devices/${btn.getAttribute('data-revoke')}`);
        loaded.delete('devices');
        loadDevices();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    });
  });
}

document.getElementById('revoke-all-btn').addEventListener('click', async () => {
  if (!confirm('Revoke every trusted device on this account? All devices will need a password and code next time.')) return;
  try {
    await api.del('/api/settings/trusted-devices');
    loaded.delete('devices');
    loadDevices();
  } catch (err) {
    alert(err.message);
  }
});

// --- Security log ---
async function loadLog() {
  const { events } = await api.get('/api/settings/security-log');
  const wrap = document.getElementById('log-list');
  if (events.length === 0) {
    wrap.innerHTML = `<p style="font-size:14px; color:var(--text-faint); margin:0;">No security events yet.</p>`;
    return;
  }
  wrap.innerHTML = events.map((e) => {
    const meta = [];
    if (e.ip_address) meta.push(`IP: ${escapeHtml(e.ip_address)}`);
    if (e.detail?.provider) meta.push(`Provider: ${escapeHtml(e.detail.provider)}`);
    if (e.detail?.device_label) meta.push(`Device: ${escapeHtml(e.detail.device_label)}`);
    if (e.detail?.user_agent) meta.push(`Browser: ${escapeHtml(e.detail.user_agent)}`);
    return `
      <div class="log-row">
        <div>
          <span>${EVENT_LABELS[e.event_type] || e.event_type}</span>
          ${meta.length ? `<div class="meta">${meta.join(' · ')}</div>` : ''}
        </div>
        <span class="when">${new Date(e.created_at).toLocaleString()}</span>
      </div>`;
  }).join('');
}

// --- Change password ---
document.getElementById('password-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const alertBox = document.getElementById('password-alert');
  alertBox.className = 'form-alert';

  const newPassword = document.getElementById('new-password').value;
  const confirmPassword = document.getElementById('confirm-password').value;

  if (newPassword !== confirmPassword) {
    alertBox.textContent = 'New passwords do not match.';
    alertBox.className = 'form-alert show error';
    return;
  }

  try {
    const data = await api.post('/api/auth/change-password', {
      currentPassword: document.getElementById('current-password').value,
      newPassword,
    });
    alertBox.textContent = data.message;
    alertBox.className = 'form-alert show success';
    e.target.reset();
    // Refresh security log if it was already loaded
    if (loaded.has('log')) { loaded.delete('log'); loadLog(); }
  } catch (err) {
    alertBox.textContent = err.message;
    alertBox.className = 'form-alert show error';
  }
});

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// --- Eye toggle for password fields ---
document.querySelectorAll('.eye-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.getAttribute('data-target'));
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    btn.innerHTML = isHidden
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  });
});

(async function init() {
  await requireSession();
  // Read hash from URL, default to storage
  const initial = location.hash.slice(1) || 'storage';
  showPanel(initial);

  document.querySelectorAll('.js-signout').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try { sessionStorage.clear(); } catch {}
      await api.post('/api/auth/signout', {});
      window.location.href = '/signin.html';
    });
  });
})();
