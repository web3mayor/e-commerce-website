/* ShopNaija Admin — registered customers list with client-side search. */
(function () {
  'use strict';
  AdminAPI.initShell();
  var esc = AdminAPI.escapeHtml;
  var listEl = document.getElementById('customers-list');
  var searchInput = document.getElementById('search');
  var customers = [];

  function render() {
    var q = searchInput.value.trim().toLowerCase();
    var visible = q ? customers.filter(function (c) {
      return [c.name, c.email, c.phone].join(' ').toLowerCase().indexOf(q) !== -1;
    }) : customers;
    if (!visible.length) {
      listEl.innerHTML = AdminAPI.emptyHtml(q
        ? 'No customers match "' + searchInput.value.trim() + '".'
        : 'No registered customers yet.');
      return;
    }
    var rows = visible.map(function (c) {
      return '<tr><td><strong>' + esc(c.name || '—') + '</strong></td>' +
        '<td>' + esc(c.email || '—') + '</td>' +
        '<td>' + esc(c.phone || '—') + '</td>' +
        '<td>' + esc(c.orderCount != null ? c.orderCount : '—') + '</td>' +
        '<td>' + esc(AdminAPI.formatDate(c.createdAt)) + '</td></tr>';
    }).join('');
    listEl.innerHTML = '<div class="table-wrap"><table class="admin-table">' +
      '<thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Orders</th><th>Registered</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<p style="color:var(--admin-muted);font-size:13px;margin:12px 0 0">' +
      visible.length + ' of ' + customers.length + ' customers</p>';
  }

  searchInput.addEventListener('input', render);

  AdminAPI.requireAdmin()
    .then(function () {
      listEl.innerHTML = AdminAPI.loadingHtml('Loading customers…');
      return AdminAPI.apiFetch('/admin/customers');
    })
    .then(function (data) {
      customers = (data && (data.customers || data)) || [];
      render();
    })
    .catch(function (err) { listEl.innerHTML = AdminAPI.errorHtml(err.message); });
})();
