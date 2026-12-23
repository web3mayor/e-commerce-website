/* ShopNaija Admin — shared API client, auth guard and UI helpers.
   Token is stored in localStorage under 'shopnaija_token' (same key as the storefront).
   API base is '/api' so the admin works when served by the Express backend. */
(function () {
  'use strict';

  var API_BASE = '/api';
  var TOKEN_KEY = 'shopnaija_token';

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
  }
  function setToken(token) {
    try { localStorage.setItem(TOKEN_KEY, token); } catch (e) { /* storage unavailable */ }
  }
  function clearToken() {
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ }
  }

  /* Fetch wrapper: adds JSON headers + Bearer token, parses JSON,
     throws an Error with a readable message on failure. */
  function apiFetch(path, options) {
    options = options || {};
    var headers = Object.assign({}, options.headers || {});
    var token = getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;
    var isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (options.body && !isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    return fetch(API_BASE + path, Object.assign({}, options, { headers: headers }))
      .then(function (res) {
        return res.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
          if (!res.ok) {
            var message = (data && (data.message || data.error)) ||
              ('Request failed (' + res.status + '). Please try again.');
            var err = new Error(message);
            err.status = res.status;
            err.data = data;
            throw err;
          }
          return data;
        });
      })
      .catch(function (err) {
        if (err && err.status) throw err;
        throw new Error('Could not reach the server. Check that the backend is running and try again.');
      });
  }

  function formatNGN(value) {
    var n = Number(value) || 0;
    try {
      return new Intl.NumberFormat('en-NG', {
        style: 'currency', currency: 'NGN', maximumFractionDigits: 0
      }).format(n);
    } catch (e) {
      return '₦' + n.toLocaleString('en-NG');
    }
  }

  function formatDate(value) {
    if (!value) return '—';
    var d = new Date(value);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var toastTimer = null;
  function toast(message, isError) {
    var el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = 'show' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = ''; }, 3400);
  }

  function loadingHtml(text) {
    return '<div class="state"><div class="spinner"></div>' + escapeHtml(text || 'Loading…') + '</div>';
  }
  function errorHtml(message) {
    return '<div class="state error">' + escapeHtml(message || 'Something went wrong.') +
      '<br><button class="btn secondary small" style="margin-top:12px" onclick="location.reload()">Retry</button></div>';
  }
  function emptyHtml(message) {
    return '<div class="state">' + escapeHtml(message || 'Nothing here yet.') + '</div>';
  }

  function logout() {
    clearToken();
    location.href = 'login.html';
  }

  /* Auth guard: redirect to login if there is no token, then verify the
     signed-in user is an admin via GET /api/auth/me. Resolves with the user. */
  function requireAdmin() {
    if (!getToken()) {
      location.href = 'login.html';
      return Promise.reject(new Error('Not signed in'));
    }
    return apiFetch('/auth/me').then(function (data) {
      var user = (data && data.user) || data;
      if (!user || user.role !== 'admin') {
        clearToken();
        location.href = 'login.html?denied=1';
        throw new Error('Admin access required');
      }
      var slot = document.getElementById('admin-user');
      if (slot) slot.textContent = (user.name || 'Admin') + ' · ' + (user.email || '');
      return user;
    }).catch(function (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        clearToken();
        location.href = 'login.html';
      }
      throw err;
    });
  }

  /* Sidebar: highlight current page, mobile toggle, logout button. */
  function initShell() {
    var page = location.pathname.split('/').pop() || 'dashboard.html';
    document.querySelectorAll('.admin-nav a').forEach(function (a) {
      if (a.getAttribute('href') === page) a.classList.add('active');
    });
    var menuBtn = document.getElementById('menu-btn');
    var sidebar = document.getElementById('admin-sidebar');
    if (menuBtn && sidebar) {
      menuBtn.addEventListener('click', function () { sidebar.classList.toggle('open'); });
      sidebar.querySelectorAll('a').forEach(function (a) {
        a.addEventListener('click', function () { sidebar.classList.remove('open'); });
      });
    }
    var logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) logoutBtn.addEventListener('click', logout);
  }

  window.AdminAPI = {
    API_BASE: API_BASE,
    TOKEN_KEY: TOKEN_KEY,
    getToken: getToken,
    setToken: setToken,
    clearToken: clearToken,
    apiFetch: apiFetch,
    formatNGN: formatNGN,
    formatDate: formatDate,
    escapeHtml: escapeHtml,
    toast: toast,
    loadingHtml: loadingHtml,
    errorHtml: errorHtml,
    emptyHtml: emptyHtml,
    logout: logout,
    requireAdmin: requireAdmin,
    initShell: initShell
  };
})();
