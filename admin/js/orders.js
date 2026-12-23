/* ShopNaija Admin — order list, status filter, detail modal, status updates. */
(function () {
  'use strict';
  AdminAPI.initShell();
  var esc = AdminAPI.escapeHtml;
  var listEl = document.getElementById('orders-list');
  var filterEl = document.getElementById('status-filter');
  var modal = document.getElementById('order-modal');
  var detailEl = document.getElementById('order-detail');
  var orders = [];
  var STATUSES = ['pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];
  var STATUS_LABELS = {
    pending: 'Pending payment', paid: 'Paid', processing: 'Processing',
    shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled'
  };

  function statusSelect(order) {
    return '<select data-status-for="' + esc(order._id) + '" aria-label="Order status">' +
      STATUSES.map(function (s) {
        return '<option value="' + s + '"' + (order.status === s ? ' selected' : '') + '>' +
          STATUS_LABELS[s] + '</option>';
      }).join('') + '</select>';
  }

  function render() {
    var filter = filterEl.value;
    var visible = filter ? orders.filter(function (o) { return o.status === filter; }) : orders;
    if (!visible.length) {
      listEl.innerHTML = AdminAPI.emptyHtml(filter
        ? 'No orders with status "' + STATUS_LABELS[filter] + '".'
        : 'No orders yet. Customer orders will appear here.');
      return;
    }
    var rows = visible.map(function (o) {
      var customer = o.customer || {};
      var itemCount = (o.items || []).reduce(function (sum, i) { return sum + (Number(i.quantity) || 0); }, 0);
      return '<tr data-id="' + esc(o._id) + '">' +
        '<td><strong>' + esc(o.reference || o._id) + '</strong><br><small>' + esc(AdminAPI.formatDate(o.createdAt)) + '</small></td>' +
        '<td>' + esc(customer.name || '—') + '<br><small>' + esc(customer.email || '') + '</small></td>' +
        '<td>' + itemCount + '</td>' +
        '<td>' + esc(AdminAPI.formatNGN(o.total)) + '</td>' +
        '<td><span class="badge badge-' + esc(o.status) + '">' + esc(STATUS_LABELS[o.status] || o.status) + '</span></td>' +
        '<td style="min-width:170px">' + statusSelect(o) + '</td>' +
        '<td><button class="btn secondary small" data-action="view" type="button">View</button></td></tr>';
    }).join('');
    listEl.innerHTML = '<div class="table-wrap"><table class="admin-table">' +
      '<thead><tr><th>Reference</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Update status</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function addressText(addr) {
    if (!addr) return '—';
    if (typeof addr === 'string') return addr;
    return [addr.fullName || addr.name, addr.address || addr.street, addr.city, addr.state, addr.phone]
      .filter(Boolean).join(', ') || '—';
  }

  function openDetail(order) {
    var customer = order.customer || {};
    var items = (order.items || []).map(function (i) {
      var name = i.name || (i.product && i.product.name) || 'Product';
      var qty = Number(i.quantity) || 1;
      var price = Number(i.price) || 0;
      return '<tr><td>' + esc(name) + '</td><td>' + qty + '</td>' +
        '<td>' + esc(AdminAPI.formatNGN(price)) + '</td>' +
        '<td>' + esc(AdminAPI.formatNGN(price * qty)) + '</td></tr>';
    }).join('');
    document.getElementById('order-modal-title').textContent =
      'Order ' + (order.reference || order._id);
    detailEl.innerHTML =
      '<dl class="kv">' +
      '<dt>Customer</dt><dd>' + esc(customer.name || '—') + ' (' + esc(customer.email || '—') + ')</dd>' +
      '<dt>Placed</dt><dd>' + esc(AdminAPI.formatDate(order.createdAt)) + '</dd>' +
      '<dt>Status</dt><dd><span class="badge badge-' + esc(order.status) + '">' +
        esc(STATUS_LABELS[order.status] || order.status) + '</span></dd>' +
      '<dt>Delivery address</dt><dd>' + esc(addressText(order.shippingAddress)) + '</dd>' +
      '<dt>Total</dt><dd><strong>' + esc(AdminAPI.formatNGN(order.total)) + '</strong></dd>' +
      '</dl>' +
      '<div class="table-wrap"><table class="admin-table" style="min-width:420px">' +
      '<thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Subtotal</th></tr></thead>' +
      '<tbody>' + (items || '<tr><td colspan="4">No items recorded.</td></tr>') + '</tbody></table></div>';
    modal.classList.add('open');
  }

  function closeDetail() { modal.classList.remove('open'); }
  document.getElementById('order-modal-close').addEventListener('click', closeDetail);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeDetail(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDetail(); });

  listEl.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action="view"]');
    if (!btn) return;
    var id = btn.closest('tr[data-id]').getAttribute('data-id');
    var order = orders.filter(function (o) { return String(o._id) === String(id); })[0];
    if (order) openDetail(order);
  });

  listEl.addEventListener('change', function (e) {
    var select = e.target.closest('[data-status-for]');
    if (!select) return;
    var id = select.getAttribute('data-status-for');
    var status = select.value;
    var order = orders.filter(function (o) { return String(o._id) === String(id); })[0];
    var previous = order ? order.status : null;
    select.disabled = true;
    AdminAPI.apiFetch('/admin/orders/' + encodeURIComponent(id) + '/status', {
      method: 'PUT', body: JSON.stringify({ status: status })
    }).then(function () {
      if (order) order.status = status;
      AdminAPI.toast('Order marked as ' + STATUS_LABELS[status] + '.');
      render();
    }).catch(function (err) {
      AdminAPI.toast(err.message || 'Could not update the order status.', true);
      if (previous) select.value = previous;
    }).finally(function () { select.disabled = false; });
  });

  filterEl.addEventListener('change', render);

  function load() {
    listEl.innerHTML = AdminAPI.loadingHtml('Loading orders…');
    return AdminAPI.apiFetch('/admin/orders')
      .then(function (data) {
        orders = (data && (data.orders || data)) || [];
        render();
      })
      .catch(function (err) { listEl.innerHTML = AdminAPI.errorHtml(err.message); });
  }

  AdminAPI.requireAdmin().then(load)
    .catch(function (err) { listEl.innerHTML = AdminAPI.errorHtml(err.message); });
})();
