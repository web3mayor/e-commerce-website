// Authentication, profile, addresses, and order history.
function returnUrl() {
  const ret = new URLSearchParams(location.search).get('return');
  // Only allow local relative returns to avoid open redirects.
  return ret && /^[a-z0-9\-_./?=&%]+$/i.test(ret) && !ret.startsWith('//') ? ret : 'account.html';
}

function requireLogin() {
  if (!api.getToken()) {
    location.href = `login.html?return=${encodeURIComponent(location.pathname.split('/').pop() + location.search)}`;
    return false;
  }
  return true;
}

async function handleAuthForm(formId, endpoint, buildBody, successMessage) {
  const form = document.getElementById(formId);
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = 'Please wait…';
    try {
      const data = await api.post(endpoint, buildBody(form));
      if (data.token) api.setToken(data.token);
      toast(successMessage);
      location.href = returnUrl();
    } catch (err) {
      toast(err.message, true);
      btn.disabled = false;
      btn.textContent = original;
    }
  });
}

function initAuthPages() {
  handleAuthForm('register-form', '/auth/register', (form) => ({
    name: form.name.value.trim(),
    email: form.email.value.trim(),
    password: form.password.value,
  }), 'Account created. Welcome to ShopNaija!');

  handleAuthForm('login-form', '/auth/login', (form) => ({
    email: form.email.value.trim(),
    password: form.password.value,
  }), 'Welcome back!');

  const forgot = document.getElementById('forgot-form');
  if (forgot) {
    forgot.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = forgot.querySelector('button[type="submit"]');
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        await api.post('/auth/forgot-password', { email: forgot.email.value.trim() });
        toast('If that email is registered, a password reset link has been sent.');
        forgot.reset();
      } catch (err) { toast(err.message, true); }
      btn.disabled = false; btn.textContent = 'Send reset link';
    });
  }

  const reset = document.getElementById('reset-form');
  if (reset) {
    const token = new URLSearchParams(location.search).get('token');
    if (!token) {
      reset.innerHTML = emptyState('Invalid reset link', 'This password reset link is missing its token. Request a new one.', 'forgot-password.html', 'Request reset link');
    } else {
      reset.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (reset.password.value !== reset.confirm.value) { toast('Passwords do not match.', true); return; }
        const btn = reset.querySelector('button[type="submit"]');
        btn.disabled = true; btn.textContent = 'Resetting…';
        try {
          await api.post('/auth/reset-password', { token, password: reset.password.value });
          toast('Password reset successful. Please log in.');
          location.href = 'login.html';
        } catch (err) {
          toast(err.message, true);
          btn.disabled = false; btn.textContent = 'Reset password';
        }
      });
    }
  }
}

window.logout = () => {
  api.setToken(null);
  toast('You have been logged out.');
  location.href = 'index.html';
};

/* ---------------- Account page ---------------- */
async function loadAccount() {
  const wrap = document.getElementById('account-wrap');
  if (!wrap || !requireLogin()) return;
  wrap.innerHTML = loadingState('Loading your account…');
  try {
    const [meData, addrData] = await Promise.all([
      api.get('/auth/me'),
      api.get('/auth/addresses').catch(() => ({ addresses: [] })),
    ]);
    const user = meData.user || meData;
    const addresses = addrData.addresses || addrData || [];
    wrap.innerHTML = `
    <div class="two-col">
      <div>
        <div class="panel mb">
          <h2 style="color:var(--green)">Profile</h2>
          <form id="profile-form" class="mt">
            <div class="field"><label>Full name</label><input name="name" required value="${escapeHtml(user.name || '')}"></div>
            <div class="field mt"><label>Email</label><input name="email" type="email" required value="${escapeHtml(user.email || '')}"></div>
            <div class="field mt"><label>Phone</label><input name="phone" value="${escapeHtml(user.phone || '')}" placeholder="+234…"></div>
            <button class="btn mt" type="submit">Save profile</button>
          </form>
        </div>
        <div class="panel">
          <h2 style="color:var(--green)">Saved addresses</h2>
          <div id="address-list" class="mt">
            ${addresses.length ? addresses.map(addressCard).join('') : '<p class="muted">No saved addresses yet.</p>'}
          </div>
          <form id="address-form" class="mt">
            <h3>Add an address</h3>
            <div class="form-grid mt">
              <div class="field"><label>Full name</label><input name="fullName" required></div>
              <div class="field"><label>Phone</label><input name="phone" required></div>
              <div class="field full"><label>Address</label><input name="address" required></div>
              <div class="field"><label>City</label><input name="city" required></div>
              <div class="field"><label>State</label><input name="state" required></div>
            </div>
            <button class="btn mt" type="submit">Save address</button>
          </form>
        </div>
      </div>
      <aside class="panel">
        <h3 style="color:var(--green)">${escapeHtml(user.name || 'Customer')}</h3>
        <p class="muted">${escapeHtml(user.email || '')}</p>
        <div class="mt" style="display:grid;gap:10px">
          <a class="btn ghost" href="orders.html">My orders</a>
          <a class="btn ghost" href="cart.html">My cart</a>
          <button class="btn danger" onclick="logout()">Log out</button>
        </div>
      </aside>
    </div>`;

    document.getElementById('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      try {
        await api.put('/auth/profile', { name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim() });
        toast('Profile updated.');
      } catch (err) { toast(err.message, true); }
    });

    document.getElementById('address-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      try {
        await api.post('/auth/addresses', {
          fullName: form.fullName.value.trim(), phone: form.phone.value.trim(),
          address: form.address.value.trim(), city: form.city.value.trim(), state: form.state.value.trim(),
        });
        toast('Address saved.');
        loadAccount();
      } catch (err) { toast(err.message, true); }
    });
  } catch (err) {
    if (err.status === 401) { requireLogin(); return; }
    wrap.innerHTML = errorState(err.message, 'loadAccount');
  }
}

