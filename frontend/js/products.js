// Home sections, shop listing, and product detail.
async function fetchProducts(params) {
  const query = new URLSearchParams(params).toString();
  const data = await api.get(`/products${query ? '?' + query : ''}`);
  cacheProducts(data.products);
  return data;
}

function renderGrid(el, products, emptyMessage) {
  if (!products.length) { el.innerHTML = emptyState('No products yet', emptyMessage, 'shop.html', 'Browse the shop'); return; }
  el.innerHTML = products.map(productCard).join('');
}

/* ---------------- Home ---------------- */
async function loadHomeSection(elementId, params, emptyMessage) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.innerHTML = loadingState('Loading products…');
  try {
    const data = await fetchProducts({ limit: 8, ...params });
    renderGrid(el, data.products, emptyMessage);
  } catch (err) {
    el.innerHTML = errorState(err.message, 'loadHome');
  }
}

async function loadCategories() {
  const el = document.getElementById('category-grid');
  if (!el) return;
  el.innerHTML = loadingState('Loading categories…');
  try {
    const categories = await api.get('/categories');
    const list = Array.isArray(categories) ? categories : categories.categories || [];
    if (!list.length) { el.innerHTML = emptyState('No categories yet', 'Categories will appear here once products are added.', 'shop.html', 'Browse all products'); return; }
    el.innerHTML = list.slice(0, 8).map((c) => `
      <a class="cat-card" href="shop.html?category=${encodeURIComponent(c.slug || c.name)}">
        <h3>${escapeHtml(c.name)}</h3><p>Shop now →</p>
      </a>`).join('');
  } catch (err) {
    el.innerHTML = errorState(err.message, 'loadHome');
  }
}

function loadHome() {
  loadCategories();
  loadHomeSection('featured-grid', { featured: true }, 'Featured products will appear here soon.');
  loadHomeSection('bestseller-grid', { bestSeller: true, sort: 'popular' }, 'Best sellers will appear here soon.');
  loadHomeSection('new-grid', { newArrival: true, sort: 'newest' }, 'New arrivals will appear here soon.');
}

/* ---------------- Shop ---------------- */
const shopState = { page: 1, limit: 12, pages: 1 };

async function loadShopCategories() {
  const select = document.getElementById('filter-category');
  if (!select) return;
  try {
    const categories = await api.get('/categories');
    const list = Array.isArray(categories) ? categories : categories.categories || [];
    list.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.slug || c.name;
      opt.textContent = c.name;
      select.appendChild(opt);
    });
    const preset = new URLSearchParams(location.search).get('category');
    if (preset) select.value = preset;
  } catch { /* category filter simply stays with "All categories" */ }
}

async function loadShop(append = false) {
  const grid = document.getElementById('shop-grid');
  const meta = document.getElementById('shop-meta');
  const moreBtn = document.getElementById('load-more');
  if (!grid) return;
  if (!append) grid.innerHTML = loadingState('Loading products…');

  const params = { page: shopState.page, limit: shopState.limit };
  const search = document.getElementById('filter-search').value.trim();
  const category = document.getElementById('filter-category').value;
  const minPrice = document.getElementById('filter-min').value;
  const maxPrice = document.getElementById('filter-max').value;
  const sort = document.getElementById('filter-sort').value;
  if (search) params.search = search;
  if (category) params.category = category;
  if (minPrice) params.minPrice = minPrice;
  if (maxPrice) params.maxPrice = maxPrice;
  if (sort) params.sort = sort;

  try {
    const data = await fetchProducts(params);
    shopState.pages = data.pages || 1;
    if (append) grid.insertAdjacentHTML('beforeend', data.products.map(productCard).join(''));
    else renderGrid(grid, data.products, 'No products match your filters. Try widening your search.');
    if (meta) meta.textContent = `${data.total ?? data.products.length} product(s) found`;
    if (moreBtn) moreBtn.style.display = shopState.page < shopState.pages ? 'inline-flex' : 'none';
  } catch (err) {
    grid.innerHTML = errorState(err.message, 'loadShop');
    if (moreBtn) moreBtn.style.display = 'none';
  }
}

