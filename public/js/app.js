const ALL_PROVIDERS = ['google', 'dropbox', 'pcloud'];

let currentProvider = '';
let currentQuery = '';
let connectedProviders = [];
let searchDebounce = null;

// Folder navigation stack: array of { id, name, provider }
let folderStack = [];

const tableEl = document.getElementById('file-table');
const tbody = document.getElementById('file-table-body');
const emptyState = document.getElementById('empty-state');
const breadcrumbEl = document.getElementById('breadcrumb');

// --- Session cache ---
// Key includes provider + query so switching filters still feels instant
function cacheKey() {
  return `files_cache__${currentProvider}__${currentQuery}__${folderStack.map(f => f.id).join(',')}`;
}
function saveCache(data) {
  try { sessionStorage.setItem(cacheKey(), JSON.stringify(data)); } catch {}
}
function loadCache() {
  try { const raw = sessionStorage.getItem(cacheKey()); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

async function requireSession() {
  try {
    await api.get('/api/auth/me');
  } catch {
    window.location.href = '/signin.html';function formatSize(bytes) {
  if (bytes === null || bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let i = -1;
  do { val /= 1024; i++; } while (val >= 1024 && i < units.length - 1);
  return `${val.toFixed(1)} ${units[i]}`;
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function fileIconSvg(isFolder) {
  return isFolder
    ? '<svg class="file-icon" viewBox="0 0 24 24" fill="none"><path d="M3 7a1 1 0 011-1h5l2 2h9a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V7z" stroke="currentColor" stroke-width="1.6"/></svg>'
    : '<svg class="file-icon" viewBox="0 0 24 24" fill="none"><path d="M6 2h9l5 5v15H6V2z" stroke="currentColor" stroke-width="1.6"/><path d="M15 2v5h5" stroke="currentColor" stroke-width="1.6"/></svg>';
}

async function loadFiles({ silent = false } = {}) {
  // Show cached data immediately so the UI isn't blank while we wait
  const cached = loadCache();
  if (cached && !silent) {
    if (cached.connectedProviders) {
      connectedProviders = cached.connectedProviders;
      updateCounts(cached.files, cached.connectedProviders);
    }
    renderBreadcrumb();
    renderFiles(cached.files, /* fromCache */ true);
  } else if (!silent) {
    emptyState.style.display = 'block';
    emptyState.innerHTML = '<h3>Loading your files…</h3>';
    tableEl.style.display = 'none';
  }

  const params = new URLSearchParams();
  if (currentProvider) params.set('provider', currentProvider);
  if (currentQuery) params.set('query', currentQuery);

  const currentFolder = folderStack[folderStack.length - 1];
  if (currentFolder) {
    params.set('folderId', currentFolder.id);
    params.set('provider', currentFolder.provider);
  }

  try {
    const data = await api.get(`/api/files?${params.toString()}`);
    if (data.connectedProviders) {
      connectedProviders = data.connectedProviders;
      updateCounts(data.files, data.connectedProviders);
    }
    saveCache(data);
    renderBreadcrumb();
    if (data.notConnected) {
      tableEl.style.display = 'none';
      emptyState.style.display = 'block';
      const providerName = PROVIDER_LABELS[currentProvider] || currentProvider;
      emptyState.innerHTML = `<h3>${providerName} isn't connected</h3><p>Head to <a href="/settings">Settings</a> to connect it.</p>`;
    } else {
      renderFiles(data.files);
    }
  } catch (err) {
    // If we already rendered cached data, don't wipe it with an error
    if (!cached) {
      emptyState.innerHTML = `<h3>Couldn't load your files</h3><p>${err.message}</p>`;
    }
  }
}

function updateCounts(files, providers) {
  // Only update counts when viewing "All files" — per-provider views don't change the totals
  if (currentProvider) return;
  document.getElementById('count-all').textContent = files.length;
  ['google', 'dropbox', 'pcloud'].forEach((p) => {
    const el = document.getElementById(`count-${p}`);
    if (el) el.textContent = providers.includes(p) ? files.filter((f) => f.provider === p).length : '–';
    // Show sidebar item only if provider is connected
    const btn = document.querySelector(`#provider-filter button[data-provider="${p}"]`);
    if (btn) btn.closest('li').style.display = providers.includes(p) ? '' : 'none';
  });
  document.dispatchEvent(new CustomEvent('providersUpdated'));
}

function renderBreadcrumb() {
  if (!breadcrumbEl) return;
  if (folderStack.length === 0) {
    breadcrumbEl.style.display = 'none';
    return;
  }
  breadcrumbEl.style.display = 'flex';
  const crumbs = [{ id: null, name: 'All files' }, ...folderStack];
  breadcrumbEl.innerHTML = crumbs.map((crumb, i) => {
    const isLast = i === crumbs.length - 1;
    return isLast
      ? `<span class="crumb crumb-current">${escapeHtml(crumb.name)}</span>`
      : `<button class="crumb crumb-link" data-crumb-index="${i}">${escapeHtml(crumb.name)}</button><span class="crumb-sep">›</span>`;
  }).join('');

  breadcrumbEl.querySelectorAll('[data-crumb-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.getAttribute('data-crumb-index'), 10);
      // idx 0 = "All files" root
      folderStack = idx === 0 ? [] : folderStack.slice(0, idx);
      loadFiles();
    });
  });
}

function renderFiles(files, fromCache = false) {
  if (!files || files.length === 0) {
    tableEl.style.display = 'none';
    emptyState.style.display = 'block';
    emptyState.innerHTML = connectedProviders.length === 0
      ? `<div class="connect-providers">
          <h3>Connect your storage</h3>
          <p>Choose a provider to get started</p>
          <div class="connect-chips">
            ${ALL_PROVIDERS.map((p) => `
              <a href="/api/providers/${p}/connect" class="connect-chip">
                <span class="logo">${PROVIDER_LOGOS[p] || ''}</span>
                <span>${PROVIDER_LABELS[p]}</span>
                <span class="connect-chip-btn">Connect</span>
              </a>
            `).join('')}
          </div>
        </div>`
      : `<h3>No files here</h3><p>Try a different search, or upload something new.</p>`;
    return;
  }

  emptyState.style.display = 'none';
  tableEl.style.display = 'table';
  tbody.innerHTML = files.map((f) => `
    <tr class="${f.isFolder ? 'folder-row' : ''}" ${f.isFolder ? `data-folder-id="${encodeURIComponent(f.id)}" data-folder-name="${escapeHtml(f.name)}" data-folder-provider="${f.provider}"` : ''}>
      <td>
        <div class="file-name-cell">
          ${fileIconSvg(f.isFolder)}
          <span>${escapeHtml(f.name)}</span>
          ${f.isFolder ? '<svg class="folder-chevron" viewBox="0 0 24 24" fill="none" width="14" height="14"><path d="M9 18l6-6-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}
        </div>
      </td>
      <td><span class="provider-badge"><span class="logo">${PROVIDER_LOGOS[f.provider] || ''}</span>${PROVIDER_LABELS[f.provider] || f.provider}</span></td>
      <td>${f.isFolder ? '—' : formatSize(f.size)}</td>
      <td>${formatDate(f.modifiedAt)}</td>
      <td>
        <div class="file-actions">
          ${f.isFolder ? '' : `<button class="icon-btn" data-download data-provider="${f.provider}" data-id="${encodeURIComponent(f.id)}">Download</button>`}
        </div>
      </td>
    </tr>
  `).join('');

  // Folder rows — click to navigate in
  tbody.querySelectorAll('.folder-row').forEach((row) => {
    row.addEventListener('click', () => {
      const id = decodeURIComponent(row.getAttribute('data-folder-id'));
      const name = row.getAttribute('data-folder-name');
      const provider = row.getAttribute('data-folder-provider');
      folderStack.push({ id, name, provider });
      loadFiles();
    });
  });

  // Download buttons — stop propagation so they don't bubble to folder rows
  tbody.querySelectorAll('[data-download]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const provider = btn.getAttribute('data-provider');
      const id = btn.getAttribute('data-id');
      window.location.href = `/api/files/download?provider=${provider}&fileId=${id}`;
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// --- Provider filter ---
document.getElementById('provider-filter').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-provider]');
  if (!btn) return;
  document.querySelectorAll('#provider-filter button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  currentProvider = btn.getAttribute('data-provider');
  folderStack = []; // reset folder nav when switching provider
  loadFiles();
});

// --- Search ---
document.getElementById('search-input').addEventListener('input', (e) => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    currentQuery = e.target.value.trim();
    folderStack = []; // reset folder nav when searching
    loadFiles();
  }, 350);
});