function addressCard(a) {
  return `<div class="review">
    <b>${escapeHtml(a.fullName || '')}</b>
    <p class="muted">${escapeHtml(a.address || '')}, ${escapeHtml(a.city || '')}, ${escapeHtml(a.state || '')}<br>${escapeHtml(a.phone || '')}</p>
    <button class="btn small danger mt" onclick="deleteAddress('${a._id}')">Delete</button>
  </div>`;
}

window.deleteAddress = async (id) => {
  if (!confirm('Delete this address?')) return;
  try { await api.delete(`/auth/addresses/${encodeURIComponent(id)}`); toast('Address deleted.'); loadAccount(); }
  catch (err) { toast(err.message, true); }
};

/* ---------------- Orders page ---------------- */
const ORDER_STEPS = ['pending payment', 'paid', 'processing', 'shipped', 'delivered'];

function orderTracking(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'cancelled') return '<p style="color:var(--danger);font-weight:700" class="mt">This order was cancelled.</p>';
  const current = Math.max(0, ORDER_STEPS.indexOf(s));
  return `<div class="track">${ORDER_STEPS.map((step, i) =>
    `<div class="track-step ${i <= current ? 'done' : ''}">${step.replace('pending payment', 'Pending')}</div>`).join('')}</div>`;
}

async function loadOrders() {
  const wrap = document.getElementById('orders-wrap');
  if (!wrap || !requireLogin()) return;
  wrap.innerHTML = loadingState('Loading your orders…');
  try {
    const data = await api.get('/orders/my');
    const orders = data.orders || data || [];
    if (!orders.length) {
      wrap.innerHTML = emptyState('No orders yet', 'When you place an order, it will appear here with tracking.', 'shop.html', 'Start shopping');
      return;
    }
    wrap.innerHTML = orders.map((o) => `
    <article class="order-card">
      <div style="display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap">
        <div><b>Order ${escapeHtml(o.reference || o._id)}</b>
        <div class="muted">${o.createdAt ? new Date(o.createdAt).toLocaleString('en-NG') : ''}</div></div>
        <span class="status ${escapeHtml(String(o.status || '').toLowerCase())}">${escapeHtml(o.status || 'pending payment')}</span>
      </div>
      ${orderTracking(o.status)}
      <div class="mt">
        ${(o.items || []).map((i) => `
          <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)">
            <span>${escapeHtml(i.name)} × ${i.quantity}</span><b>${formatNGN(i.price * i.quantity)}</b>
          </div>`).join('')}
      </div>
      <div class="summary-row"><span>Subtotal</span><span>${formatNGN(o.subtotal)}</span></div>
      ${o.discount ? `<div class="summary-row"><span>Discount</span><span>−${formatNGN(o.discount)}</span></div>` : ''}
      <div class="summary-row"><span>Delivery</span><span>${o.deliveryFee ? formatNGN(o.deliveryFee) : 'Free'}</span></div>
      <div class="summary-row total"><span>Total</span><span>${formatNGN(o.total)}</span></div>
    </article>`).join('');
  } catch (err) {
    if (err.status === 401) { requireLogin(); return; }
    wrap.innerHTML = errorState(err.message, 'loadOrders');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initAuthPages();
  if (document.getElementById('account-wrap')) loadAccount();
  if (document.getElementById('orders-wrap')) loadOrders();
});
