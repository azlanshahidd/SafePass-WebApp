// Small fetch wrapper: always sends/receives JSON, always includes cookies,
// and normalizes error handling so page scripts stay short.
const api = {
  async post(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body || {}),
    });
    return api._handle(res);
  },
  async get(path) {
    const res = await fetch(path, { credentials: 'include' });
    return api._handle(res);
  },
  async del(path) {
    const res = await fetch(path, { method: 'DELETE', credentials: 'include' });
    return api._handle(res);
  },
  async upload(path, formData) {
    const res = await fetch(path, { method: 'POST', credentials: 'include', body: formData });
    return api._handle(res);
  },
  async _handle(res) {
    let data = null;
    try { data = await res.json(); } catch { /* no body */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  },
};