function initShop() {
  const form = document.getElementById('shop-filters');
  if (!form) return;
  const presetSearch = new URLSearchParams(location.search).get('search');
  if (presetSearch) document.getElementById('filter-search').value = presetSearch;
  form.addEventListener('submit', (e) => { e.preventDefault(); shopState.page = 1; loadShop(); });
  ['filter-category', 'filter-sort'].forEach((id) =>
    document.getElementById(id).addEventListener('change', () => { shopState.page = 1; loadShop(); }));
  let debounce;
  document.getElementById('filter-search').addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => { shopState.page = 1; loadShop(); }, 400);
  });
  document.getElementById('clear-filters').addEventListener('click', () => {
    form.reset(); shopState.page = 1; loadShop();
  });
  document.getElementById('load-more').addEventListener('click', () => { shopState.page += 1; loadShop(true); });
  loadShopCategories().then(loadShop);
}

/* ---------------- Product detail ---------------- */
let currentProduct = null;

async function loadProduct() {
  const wrap = document.getElementById('product-detail');
  if (!wrap) return;
  const id = new URLSearchParams(location.search).get('id');
  if (!id) { wrap.innerHTML = emptyState('No product selected', 'Choose a product from the shop.', 'shop.html', 'Go to shop'); return; }
  wrap.innerHTML = loadingState('Loading product…');
  try {
    const data = await api.get(`/products/${encodeURIComponent(id)}`);
    currentProduct = data.product || data;
    cacheProducts([currentProduct]);
    renderProduct(currentProduct);
    loadRelated(id);
  } catch (err) {
    wrap.innerHTML = errorState(err.message, 'loadProduct');
  }
}

function renderProduct(p) {
  const wrap = document.getElementById('product-detail');
  const images = (p.images && p.images.length ? p.images : ['assets/images/product-1.svg']);
  const discount = p.compareAtPrice && p.compareAtPrice > p.price
    ? Math.round((1 - p.price / p.compareAtPrice) * 100) : 0;
  const out = typeof p.stock === 'number' && p.stock <= 0;
  document.title = `${p.name} — ShopNaija`;
  wrap.innerHTML = `
  <div class="product-layout">
    <div>
      <img id="gallery-main" class="gallery-main" src="${escapeHtml(images[0])}" alt="${escapeHtml(p.name)}">
      <div class="thumbs">
        ${images.map((src, i) => `<button class="${i === 0 ? 'on' : ''}" onclick="switchImage(this,'${escapeHtml(src)}')"><img src="${escapeHtml(src)}" alt=""></button>`).join('')}
      </div>
    </div>
    <div>
      <span class="badge green">${escapeHtml(p.category || 'General')}</span>
      ${discount ? `<span class="badge">Save ${discount}%</span>` : ''}
      <h1 style="font-size:34px;color:var(--green);margin:10px 0">${escapeHtml(p.name)}</h1>
      <div class="rating">${stars(p.rating)} <small>${Number(p.rating || 0).toFixed(1)} · ${p.reviewCount || 0} review(s)</small></div>
      <div class="price" style="font-size:30px;margin:14px 0">${formatNGN(p.price)}${discount ? `<s>${formatNGN(p.compareAtPrice)}</s>` : ''}</div>
      <p class="${out ? '' : 'muted'}" style="${out ? 'color:var(--danger);font-weight:700' : ''}">
        ${out ? 'Out of stock' : (p.stock <= 5 ? `Only ${p.stock} left in stock` : 'In stock and ready to ship')}
      </p>
      <p class="mt">${escapeHtml(p.description || '')}</p>
      <div style="display:flex;gap:12px;align-items:center;margin-top:22px;flex-wrap:wrap">
        <div class="qty">
          <button type="button" onclick="changeQty(-1)" aria-label="Decrease quantity">−</button>
          <input id="qty-input" type="number" value="1" min="1" max="${p.stock || 99}">
          <button type="button" onclick="changeQty(1)" aria-label="Increase quantity">+</button>
        </div>
        <button class="btn amber" ${out ? 'disabled' : ''} onclick="addCurrentToCart()">${out ? 'Out of stock' : 'Add to cart'}</button>
        <button class="btn ghost" ${out ? 'disabled' : ''} onclick="buyNow()">Buy now</button>
      </div>
      <p class="muted mt">🚚 Standard delivery ₦1,500 (free over ₦50,000) · Express ₦3,500 · Secure payment with Paystack</p>
    </div>
  </div>
  <section class="section" style="padding-top:10px">
    <div class="section-head"><div><h2>Customer reviews</h2><p>Real feedback from verified shoppers</p></div></div>
    <div id="reviews-list">${renderReviews(p.reviews)}</div>
    <div class="panel mt" id="review-form-wrap"></div>
  </section>`;
  renderReviewForm(p);
}

