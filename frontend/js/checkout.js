// Cart page rendering + checkout + Paystack return verification.
function renderCart() {
  const wrap = document.getElementById('cart-wrap');
  if (!wrap) return;
  const items = cart.items();
  if (!items.length) {
    wrap.innerHTML = emptyState('Your cart is empty', 'Add some products and they will appear here.', 'shop.html', 'Browse products');
    return;
  }
  const coupon = cart.coupon();
  wrap.innerHTML = `
  <div class="two-col">
    <div class="panel">
      ${items.map((i) => `
      <div class="cart-item">
        <img src="${escapeHtml(i.image)}" alt="${escapeHtml(i.name)}">
        <div>
          <h3><a href="product.html?id=${encodeURIComponent(i.product)}">${escapeHtml(i.name)}</a></h3>
          <div class="price">${formatNGN(i.price)}</div>
          <div style="display:flex;gap:12px;align-items:center;margin-top:10px;flex-wrap:wrap">
            <div class="qty">
              <button onclick="updateQty('${i.product}', ${i.quantity - 1})" aria-label="Decrease">−</button>
              <input type="number" value="${i.quantity}" min="1" onchange="updateQty('${i.product}', Number(this.value))">
              <button onclick="updateQty('${i.product}', ${i.quantity + 1})" aria-label="Increase">+</button>
            </div>
            <button class="btn small ghost" onclick="removeItem('${i.product}')">Remove</button>
          </div>
        </div>
        <b>${formatNGN(i.price * i.quantity)}</b>
      </div>`).join('')}
    </div>
    <aside class="panel">
      <h3 style="color:var(--green);margin-bottom:14px">Order summary</h3>
      <form id="coupon-form">
        <label style="font-size:13px;font-weight:700;color:var(--green)">Discount coupon</label>
        <div class="coupon-row mt" style="margin-top:7px">
          <input id="coupon-code" placeholder="Enter code" value="${coupon ? escapeHtml(coupon.code || '') : ''}">
          <button class="btn small" type="submit">Apply</button>
        </div>
        ${coupon && coupon.valid ? `<p style="color:var(--ok);font-weight:700;margin-top:9px">Coupon applied: −${formatNGN(cart.discount())} <button type="button" class="btn small ghost" onclick="removeCoupon()">Remove</button></p>` : ''}
      </form>
      <div class="mt">
        <div class="summary-row"><span>Subtotal</span><span>${formatNGN(cart.subtotal())}</span></div>
        ${cart.discount() ? `<div class="summary-row"><span>Discount</span><span>−${formatNGN(cart.discount())}</span></div>` : ''}
        <div class="summary-row"><span>Delivery (standard)</span><span>${cart.deliveryFee('standard') ? formatNGN(cart.deliveryFee('standard')) : 'Free'}</span></div>
        <p class="muted" style="font-size:13px">Standard delivery is free on orders over ₦50,000. Express (₦3,500) is available at checkout.</p>
        <div class="summary-row total"><span>Total</span><span>${formatNGN(cart.total('standard'))}</span></div>
      </div>
      <a class="btn amber" style="width:100%;margin-top:16px" href="checkout.html">Proceed to checkout</a>
      <a class="btn ghost" style="width:100%;margin-top:10px" href="shop.html">Continue shopping</a>
    </aside>
  </div>`;

  document.getElementById('coupon-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = document.getElementById('coupon-code').value.trim();
    if (!code) { toast('Enter a coupon code.', true); return; }
    try {
      const result = await api.post('/coupons/validate', { code, subtotal: cart.subtotal() });
      if (result.valid) {
        cart.setCoupon({ code, valid: true, discountAmount: result.discountAmount || 0 });
        toast('Coupon applied!');
      } else {
        cart.setCoupon(null);
        toast(result.message || 'That coupon is not valid.', true);
      }
    } catch (err) {
      cart.setCoupon(null);
      toast(err.message, true);
    }
    renderCart();
  });
}

window.updateQty = (id, qty) => { cart.setQuantity(id, qty); renderCart(); };
window.removeItem = (id) => { cart.remove(id); toast('Item removed.'); renderCart(); };
window.removeCoupon = () => { cart.setCoupon(null); renderCart(); };

/* ---------------- Checkout ---------------- */
function selectedShipping() {
  const checked = document.querySelector('input[name="shippingMethod"]:checked');
  return checked ? checked.value : 'standard';
}

function renderCheckoutSummary() {
  const el = document.getElementById('checkout-summary');
  if (!el) return;
  const method = selectedShipping();
  el.innerHTML = `
    ${cart.items().map((i) => `
      <div class="summary-row"><span>${escapeHtml(i.name)} × ${i.quantity}</span><span>${formatNGN(i.price * i.quantity)}</span></div>`).join('')}
    <div class="summary-row"><span>Subtotal</span><span>${formatNGN(cart.subtotal())}</span></div>
    ${cart.discount() ? `<div class="summary-row"><span>Discount</span><span>−${formatNGN(cart.discount())}</span></div>` : ''}
    <div class="summary-row"><span>Delivery (${method})</span><span>${cart.deliveryFee(method) ? formatNGN(cart.deliveryFee(method)) : 'Free'}</span></div>
    <div class="summary-row total"><span>Total</span><span>${formatNGN(cart.total(method))}</span></div>
    <p class="muted" style="font-size:13px;margin-top:10px">Final totals are confirmed by the server when your order is created. Payment is processed securely by Paystack.</p>`;
}

