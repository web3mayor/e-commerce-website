/* ShopNaija Admin — category create / edit / delete. */
(function () {
  'use strict';
  AdminAPI.initShell();
  var esc = AdminAPI.escapeHtml;
  var listEl = document.getElementById('categories-list');
  var categories = [];
  function $(id) { return document.getElementById(id); }
  function catId(c) { return c._id || c.id; }

  function render() {
    if (!categories.length) {
      listEl.innerHTML = AdminAPI.emptyHtml('No categories yet. Add your first category using the form above.');
      return;
    }
    var rows = categories.map(function (c) {
      return '<tr data-id="' + esc(catId(c)) + '">' +
        '<td><strong>' + esc(c.name) + '</strong></td>' +
        '<td>' + esc(c.description || '—') + '</td>' +
        '<td>' + esc(c.productCount != null ? c.productCount : '—') + '</td>' +
        '<td><div class="actions">' +
          '<button class="btn secondary small" data-action="edit" type="button">Edit</button>' +
          '<button class="btn danger small" data-action="delete" type="button">Delete</button>' +
        '</div></td></tr>';
    }).join('');
    listEl.innerHTML = '<div class="table-wrap"><table class="admin-table">' +
      '<thead><tr><th>Name</th><th>Description</th><th>Products</th><th>Actions</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function load() {
    listEl.innerHTML = AdminAPI.loadingHtml('Loading categories…');
    return AdminAPI.apiFetch('/categories')
      .then(function (data) {
        categories = (data && (data.categories || data)) || [];
        render();
      })
      .catch(function (err) { listEl.innerHTML = AdminAPI.errorHtml(err.message); });
  }

  function resetForm() {
    $('category-form').reset();
    $('f-id').value = '';
    $('form-title').textContent = 'Add a category';
    $('save-btn').textContent = 'Add category';
  }

  $('category-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var id = $('f-id').value;
    var payload = {
      name: $('f-name').value.trim(),
      description: $('f-description').value.trim()
    };
    if (!payload.name) { AdminAPI.toast('Please enter a category name.', true); return; }
    var btn = $('save-btn');
    btn.disabled = true;
    var request = id
      ? AdminAPI.apiFetch('/admin/categories/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(payload) })
      : AdminAPI.apiFetch('/admin/categories', { method: 'POST', body: JSON.stringify(payload) });
    request.then(function () {
      AdminAPI.toast(id ? 'Category updated.' : 'Category added.');
      resetForm();
      load();
    }).catch(function (err) {
      AdminAPI.toast(err.message || 'Could not save the category.', true);
    }).finally(function () { btn.disabled = false; });
  });

  $('reset-btn').addEventListener('click', resetForm);

  listEl.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action]');
    if (!btn) return;
    var id = btn.closest('tr[data-id]').getAttribute('data-id');
    var category = categories.filter(function (c) { return String(catId(c)) === String(id); })[0];
    if (!category) return;
    if (btn.dataset.action === 'edit') {
      $('f-id').value = catId(category);
      $('f-name').value = category.name || '';
      $('f-description').value = category.description || '';
      $('form-title').textContent = 'Edit category';
      $('save-btn').textContent = 'Save changes';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (btn.dataset.action === 'delete') {
      if (!confirm('Delete the "' + category.name + '" category? Products in it may become uncategorised.')) return;
      btn.disabled = true;
      AdminAPI.apiFetch('/admin/categories/' + encodeURIComponent(id), { method: 'DELETE' })
        .then(function () { AdminAPI.toast('Category deleted.'); load(); })
        .catch(function (err) { AdminAPI.toast(err.message, true); btn.disabled = false; });
    }
  });

  AdminAPI.requireAdmin().then(load)
    .catch(function (err) { listEl.innerHTML = AdminAPI.errorHtml(err.message); });
})();