// --- Upload ---
const fileInput = document.getElementById('file-input');
const progressRow = document.getElementById('progress-row');
const dropOverlay = document.getElementById('drop-overlay');
const uploadModal = document.getElementById('upload-modal');
const uploadModalFilename = document.getElementById('upload-modal-filename');
const uploadModalProviders = document.getElementById('upload-modal-providers');

let pendingUploadFile = null;

// Show the provider-picker modal for a given file
function showProviderModal(file) {
  if (connectedProviders.length === 0) {
    progressRow.style.display = 'block';
    progressRow.textContent = 'Connect a storage provider in Settings before uploading.';
    return;
  }
  // If only one provider, skip the modal and upload directly
  if (connectedProviders.length === 1) {
    uploadFile(file, connectedProviders[0]);
    return;
  }
  pendingUploadFile = file;
  uploadModalFilename.textContent = file.name;
  uploadModalProviders.innerHTML = connectedProviders.map((p) => `
    <button class="upload-provider-btn" data-provider="${p}">
      <span class="logo">${PROVIDER_LOGOS[p] || ''}</span>
      ${PROVIDER_LABELS[p] || p}
    </button>
  `).join('');
  uploadModalProviders.querySelectorAll('.upload-provider-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const provider = btn.getAttribute('data-provider');
      closeProviderModal();
      uploadFile(pendingUploadFile, provider);
    });
  });
  uploadModal.style.display = 'flex';
}