function renderReviews(reviews) {
  if (!reviews || !reviews.length) return emptyState('No reviews yet', 'Be the first to review this product.');
  return reviews.map((r) => `
    <div class="review">
      <div class="rating">${stars(r.rating)}</div>
      <p style="margin:7px 0">${escapeHtml(r.comment || '')}</p>
      <small class="muted">${escapeHtml(r.name || (r.user && r.user.name) || 'Customer')}${r.createdAt ? ' · ' + new Date(r.createdAt).toLocaleDateString('en-NG') : ''}</small>
    </div>`).join('');
}

function renderReviewForm(p) {
  const wrap = document.getElementById('review-form-wrap');
  if (!api.getToken()) {
    wrap.innerHTML = `<h3>Write a review</h3><p class="muted mt">Please <a class="link" href="login.html?return=${encodeURIComponent(location.pathname + location.search)}">log in</a> to review this product.</p>`;
    return;
  }
  wrap.innerHTML = `
    <h3>Write a review</h3>
    <form id="review-form" class="mt">
      <div class="field"><label>Your rating</label>
        <select id="review-rating" required>
          <option value="5">★★★★★ Excellent</option><option value="4">★★★★☆ Good</option>
          <option value="3">★★★☆☆ Average</option><option value="2">★★☆☆☆ Poor</option>
          <option value="1">★☆☆☆☆ Bad</option>
        </select></div>
      <div class="field mt"><label>Your review</label>
        <textarea id="review-comment" rows="3" required placeholder="What did you think of this product?"></textarea></div>
      <button class="btn mt" type="submit">Submit review</button>
    </form>`;
  document.getElementById('review-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.disabled = true; btn.textContent = 'Submitting…';
    try {
      await api.post(`/products/${encodeURIComponent(p._id)}/reviews`, {
        rating: Number(document.getElementById('review-rating').value),
        comment: document.getElementById('review-comment').value.trim(),
      });
      toast('Review submitted. Thank you!');
      loadProduct();
    } catch (err) {
      toast(err.message, true);
      btn.disabled = false; btn.textContent = 'Submit review';
    }
  });
}

window.switchImage = (btn, src) => {
  document.getElementById('gallery-main').src = src;
  document.querySelectorAll('.thumbs button').forEach((b) => b.classList.remove('on'));
  btn.classList.add('on');
};
window.changeQty = (delta) => {
  const input = document.getElementById('qty-input');
  const max = Number(input.max) || 99;
  input.value = Math.max(1, Math.min(max, (Number(input.value) || 1) + delta));
};
window.addCurrentToCart = () => {
  if (!currentProduct) return;
  cart.add(currentProduct, Number(document.getElementById('qty-input').value) || 1);
  toast(`${currentProduct.name} added to cart`);
};
window.buyNow = () => { addCurrentToCart(); location.href = 'cart.html'; };

async function loadRelated(id) {
  const el = document.getElementById('related-grid');
  if (!el) return;
  el.innerHTML = loadingState('Loading related products…');
  try {
    const data = await api.get(`/products/${encodeURIComponent(id)}/related`);
    const products = data.products || data || [];
    cacheProducts(products);
    renderGrid(el, products, 'No related products yet.');
  } catch (err) {
    el.innerHTML = errorState(err.message, 'loadProduct');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('featured-grid')) loadHome();
  if (document.getElementById('shop-grid')) initShop();
  if (document.getElementById('product-detail')) loadProduct();
});
