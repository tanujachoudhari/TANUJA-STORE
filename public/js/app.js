// Shared TC Store Frontend Utilities
const TC = {
  user: null,

  getCart() {
    try {
      return JSON.parse(localStorage.getItem('tc_cart') || '[]');
    } catch {
      return [];
    }
  },

  saveCart(cart) {
    localStorage.setItem('tc_cart', JSON.stringify(cart));
    this.updateCartBadge();
  },

  addToCart(product, qty = 1) {
    const cart = this.getCart();
    const existing = cart.find((item) => item.id === product.id);
    if (existing) {
      existing.quantity += qty;
    } else {
      cart.push({
        id: product.id,
        name: product.name,
        price: product.price,
        image: product.image,
        category: product.category,
        quantity: qty
      });
    }
    this.saveCart(cart);
    this.toast(`Added "${product.name}" to cart`);
  },

  updateCartBadge() {
    const badge = document.getElementById('cart-badge');
    if (!badge) return;
    const count = this.getCart().reduce((sum, item) => sum + item.quantity, 0);
    badge.textContent = count;
    badge.classList.toggle('hidden', count === 0);
  },

  toast(message, type = 'success') {
    const existing = document.getElementById('tc-toast-container');
    if (existing) existing.remove();
    const el = document.createElement('div');
    el.id = 'tc-toast-container';
    el.className = `tc-toast fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white ${
      type === 'error' ? 'bg-red-600' : 'bg-gray-900'
    }`;
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  },

  async fetchMe() {
    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      this.user = data.user;
      return this.user;
    } catch {
      return null;
    }
  },

  async logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    this.user = null;
    window.location.href = '/';
  },

  renderLayout(activePage = '') {
    const nav = document.getElementById('tc-navbar');
    const footer = document.getElementById('tc-footer');

    if (nav) {
      const links = [
        { href: '/', label: 'Home', key: 'home' },
        { href: '/products.html', label: 'Products', key: 'products' },
        { href: '/blogs.html', label: 'Blogs', key: 'blogs' },
        { href: '/about.html', label: 'About Us', key: 'about' },
        { href: '/contact.html', label: 'Contact Us', key: 'contact' }
      ];

      const authLinks = this.user
        ? `
          ${this.user.role === 'admin' ? '<a href="/admin.html" class="text-amber-600 font-semibold hover:text-amber-700">Admin Panel</a>' : ''}
          <span class="text-sm text-gray-600 hidden sm:inline">Hi, ${this.user.name.split(' ')[0]}</span>
          <button onclick="TC.logout()" class="text-sm font-medium text-gray-700 hover:text-gray-900">Logout</button>
        `
        : `<a href="/login.html" class="text-sm font-medium text-gray-700 hover:text-gray-900">Login / Register</a>
           <a href="/admin.html" class="text-xs font-semibold px-2.5 py-1 rounded-md bg-gray-100 text-gray-700 hover:bg-gray-200">Admin</a>`;

      nav.innerHTML = `
        <header class="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-gray-200">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <a href="/" class="flex items-center gap-2" aria-label="TC Home">
              <img src="/images/tc-logo.svg" alt="TC Fashion & Accessories Logo" class="h-10 w-auto" />
            </a>
            <nav class="hidden md:flex items-center gap-6 text-sm font-medium">
              ${links
                .map(
                  (l) =>
                    `<a href="${l.href}" class="${
                      activePage === l.key ? 'text-amber-600 font-semibold' : 'text-gray-700 hover:text-gray-900'
                    }">${l.label}</a>`
                )
                .join('')}
            </nav>
            <div class="flex items-center gap-4">
              ${authLinks}
              <a href="/cart.html" class="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800">
                <span>Cart</span>
                <span id="cart-badge" class="hidden px-1.5 py-0.5 text-xs rounded-full bg-amber-500 text-gray-900 font-bold">0</span>
              </a>
            </div>
          </div>
          <div class="md:hidden border-t border-gray-100 px-4 py-2 flex items-center justify-around text-xs font-medium text-gray-700">
            ${links.map((l) => `<a href="${l.href}" class="${activePage === l.key ? 'text-amber-600 font-semibold' : ''}">${l.label}</a>`).join('')}
          </div>
        </header>
      `;
    }

    if (footer) {
      footer.innerHTML = `
        <footer class="bg-gray-950 text-gray-300 mt-20">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
            <div>
              <h3 class="text-white font-bold text-lg tracking-wider">TC</h3>
              <p class="mt-2 text-sm text-gray-400">Contemporary fashion &amp; precision-crafted accessories designed for everyday elegance.</p>
            </div>
            <div>
              <h4 class="text-white font-semibold text-sm uppercase tracking-wider">Shop</h4>
              <ul class="mt-3 space-y-2 text-sm">
                <li><a href="/products.html" class="hover:text-white">All Products</a></li>
                <li><a href="/products.html?category=Apparel" class="hover:text-white">Apparel</a></li>
                <li><a href="/products.html?category=Bags" class="hover:text-white">Bags</a></li>
                <li><a href="/products.html?category=Watches" class="hover:text-white">Watches</a></li>
              </ul>
            </div>
            <div>
              <h4 class="text-white font-semibold text-sm uppercase tracking-wider">Company</h4>
              <ul class="mt-3 space-y-2 text-sm">
                <li><a href="/about.html" class="hover:text-white">About Us</a></li>
                <li><a href="/blogs.html" class="hover:text-white">Technical Blogs</a></li>
                <li><a href="/contact.html" class="hover:text-white">Contact Us</a></li>
                <li><a href="/admin.html" class="hover:text-white">Admin Portal</a></li>
              </ul>
            </div>
            <div>
              <h4 class="text-white font-semibold text-sm uppercase tracking-wider">SEO &amp; Feeds</h4>
              <ul class="mt-3 space-y-2 text-sm">
                <li><a href="/sitemap.xml" class="hover:text-white">XML Sitemap</a></li>
                <li><a href="/robots.txt" class="hover:text-white">Robots.txt</a></li>
              </ul>
            </div>
          </div>
          <div class="border-t border-gray-800 py-5 text-center text-xs text-gray-500">
            &copy; ${new Date().getFullYear()} TC Fashion &amp; Accessories Store. All rights reserved.
          </div>
        </footer>
      `;
    }
    this.updateCartBadge();
  },

  async init(activePage) {
    await this.fetchMe();
    this.renderLayout(activePage);
  }
};
