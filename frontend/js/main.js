// Shared helpers, navigation, cart badge, newsletter.
window.formatNGN = (amount) => '₦' + Number(amount || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 });

window.escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

window.toast = (message, isError = false) => {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = message;
  el.className = 'show' + (isError ? ' error' : '');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.className = ''; }, 3200);
};

window.loadingState = (label = 'Loading…') =>
  `<div class="state"><div class="spinner"></div><p>${label}</p></div>`;

window.errorState = (message, retryFnName) => `
  <div class="state">
    <h3>Something went wrong</h3>
    <p>${escapeHtml(message)}</p>
    ${retryFnName ? `<button class="btn" onclick="${retryFnName}()">Try again</button>` : ''}
  </div>`;

window.emptyState = (title, message, linkHref, linkLabel) => `
  <div class="state">
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(message)}</p>
    ${linkHref ? `<a class="btn" href="${linkHref}">${escapeHtml(linkLabel || 'Continue shopping')}</a>` : ''}
  </div>`;

window.stars = (rating) => {
  const full = Math.round(Number(rating) || 0);
  return '★★★★★'.slice(0, full) + '☆☆☆☆☆'.slice(0, 5 - full);
};

window.updateCartBadge = () => {
  document.querySelectorAll('.cart-badge').forEach((badge) => {
    const count = window.cart ? cart.count() : 0;
    badge.textContent = count;
    badge.style.display = count ? 'flex' : 'none';
  });
};

window.productCard = (p) => {
  const discount = p.compareAtPrice && p.compareAtPrice > p.price
    ? Math.round((1 - p.price / p.compareAtPrice) * 100) : 0;
  const img = (p.images && p.images[0]) || 'assets/images/product-1.svg';
  const out = typeof p.stock === 'number' && p.stock <= 0;
  return `
  <article class="card fade-up">
    <a href="product.html?id=${encodeURIComponent(p._id)}"><img class="thumb" src="${escapeHtml(img)}" alt="${escapeHtml(p.name)}" loading="lazy"></a>
    <div class="card-body">
      <div>${discount ? `<span class="badge">-${discount}% off</span>` : ''} ${p.isNew ? '<span class="badge green">New</span>' : ''} ${out ? '<span class="badge red">Out of stock</span>' : ''}</div>
      <h3><a href="product.html?id=${encodeURIComponent(p._id)}">${escapeHtml(p.name)}</a></h3>
      <div class="rating">${stars(p.rating)} <small>(${p.reviewCount || 0})</small></div>
      <div class="price">${formatNGN(p.price)}${discount ? `<s>${formatNGN(p.compareAtPrice)}</s>` : ''}</div>
      <button class="btn small" ${out ? 'disabled' : ''} onclick="addToCartFromCard('${p._id}')">
        ${out ? 'Out of stock' : 'Add to cart'}
      </button>
    </div>
  </article>`;
};

// Product cache so card buttons can add without refetching.
window._productCache = {};
window.cacheProducts = (products) => (products || []).forEach((p) => { window._productCache[p._id] = p; });
window.addToCartFromCard = (id) => {
  const product = window._productCache[id];
  if (!product) { toast('Product unavailable. Please refresh.', true); return; }
  cart.add(product, 1);
  toast(`${product.name} added to cart`);
};

document.addEventListener('DOMContentLoaded', () => {
  // Mobile menu
  const menuBtn = document.querySelector('.menu-btn');
  const navLinks = document.querySelector('.nav-links');
  if (menuBtn && navLinks) menuBtn.addEventListener('click', () => navLinks.classList.toggle('open'));

  // Active nav link
  const page = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach((a) => {
    if (a.getAttribute('href') === page) a.classList.add('active');
  });

  // Account link label
  const accountLink = document.getElementById('account-link');
  if (accountLink) accountLink.textContent = api.getToken() ? 'My Account' : 'Login';

  updateCartBadge();

  // Newsletter (stored locally until a mailing-list backend is connected)
  const form = document.getElementById('newsletter-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = form.querySelector('input[type="email"]').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('Enter a valid email address.', true); return; }
      const list = JSON.parse(localStorage.getItem('shopnaija_newsletter') || '[]');
      if (!list.includes(email)) list.push(email);
      localStorage.setItem('shopnaija_newsletter', JSON.stringify(list));
      form.reset();
      toast('Thanks for subscribing! Watch your inbox for offers.');
    });
  }
});