function closeProviderModal() {
  uploadModal.style.display = 'none';
  pendingUploadFile = null;
}

document.getElementById('upload-modal-close').addEventListener('click', closeProviderModal);
document.querySelector('.upload-modal-backdrop').addEventListener('click', closeProviderModal);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeProviderModal(); });

// Topbar Upload button — opens file picker
document.getElementById('topbar-upload-btn').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) showProviderModal(fileInput.files[0]);
  fileInput.value = '';
});

// Full-page drag-and-drop
let dragCounter = 0;
document.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  dragCounter++;
  dropOverlay.classList.add('active');
});
document.addEventListener('dragleave', () => {
  dragCounter--;
  if (dragCounter <= 0) { dragCounter = 0; dropOverlay.classList.remove('active'); }
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  dragCounter = 0;
  dropOverlay.classList.remove('active');
  const file = e.dataTransfer.files[0];
  if (file) showProviderModal(file);
});

async function uploadFile(file, provider) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('provider', provider);

  progressRow.style.display = 'block';
  progressRow.textContent = `Uploading "${file.name}" to ${PROVIDER_LABELS[provider]}…`;

  try {
    await api.upload('/api/files/upload', formData);
    progressRow.textContent = `Uploaded "${file.name}" to ${PROVIDER_LABELS[provider]}.`;
    setTimeout(() => { progressRow.style.display = 'none'; }, 2500);
    // Clear cache so the file list refreshes from the server after upload
    try { sessionStorage.removeItem(cacheKey()); } catch {}
    loadFiles();
  } catch (err) {
    progressRow.textContent = `Upload failed: ${err.message}`;
  }
}

// --- Sign out ---
document.getElementById('topbar-signout-btn').addEventListener('click', async (e) => {
  e.preventDefault();
  try { sessionStorage.clear(); } catch {}
  await api.post('/api/auth/signout', {});
  window.location.href = '/signin.html';
});

(async function init() {
  // Fire session check and file load in parallel — don't wait for auth
  // before starting the fetch. If auth fails the redirect happens anyway.
  const [, ] = await Promise.all([
    requireSession(),
    loadFiles(),
  ]);
})();
