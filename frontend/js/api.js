// API wrapper — all frontend calls go through here.
// Base path is relative so the frontend works behind the same origin as the backend.
const API_BASE = '/api';
const TOKEN_KEY = 'shopnaija_token';

const api = {
  getToken() { return localStorage.getItem(TOKEN_KEY); },
  setToken(token) { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); },

  async request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const token = this.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, { ...options, headers });
    } catch (networkError) {
      const err = new Error('Cannot reach the store server. Check your connection and try again.');
      err.code = 'NETWORK_ERROR';
      throw err;
    }

    let data = null;
    const text = await response.text();
    if (text) { try { data = JSON.parse(text); } catch { data = { message: text }; } }

    if (!response.ok) {
      const err = new Error((data && (data.message || data.error)) || `Request failed (${response.status})`);
      err.status = response.status;
      err.data = data;
      if (response.status === 401) this.setToken(null);
      throw err;
    }
    return data;
  },

  get(path) { return this.request(path); },
  post(path, body) { return this.request(path, { method: 'POST', body: JSON.stringify(body || {}) }); },
  put(path, body) { return this.request(path, { method: 'PUT', body: JSON.stringify(body || {}) }); },
  delete(path) { return this.request(path, { method: 'DELETE' }); },
};

window.api = api;
