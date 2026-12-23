/* ShopNaija Admin — discount coupon create / edit / delete. */
(function () {
  'use strict';
  AdminAPI.initShell();
  var esc = AdminAPI.escapeHtml;
  var listEl = document.getElementById('coupons-list');
  var coupons = [];
  function $(id) { return document.getElementById(id); }
  function couponId(c) { return c._id || c.id; }

  function discountText(c) {
    return c.discountType === 'fixed'
      ? AdminAPI.formatNGN(c.discountValue) + ' off'
      : (Number(c.discountValue) || 0) + '% off';
  }
  function isExpired(c) {
    return c.expiresAt && new Date(c.expiresAt).getTime() < Date.now();
  }

  function render() {
    if (!coupons.length) {
      listEl.innerHTML = AdminAPI.emptyHtml('No coupons yet. Create your first discount code using the form above.');
      return;
    }
    var rows = coupons.map(function (c) {
      var status = isExpired(c)
        ? '<span class="badge badge-cancelled">Expired</span>'
        : (c.isActive ? '<span class="badge badge-active">Active</span>'
                      : '<span class="badge badge-inactive">Inactive</span>');
      return '<tr data-id="' + esc(couponId(c)) + '">' +
        '<td><strong>' + esc(c.code) + '</strong></td>' +
        '<td>' + esc(discountText(c)) + '</td>' +
        '<td>' + esc(AdminAPI.formatNGN(c.minSubtotal || 0)) + '</td>' +
        '<td>' + esc(c.expiresAt ? AdminAPI.formatDate(c.expiresAt) : 'No expiry') + '</td>' +
        '<td>' + status + '</td>' +
        '<td><div class="actions">' +
          '<button class="btn secondary small" data-action="edit" type="button">Edit</button>' +
          '<button class="btn danger small" data-action="delete" type="button">Delete</button>' +
        '</div></td></tr>';
    }).join('');
    listEl.innerHTML = '<div class="table-wrap"><table class="admin-table">' +
      '<thead><tr><th>Code</th><th>Discount</th><th>Min. subtotal</th><th>Expires</th><th>Status</th><th>Actions</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function load() {
    listEl.innerHTML = AdminAPI.loadingHtml('Loading coupons…');
    return AdminAPI.apiFetch('/admin/coupons')
      .then(function (data) {
        coupons = (data && (data.coupons || data)) || [];
        render();
      })
      .catch(function (err) { listEl.innerHTML = AdminAPI.errorHtml(err.message); });
  }

  function resetForm() {
    $('coupon-form').reset();
    $('f-id').value = '';
    $('f-min').value = 0;
    $('f-active').checked = true;
    $('form-title').textContent = 'Create a coupon';
    $('save-btn').textContent = 'Create coupon';
  }

  $('coupon-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var id = $('f-id').value;
    var payload = {
      code: $('f-code').value.trim().toUpperCase(),
      discountType: $('f-type').value,
      discountValue: Number($('f-value').value),
      minSubtotal: Number($('f-min').value) || 0,
      isActive: $('f-active').checked
    };
    if ($('f-expires').value) payload.expiresAt = new Date($('f-expires').value).toISOString();
    if (!payload.code || isNaN(payload.discountValue) || payload.discountValue <= 0) {
      AdminAPI.toast('Please enter a coupon code and a discount value above 0.', true);
      return;
    }
    if (payload.discountType === 'percentage' && payload.discountValue > 100) {
      AdminAPI.toast('A percentage discount cannot be more than 100%.', true);
      return;
    }
    var btn = $('save-btn');
    btn.disabled = true;
    var request = id
      ? AdminAPI.apiFetch('/admin/coupons/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(payload) })
      : AdminAPI.apiFetch('/admin/coupons', { method: 'POST', body: JSON.stringify(payload) });
    request.then(function () {
      AdminAPI.toast(id ? 'Coupon updated.' : 'Coupon created.');
      resetForm();
      load();
    }).catch(function (err) {
      AdminAPI.toast(err.message || 'Could not save the coupon.', true);
    }).finally(function () { btn.disabled = false; });
  });

  $('reset-btn').addEventListener('click', resetForm);

  listEl.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action]');
    if (!btn) return;
    var id = btn.closest('tr[data-id]').getAttribute('data-id');
    var coupon = coupons.filter(function (c) { return String(couponId(c)) === String(id); })[0];
    if (!coupon) return;
    if (btn.dataset.action === 'edit') {
      $('f-id').value = couponId(coupon);
      $('f-code').value = coupon.code || '';
      $('f-type').value = coupon.discountType || 'percentage';
      $('f-value').value = coupon.discountValue != null ? coupon.discountValue : '';
      $('f-min').value = coupon.minSubtotal != null ? coupon.minSubtotal : 0;
      $('f-expires').value = coupon.expiresAt ? String(coupon.expiresAt).slice(0, 10) : '';
      $('f-active').checked = !!coupon.isActive;
      $('form-title').textContent = 'Edit coupon';
      $('save-btn').textContent = 'Save changes';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (btn.dataset.action === 'delete') {
      if (!confirm('Delete coupon "' + coupon.code + '"? Customers will no longer be able to use it.')) return;
      btn.disabled = true;
      AdminAPI.apiFetch('/admin/coupons/' + encodeURIComponent(id), { method: 'DELETE' })
        .then(function () { AdminAPI.toast('Coupon deleted.'); load(); })
        .catch(function (err) { AdminAPI.toast(err.message, true); btn.disabled = false; });
    }
  });

  AdminAPI.requireAdmin().then(load)
    .catch(function (err) { listEl.innerHTML = AdminAPI.errorHtml(err.message); });
})();
