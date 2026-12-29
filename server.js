const express = require('express');
const session = require('express-session');
const path = require('path');
const bcrypt = require('bcryptjs');
const { run, get, all, initDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'tc-fashion-store-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 24 }
  })
);

app.use(express.static(path.join(__dirname, 'public')));

function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: 'Please log in to continue.' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
}

// --- Auth Routes ---
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, phone = '', address = '' } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    const existing = await get('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    const hash = bcrypt.hashSync(password, 10);
    const result = await run(
      'INSERT INTO users (name, email, password, role, phone, address) VALUES (?, ?, ?, ?, ?, ?)',
      [name.trim(), email.toLowerCase().trim(), hash, 'user', phone.trim(), address.trim()]
    );
    const user = { id: result.id, name: name.trim(), email: email.toLowerCase().trim(), role: 'user', phone, address };
    req.session.user = user;
    res.status(201).json({ user });
  } catch (err) {
    res.status(500).json({ error: 'Registration failed.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const user = await get('SELECT * FROM users WHERE email = ?', [email.toLowerCase().trim()]);
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      address: user.address
    };
    req.session.user = safeUser;
    res.json({ user: safeUser });
  } catch (err) {
    res.status(500).json({ error: 'Login failed.' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: req.session.user || null });
});

// --- Product Routes ---
app.get('/api/products', async (req, res) => {
  try {
    const { search = '', category = '' } = req.query;
    let sql = 'SELECT * FROM products WHERE 1=1';
    const params = [];

    if (category && category !== 'All') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (search.trim()) {
      sql += ' AND (name LIKE ? OR description LIKE ? OR category LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }
    sql += ' ORDER BY featured DESC, id DESC';

    const products = await all(sql, params);
    res.json({ products });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    const product = await get('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load product.' });
  }
});

// --- Order Routes (Customer) ---
app.post('/api/orders', requireAuth, async (req, res) => {
  try {
    const { items, shippingAddress } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Your cart is empty.' });
    }
    const address = (shippingAddress || req.session.user.address || '').trim();
    if (!address) {
      return res.status(400).json({ error: 'Shipping address is required.' });
    }

    let total = 0;
    const verifiedItems = [];

    for (const item of items) {
      const product = await get('SELECT * FROM products WHERE id = ?', [item.id]);
      if (!product) {
        return res.status(404).json({ error: `Product ID ${item.id} not found.` });
      }
      const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
      if (product.stock < qty) {
        return res.status(400).json({ error: `Insufficient stock for ${product.name}.` });
      }
      total += product.price * qty;
      verifiedItems.push({ product, qty });
    }

    const orderResult = await run(
      'INSERT INTO orders (user_id, total, status, shipping_address) VALUES (?, ?, ?, ?)',
      [req.session.user.id, Number(total.toFixed(2)), 'Pending', address]
    );

    for (const { product, qty } of verifiedItems) {
      await run(
        'INSERT INTO order_items (order_id, product_id, product_name, price, quantity) VALUES (?, ?, ?, ?, ?)',
        [orderResult.id, product.id, product.name, product.price, qty]
      );
      await run('UPDATE products SET stock = stock - ? WHERE id = ?', [qty, product.id]);
    }

    res.status(201).json({ orderId: orderResult.id, total: Number(total.toFixed(2)), status: 'Pending' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to place order.' });
  }
});

app.get('/api/orders/my', requireAuth, async (req, res) => {
  try {
    const orders = await all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.session.user.id]);
    for (const order of orders) {
      order.items = await all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    }
    res.json({ orders });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch orders.' });
  }
});

// --- Blog Routes ---
app.get('/api/blogs', async (req, res) => {
  try {
    const blogs = await all('SELECT * FROM blogs ORDER BY created_at DESC');
    res.json({ blogs });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load blogs.' });
  }
});

app.get('/api/blogs/:slug', async (req, res) => {
  try {
    const blog = await get('SELECT * FROM blogs WHERE slug = ?', [req.params.slug]);
    if (!blog) return res.status(404).json({ error: 'Blog post not found.' });
    res.json({ blog });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load blog post.' });
  }
});

