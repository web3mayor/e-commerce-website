/* ShopNaija Admin — dashboard stats, recent orders, orders by status. */
(function () {
  'use strict';
  AdminAPI.initShell();
  var statsGrid = document.getElementById('stats-grid');
  var recentEl = document.getElementById('recent-orders');
  var statusEl = document.getElementById('orders-by-status');
  var esc = AdminAPI.escapeHtml;
  var STATUSES = ['pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];

  statsGrid.innerHTML = AdminAPI.loadingHtml('Loading store statistics…');
  recentEl.innerHTML = AdminAPI.loadingHtml('Loading recent orders…');
  statusEl.innerHTML = AdminAPI.loadingHtml('Loading…');

  function statCard(label, value, hint) {
    return '<div class="stat-card"><div class="label">' + esc(label) + '</div>' +
      '<div class="value">' + esc(value) + '</div>' +
      (hint ? '<div class="hint">' + esc(hint) + '</div>' : '') + '</div>';
  }

  function renderStats(stats) {
    statsGrid.innerHTML =
      statCard('Total revenue', AdminAPI.formatNGN(stats.totalRevenue), 'Paid orders, all time') +
      statCard('Total orders', String(stats.totalOrders || 0), 'All statuses') +
      statCard('Customers', String(stats.totalCustomers || 0), 'Registered accounts') +
      statCard('Products', String(stats.totalProducts || 0), 'Live in the catalogue');
  }

  function renderRecent(orders) {
    if (!orders || !orders.length) {
      recentEl.innerHTML = AdminAPI.emptyHtml('No orders yet. New orders will appear here.');
      return;
    }
    var rows = orders.map(function (o) {
      var customer = o.customer || {};
      return '<tr><td><strong>' + esc(o.reference || o._id) + '</strong></td>' +
        '<td>' + esc(customer.name || '—') + '<br><small>' + esc(customer.email || '') + '</small></td>' +
        '<td>' + esc(AdminAPI.formatDate(o.createdAt)) + '</td>' +
        '<td>' + esc(AdminAPI.formatNGN(o.total)) + '</td>' +
        '<td><span class="badge badge-' + esc(o.status) + '">' + esc(o.status) + '</span></td></tr>';
    }).join('');
    recentEl.innerHTML = '<div class="table-wrap"><table class="admin-table">' +
      '<thead><tr><th>Reference</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<p style="margin:14px 0 0"><a href="orders.html">View all orders →</a></p>';
  }

  function renderByStatus(byStatus) {
    byStatus = byStatus || {};
    var max = 0;
    STATUSES.forEach(function (s) { max = Math.max(max, Number(byStatus[s]) || 0); });
    statusEl.innerHTML = STATUSES.map(function (s) {
      var count = Number(byStatus[s]) || 0;
      var pct = max ? Math.round((count / max) * 100) : 0;
      return '<div class="status-row"><span>' + esc(s) + '</span>' +
        '<span class="status-bar"><i style="width:' + pct + '%"></i></span>' +
        '<strong>' + count + '</strong></div>';
    }).join('');
  }

  AdminAPI.requireAdmin()
    .then(function () { return AdminAPI.apiFetch('/admin/stats'); })
    .then(function (stats) {
      renderStats(stats || {});
      renderRecent((stats && stats.recentOrders) || []);
      renderByStatus((stats && stats.ordersByStatus) || {});
    })
    .catch(function (err) {
      var msg = err.message || 'Could not load dashboard data.';
      statsGrid.innerHTML = AdminAPI.errorHtml(msg);
      recentEl.innerHTML = AdminAPI.errorHtml(msg);
      statusEl.innerHTML = AdminAPI.errorHtml(msg);
    });
})();