async function prefillCheckout() {
  try {
    const [meData, addrData] = await Promise.all([
      api.get('/auth/me'),
      api.get('/auth/addresses').catch(() => ({ addresses: [] })),
    ]);
    const user = meData.user || meData;
    const form = document.getElementById('checkout-form');
    if (!form) return;
    form.fullName.value = user.name || '';
    form.email.value = user.email || '';
    form.phone.value = user.phone || '';
    const addresses = addrData.addresses || addrData || [];
    if (addresses.length) {
      const a = addresses[0];
      form.fullName.value = a.fullName || form.fullName.value;
      form.phone.value = a.phone || form.phone.value;
      form.address.value = a.address || '';
      form.city.value = a.city || '';
      form.state.value = a.state || '';
    }
  } catch { /* checkout still works with manual entry */ }
}

async function verifyPaymentReturn(reference) {
  const wrap = document.getElementById('checkout-wrap');
  wrap.innerHTML = `<div class="panel" style="text-align:center;padding:44px 24px">
    <div class="spinner"></div><h2 style="color:var(--green)">Confirming your payment…</h2>
    <p class="muted mt">Please wait while we verify reference ${escapeHtml(reference)} with Paystack.</p></div>`;
  try {
    const data = await api.get(`/payments/verify/${encodeURIComponent(reference)}`);
    const status = String((data.order && data.order.status) || data.status || '').toLowerCase();
    const paid = data.paid === true || status === 'paid' || status === 'processing' ||
      status === 'shipped' || status === 'delivered';
    if (paid) {
      cart.clear();
      wrap.innerHTML = `<div class="panel" style="text-align:center;padding:44px 24px">
        <div style="font-size:54px">✅</div>
        <h2 style="color:var(--green);margin:10px 0">Payment confirmed — thank you!</h2>
        <p class="muted">Your order is paid and being prepared. Reference: <b>${escapeHtml(reference)}</b></p>
        <div class="mt" style="display:flex;gap:11px;justify-content:center;flex-wrap:wrap">
          <a class="btn" href="orders.html">Track my order</a>
          <a class="btn ghost" href="shop.html">Continue shopping</a>
        </div></div>`;
    } else {
      wrap.innerHTML = `<div class="panel" style="text-align:center;padding:44px 24px">
        <div style="font-size:54px">⏳</div>
        <h2 style="color:var(--green);margin:10px 0">Payment not confirmed yet</h2>
        <p class="muted">We could not confirm payment for reference <b>${escapeHtml(reference)}</b> yet.
        If you completed payment, wait a moment and check your orders. Do not pay twice.</p>
        <div class="mt" style="display:flex;gap:11px;justify-content:center;flex-wrap:wrap">
          <a class="btn" href="orders.html">View my orders</a>
          <button class="btn ghost" onclick="location.reload()">Check again</button>
        </div></div>`;
    }
  } catch (err) {
    wrap.innerHTML = errorState(
      err.status === 503
        ? 'Online payments are not configured on this store yet, so your payment could not be verified. Please contact the store with your reference: ' + reference
        : err.message,
      null) + '<p class="mt" style="text-align:center"><a class="btn" href="orders.html">View my orders</a></p>';
  }
}

function initCheckout() {
  const wrap = document.getElementById('checkout-wrap');
  if (!wrap) return;

  // Returning from Paystack?
  const reference = new URLSearchParams(location.search).get('reference') ||
    new URLSearchParams(location.search).get('trxref');
  if (reference) { verifyPaymentReturn(reference); return; }

  if (!api.getToken()) {
    location.href = 'login.html?return=checkout.html';
    return;
  }
  if (!cart.items().length) {
    wrap.innerHTML = emptyState('Your cart is empty', 'Add products before checking out.', 'shop.html', 'Browse products');
    return;
  }

  renderCheckoutSummary();
  prefillCheckout();
  document.querySelectorAll('input[name="shippingMethod"]').forEach((radio) =>
    radio.addEventListener('change', renderCheckoutSummary));

  document.getElementById('checkout-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Creating your order…';
    try {
      const coupon = cart.coupon();
      const orderData = await api.post('/orders', {
        items: cart.items().map((i) => ({ product: i.product, quantity: i.quantity })),
        shippingAddress: {
          fullName: form.fullName.value.trim(),
          phone: form.phone.value.trim(),
          address: form.address.value.trim(),
          city: form.city.value.trim(),
          state: form.state.value.trim(),
        },
        shippingMethod: selectedShipping(),
        couponCode: coupon && coupon.valid ? coupon.code : undefined,
      });
      const order = orderData.order || orderData;
      btn.textContent = 'Redirecting to Paystack…';
      const payment = await api.post('/payments/initialize', { orderId: order._id });
      if (!payment.authorization_url) throw new Error('Payment could not be started. Please try again.');
      location.href = payment.authorization_url;
    } catch (err) {
      if (err.status === 503) {
        toast('Online payments are not configured on this store yet. Your order was saved — please contact the store to complete payment.', true);
      } else if (err.status === 401) {
        location.href = 'login.html?return=checkout.html';
        return;
      } else {
        toast(err.message, true);
      }
      btn.disabled = false;
      btn.textContent = 'Pay securely with Paystack';
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('cart-wrap')) renderCart();
  if (document.getElementById('checkout-wrap')) initCheckout();
});