// --- Contact Route ---
app.post('/api/contact', async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    if (!name || !email || !subject || !message) {
      return res.status(400).json({ error: 'All contact fields are required.' });
    }
    await run(
      'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
      [name.trim(), email.trim(), subject.trim(), message.trim()]
    );
    res.status(201).json({ ok: true, message: 'Thank you! Our TC support team will reply shortly.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit message.' });
  }
});

// --- Admin Routes ---
app.post('/api/admin/products', requireAdmin, async (req, res) => {
  try {
    const { name, category, price, description, image, stock = 20, featured = 0 } = req.body;
    if (!name || !category || !price || !description) {
      return res.status(400).json({ error: 'Name, category, price, and description are required.' });
    }
    const imgPath = (image || '/images/prod-overcoat.svg').trim();
    const result = await run(
      'INSERT INTO products (name, category, price, description, image, stock, featured) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name.trim(), category.trim(), parseFloat(price), description.trim(), imgPath, parseInt(stock, 10) || 0, featured ? 1 : 0]
    );
    const product = await get('SELECT * FROM products WHERE id = ?', [result.id]);
    res.status(201).json({ product });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add product.' });
  }
});

app.put('/api/admin/products/:id', requireAdmin, async (req, res) => {
  try {
    const { name, category, price, description, image, stock, featured } = req.body;
    const existing = await get('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Product not found.' });

    await run(
      'UPDATE products SET name = ?, category = ?, price = ?, description = ?, image = ?, stock = ?, featured = ? WHERE id = ?',
      [
        name !== undefined ? name.trim() : existing.name,
        category !== undefined ? category.trim() : existing.category,
        price !== undefined ? parseFloat(price) : existing.price,
        description !== undefined ? description.trim() : existing.description,
        image !== undefined ? image.trim() : existing.image,
        stock !== undefined ? parseInt(stock, 10) : existing.stock,
        featured !== undefined ? (featured ? 1 : 0) : existing.featured,
        req.params.id
      ]
    );
    const updated = await get('SELECT * FROM products WHERE id = ?', [req.params.id]);
    res.json({ product: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update product.' });
  }
});

app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
  try {
    const result = await run('DELETE FROM products WHERE id = ?', [req.params.id]);
    if (result.changes === 0) return res.status(404).json({ error: 'Product not found.' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete product.' });
  }
});

app.get('/api/admin/orders', requireAdmin, async (req, res) => {
  try {
    const orders = await all(`
      SELECT o.*, u.name as customer_name, u.email as customer_email, u.phone as customer_phone
      FROM orders o
      JOIN users u ON o.user_id = u.id
      ORDER BY o.created_at DESC
    `);
    for (const order of orders) {
      order.items = await all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    }
    res.json({ orders });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch orders.' });
  }
});

app.put('/api/admin/orders/:id', requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }
    const result = await run('UPDATE orders SET status = ? WHERE id = ?', [status, req.params.id]);
    if (result.changes === 0) return res.status(404).json({ error: 'Order not found.' });
    res.json({ ok: true, status });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update order status.' });
  }
});

app.get('/api/admin/customers', requireAdmin, async (req, res) => {
  try {
    const customers = await all(`
      SELECT u.id, u.name, u.email, u.phone, u.address, u.created_at,
             COUNT(o.id) as total_orders,
             COALESCE(SUM(o.total), 0) as total_spent
      FROM users u
      LEFT JOIN orders o ON u.id = o.user_id
      WHERE u.role = 'user'
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);
    res.json({ customers });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch customers.' });
  }
});

// --- SEO Routes: robots.txt & sitemap.xml ---
app.get('/robots.txt', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin.html\nSitemap: ${baseUrl}/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', async (req, res) => {
  try {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const staticPages = ['/', '/products.html', '/blogs.html', '/about.html', '/contact.html', '/cart.html', '/login.html'];
    const products = await all('SELECT id, created_at FROM products');
    const blogs = await all('SELECT slug, created_at FROM blogs');

    let urls = staticPages
      .map((p) => `<url><loc>${baseUrl}${p}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`)
      .join('');

    urls += products
      .map((p) => `<url><loc>${baseUrl}/products.html?id=${p.id}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`)
      .join('');

    urls += blogs
      .map((b) => `<url><loc>${baseUrl}/blogs.html?slug=${b.slug}</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>`)
      .join('');

    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`
    );
  } catch (err) {
    res.status(500).send('Error generating sitemap');
  }
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`TC Fashion & Accessories Store running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });
