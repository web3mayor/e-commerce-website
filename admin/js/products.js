/* ShopNaija Admin — product list, search, add/edit, image upload, inline price/stock, delete. */
(function () {
  'use strict';
  AdminAPI.initShell();
  var esc = AdminAPI.escapeHtml;
  var listEl = document.getElementById('products-list');
  var searchInput = document.getElementById('search');
  var pageInfo = document.getElementById('page-info');
  var state = { page: 1, pages: 1, search: '', products: [] };

  function $(id) { return document.getElementById(id); }

  function categoryName(cat) {
    if (!cat) return '—';
    if (typeof cat === 'object') return cat.name || '—';
    return cat;
  }
  function categoryValue(cat) {
    if (!cat) return '';
    if (typeof cat === 'object') return cat._id || cat.id || cat.name || '';
    return cat;
  }

  function loadCategories(selected) {
    return AdminAPI.apiFetch('/categories').then(function (data) {
      var categories = (data && (data.categories || data)) || [];
      var select = $('f-category');
      select.innerHTML = '<option value="">Select category</option>' + categories.map(function (c) {
        var value = c._id || c.id || c.name;
        return '<option value="' + esc(value) + '">' + esc(c.name) + '</option>';
      }).join('');
      if (selected) select.value = selected;
    }).catch(function () { /* category list is optional for editing */ });
  }

  function render() {
    if (!state.products.length) {
      listEl.innerHTML = AdminAPI.emptyHtml(state.search
        ? 'No products match "' + state.search + '".'
        : 'No products yet. Add your first product using the form above.');
    } else {
      var rows = state.products.map(function (p) {
        var img = (p.images && p.images[0]) || '';
        var stockBadge = Number(p.stock) <= 0
          ? '<span class="badge badge-low">Out of stock</span>'
          : (Number(p.stock) <= 5 ? '<span class="badge badge-pending">Low stock</span>'
                                  : '<span class="badge badge-ok">In stock</span>');
        return '<tr data-id="' + esc(p._id) + '">' +
          '<td>' + (img ? '<img class="thumb" src="' + esc(img) + '" alt="">' : '<div class="thumb"></div>') + '</td>' +
          '<td><strong>' + esc(p.name) + '</strong><br><small>' + esc(categoryName(p.category)) +
            (p.featured ? ' · Featured' : '') + (p.bestSeller ? ' · Best seller' : '') + (p.isNew ? ' · New' : '') +
            '</small></td>' +
          '<td><input class="inline-num" type="number" min="0" step="1" data-field="price" value="' + esc(p.price) + '" aria-label="Price in naira"></td>' +
          '<td><input class="inline-num" type="number" min="0" step="1" data-field="stock" value="' + esc(p.stock) + '" aria-label="Stock">' +
            '<br>' + stockBadge + '</td>' +
          '<td>' + esc(p.rating != null ? p.rating : '—') + '</td>' +
          '<td><div class="actions">' +
            '<button class="btn small" data-action="quick-save" type="button">Save</button>' +
            '<button class="btn secondary small" data-action="edit" type="button">Edit</button>' +
            '<button class="btn danger small" data-action="delete" type="button">Delete</button>' +
          '</div></td></tr>';
      }).join('');
      listEl.innerHTML = '<div class="table-wrap"><table class="admin-table">' +
        '<thead><tr><th>Image</th><th>Product</th><th>Price (₦)</th><th>Stock</th><th>Rating</th><th>Actions</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>';
    }
    pageInfo.textContent = 'Page ' + state.page + ' of ' + state.pages;
    $('prev-btn').disabled = state.page <= 1;
    $('next-btn').disabled = state.page >= state.pages;
  }

  function load() {
    listEl.innerHTML = AdminAPI.loadingHtml('Loading products…');
    var params = new URLSearchParams({ page: state.page, limit: 20 });
    if (state.search) params.set('search', state.search);
    return AdminAPI.apiFetch('/products?' + params.toString())
      .then(function (data) {
        state.products = (data && data.products) || [];
        state.pages = (data && data.pages) || 1;
        state.page = (data && data.page) || state.page;
        render();
      })
      .catch(function (err) { listEl.innerHTML = AdminAPI.errorHtml(err.message); });
  }

  function resetForm() {
    $('product-form').reset();
    $('f-id').value = '';
    $('f-stock').value = 0;
    $('form-title').textContent = 'Add a product';
    $('save-btn').textContent = 'Add product';
  }

  function fillForm(p) {
    $('f-id').value = p._id;
    $('f-name').value = p.name || '';
    $('f-price').value = p.price != null ? p.price : '';
    $('f-compare').value = p.compareAtPrice != null ? p.compareAtPrice : '';
    $('f-stock').value = p.stock != null ? p.stock : 0;
    $('f-rating').value = p.rating != null ? p.rating : '';
    $('f-description').value = p.description || '';
    $('f-images').value = (p.images || []).join('\n');
    $('f-featured').checked = !!p.featured;
    $('f-bestseller').checked = !!p.bestSeller;
    $('f-isnew').checked = !!p.isNew;
    $('form-title').textContent = 'Edit product';
    $('save-btn').textContent = 'Save changes';
    loadCategories(categoryValue(p.category));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function formPayload() {
    var images = $('f-images').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    var pasted = $('f-image-url').value.trim();
    if (pasted && images.indexOf(pasted) === -1) images.unshift(pasted);
    var payload = {
      name: $('f-name').value.trim(),
      description: $('f-description').value.trim(),
      price: Number($('f-price').value),
      stock: Number($('f-stock').value),
      category: $('f-category').value || undefined,
      images: images,
      featured: $('f-featured').checked,
      bestSeller: $('f-bestseller').checked,
      isNew: $('f-isnew').checked
    };
    if ($('f-compare').value !== '') payload.compareAtPrice = Number($('f-compare').value);
    if ($('f-rating').value !== '') payload.rating = Number($('f-rating').value);
    return payload;
  }

  $('product-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var id = $('f-id').value;
    var payload = formPayload();
    if (!payload.name || isNaN(payload.price) || payload.price < 0) {
      AdminAPI.toast('Please enter a product name and a valid price.', true);
      return;
    }
    var btn = $('save-btn');
    btn.disabled = true;
    var request = id
      ? AdminAPI.apiFetch('/admin/products/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(payload) })
      : AdminAPI.apiFetch('/admin/products', { method: 'POST', body: JSON.stringify(payload) });
    request.then(function () {
      AdminAPI.toast(id ? 'Product updated.' : 'Product added.');
      resetForm();
      load();
    }).catch(function (err) {
      AdminAPI.toast(err.message || 'Could not save the product.', true);
    }).finally(function () { btn.disabled = false; });
  });

  $('reset-btn').addEventListener('click', resetForm);

  /* Image upload: sends the file to the backend, appends returned URL. */
  $('f-image-file').addEventListener('change', function () {
    var file = this.files && this.files[0];
    if (!file) return;
    var formData = new FormData();
    formData.append('image', file);
    AdminAPI.toast('Uploading image…');
    AdminAPI.apiFetch('/admin/products/upload-image', { method: 'POST', body: formData })
      .then(function (data) {
        var url = data && (data.url || data.imageUrl || data.path);
        if (!url) throw new Error('Upload finished but no image URL was returned.');
        var box = $('f-images');
        box.value = (box.value ? box.value + '\n' : '') + url;
        AdminAPI.toast('Image uploaded.');
      })
      .catch(function (err) { AdminAPI.toast(err.message || 'Image upload failed.', true); })
      .finally(function () { $('f-image-file').value = ''; });
  });

  listEl.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action]');
    if (!btn) return;
    var row = btn.closest('tr[data-id]');
    var id = row && row.getAttribute('data-id');
    var product = state.products.filter(function (p) { return String(p._id) === String(id); })[0];
    if (!id || !product) return;

    if (btn.dataset.action === 'edit') { fillForm(product); return; }

    if (btn.dataset.action === 'delete') {
      if (!confirm('Delete "' + product.name + '"? This cannot be undone.')) return;
      btn.disabled = true;
      AdminAPI.apiFetch('/admin/products/' + encodeURIComponent(id), { method: 'DELETE' })
        .then(function () { AdminAPI.toast('Product deleted.'); load(); })
        .catch(function (err) { AdminAPI.toast(err.message, true); btn.disabled = false; });
      return;
    }

    if (btn.dataset.action === 'quick-save') {
      var price = Number(row.querySelector('[data-field="price"]').value);
      var stock = Number(row.querySelector('[data-field="stock"]').value);
      if (isNaN(price) || price < 0 || isNaN(stock) || stock < 0) {
        AdminAPI.toast('Price and stock must be numbers of 0 or more.', true);
        return;
      }
      btn.disabled = true;
      AdminAPI.apiFetch('/admin/products/' + encodeURIComponent(id), {
        method: 'PUT', body: JSON.stringify({ price: price, stock: stock })
      }).then(function () {
        AdminAPI.toast('Price and stock updated.');
        product.price = price; product.stock = stock; render();
      }).catch(function (err) {
        AdminAPI.toast(err.message, true);
      }).finally(function () { btn.disabled = false; });
    }
  });

  function doSearch() { state.search = searchInput.value.trim(); state.page = 1; load(); }
  $('search-btn').addEventListener('click', doSearch);
  searchInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(); });
  $('prev-btn').addEventListener('click', function () { if (state.page > 1) { state.page--; load(); } });
  $('next-btn').addEventListener('click', function () { if (state.page < state.pages) { state.page++; load(); } });

  AdminAPI.requireAdmin().then(function () {
    loadCategories();
    load();
  }).catch(function (err) { listEl.innerHTML = AdminAPI.errorHtml(err.message); });
})();
