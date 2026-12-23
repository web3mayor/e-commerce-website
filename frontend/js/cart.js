// Shopping cart persisted in localStorage.
const CART_KEY = 'shopnaija_cart';
const COUPON_KEY = 'shopnaija_coupon';

const cart = {
  items() {
    try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
  },
  save(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    window.updateCartBadge && window.updateCartBadge();
  },
  count() { return this.items().reduce((sum, i) => sum + i.quantity, 0); },
  subtotal() { return this.items().reduce((sum, i) => sum + i.price * i.quantity, 0); },

  add(product, quantity = 1) {
    const items = this.items();
    const existing = items.find(i => i.product === product._id);
    const maxQty = typeof product.stock === 'number' ? product.stock : Infinity;
    if (existing) {
      existing.quantity = Math.min(existing.quantity + quantity, maxQty);
    } else {
      items.push({
        product: product._id,
        name: product.name,
        price: product.price,
        image: (product.images && product.images[0]) || 'assets/images/product-1.svg',
        stock: product.stock,
        quantity: Math.min(quantity, maxQty),
      });
    }
    this.save(items);
  },
  setQuantity(productId, quantity) {
    let items = this.items();
    if (quantity <= 0) {
      items = items.filter(i => i.product !== productId);
    } else {
      const item = items.find(i => i.product === productId);
      if (item) item.quantity = Math.min(quantity, typeof item.stock === 'number' ? item.stock : quantity);
    }
    this.save(items);
  },
  remove(productId) { this.save(this.items().filter(i => i.product !== productId)); },
  clear() { this.save([]); localStorage.removeItem(COUPON_KEY); },

  coupon() {
    try { return JSON.parse(localStorage.getItem(COUPON_KEY)); } catch { return null; }
  },
  setCoupon(coupon) {
    coupon ? localStorage.setItem(COUPON_KEY, JSON.stringify(coupon)) : localStorage.removeItem(COUPON_KEY);
  },
  discount() {
    const c = this.coupon();
    return c && c.valid ? Math.min(c.discountAmount || 0, this.subtotal()) : 0;
  },
  deliveryFee(method = 'standard') {
    if (!this.items().length) return 0;
    if (method === 'express') return 3500;
    return this.subtotal() >= 50000 ? 0 : 1500; // standard: free over ₦50,000 (server confirms at checkout)
  },
  total(method = 'standard') {
    return Math.max(0, this.subtotal() - this.discount()) + this.deliveryFee(method);
  },
};

window.cart = cart;
