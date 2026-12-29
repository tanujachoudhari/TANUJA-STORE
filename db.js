const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'tc_store.db');
const db = new sqlite3.Database(DB_PATH);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function initDb() {
  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      description TEXT NOT NULL,
      image TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 20,
      featured INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      shipping_address TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS blogs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      content TEXT NOT NULL,
      image TEXT NOT NULL,
      author TEXT NOT NULL,
      read_time TEXT NOT NULL,
      tags TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed Admin & Demo User
  const adminExists = await get('SELECT id FROM users WHERE email = ?', ['admin@tcstore.com']);
  if (!adminExists) {
    const adminHash = bcrypt.hashSync('admin123', 10);
    await run(
      'INSERT INTO users (name, email, password, role, phone, address) VALUES (?, ?, ?, ?, ?, ?)',
      ['TC Admin', 'admin@tcstore.com', adminHash, 'admin', '+1-555-0100', 'TC HQ, 100 Fashion Ave, NY']
    );
  }

  const userExists = await get('SELECT id FROM users WHERE email = ?', ['user@tcstore.com']);
  if (!userExists) {
    const userHash = bcrypt.hashSync('user123', 10);
    await run(
      'INSERT INTO users (name, email, password, role, phone, address) VALUES (?, ?, ?, ?, ?, ?)',
      ['Alex Morgan', 'user@tcstore.com', userHash, 'user', '+1-555-0199', '42 Mercer St, New York, NY 10013']
    );
  }

  // Seed Products
  const productCount = await get('SELECT COUNT(*) as count FROM products');
  if (productCount.count === 0) {
    const seedProducts = [
      {
        name: 'TC Minimalist Wool Overcoat',
        category: 'Apparel',
        price: 189.0,
        description: 'Tailored double-faced wool blend overcoat in charcoal slate. Breathable, structured silhouette designed for effortless layering.',
        image: '/images/prod-overcoat.svg',
        stock: 15,
        featured: 1
      },
      {
        name: 'TC Noir Leather Crossbody Bag',
        category: 'Bags',
        price: 129.0,
        description: 'Full-grain vegetable-tanned leather crossbody with brushed gunmetal hardware and adjustable strap.',
        image: '/images/prod-bag.svg',
        stock: 22,
        featured: 1
      },
      {
        name: 'TC Chrono Matte Watch',
        category: 'Watches',
        price: 215.0,
        description: '40mm brushed stainless steel case, sapphire crystal glass, and Italian leather strap with 5ATM water resistance.',
        image: '/images/prod-watch.svg',
        stock: 12,
        featured: 1
      },
      {
        name: 'TC Acetate Polarized Sunglasses',
        category: 'Eyewear',
        price: 85.0,
        description: 'Hand-finished Italian cellulose acetate frames with UV400 polarized lenses for crisp outdoor clarity.',
        image: '/images/prod-sunglasses.svg',
        stock: 30,
        featured: 1
      },
      {
        name: 'TC Cashmere Ribbed Scarf',
        category: 'Accessories',
        price: 68.0,
        description: '100% Grade-A Mongolian cashmere in a fine ribbed knit. Ultra-soft warmth without bulk.',
        image: '/images/prod-scarf.svg',
        stock: 25,
        featured: 0
      },
      {
        name: 'TC Court Leather Sneakers',
        category: 'Footwear',
        price: 145.0,
        description: 'Low-top minimalist court sneakers crafted from supple calfskin with a cushioned cupsole.',
        image: '/images/prod-sneakers.svg',
        stock: 18,
        featured: 0
      },
      {
        name: 'TC Structured Tote Bag',
        category: 'Bags',
        price: 155.0,
        description: 'Spacious everyday work-to-weekend tote with padded 15-inch laptop sleeve and magnetic closure.',
        image: '/images/prod-tote.svg',
        stock: 14,
        featured: 0
      },
      {
        name: 'TC Silk Twill Pocket Square',
        category: 'Accessories',
        price: 42.0,
        description: 'Hand-rolled 100% mulberry silk pocket square featuring geometric TC monogram detailing.',
        image: '/images/prod-silk.svg',
        stock: 40,
        featured: 0
      }
    ];

    for (const p of seedProducts) {
      await run(
        'INSERT INTO products (name, category, price, description, image, stock, featured) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [p.name, p.category, p.price, p.description, p.image, p.stock, p.featured]
      );
    }
  }

  // Seed 3 Technical Blogs
  const blogCount = await get('SELECT COUNT(*) as count FROM blogs');
  if (blogCount.count === 0) {
    const seedBlogs = [
      {
        slug: 'sub-50ms-ecommerce-sqlite-edge-caching',
        title: 'How Modern E-Commerce Achieves Sub-50ms Page Loads with SQLite & Edge Caching',
        excerpt: 'Discover why lightweight relational databases paired with smart HTTP caching headers outperform heavy multi-tier stacks for high-converting fashion storefronts.',
        content: `Speed is one of the strongest ranking signals for both Google Search and Bing Search, and directly impacts conversion rates in online fashion retail.\n\nBy pairing Node.js with an embedded SQLite database, TC eliminates network round-trips between the application server and database engine. Read-heavy catalog queries execute in microseconds.\n\nKey technical practices we use:\n1. Indexed product lookups on category and search columns.\n2. Immutable Cache-Control headers for static SVG/image assets.\n3. Minimal client-side JavaScript payloads with Tailwind CSS utility classes.\n\nResult: Fast First Contentful Paint (FCP), low Time to Interactive (TTI), and higher organic search visibility.`,
        image: '/images/blog-performance.svg',
        author: 'TC Engineering Team',
        read_time: '4 min read',
        tags: 'Performance,SQLite,Node.js,SEO'
      },
      {
        slug: 'seo-first-semantic-html-tailwind-storefronts',
        title: 'Building SEO-First Fashion Storefronts with Semantic HTML5 and Tailwind CSS',
        excerpt: 'A practical technical guide to structured metadata, Open Graph tags, XML sitemaps, and semantic landmarks that help new stores rank within weeks.',
        content: `Ranking a new e-commerce brand on Google and Bing requires clean technical SEO from day one.\n\nEvery page on TC is built with:\n- Unique <title>, meta description, and meta keywords tailored to high-intent fashion queries.\n- Canonical URLs and Open Graph / Twitter Card metadata for rich social previews.\n- Semantic HTML5 (<header>, <main>, <article>, <section>, <footer>) so search crawlers understand page hierarchy.\n- Auto-generated /sitemap.xml and /robots.txt endpoints served directly from Express.\n\nCombined with fast Core Web Vitals, search engines can index and rank product and blog pages rapidly.`,
        image: '/images/blog-seo.svg',
        author: 'TC Growth & Web Team',
        read_time: '5 min read',
        tags: 'SEO,HTML5,Tailwind CSS,Web Vitals'
      },
      {
        slug: 'smart-inventory-and-secure-checkout-architecture',
        title: 'Designing Atomic Inventory & Secure Session Checkout in Node.js',
        excerpt: 'Learn how transactional SQLite order processing, bcrypt password hashing, and role-based access control keep customer data and stock counts accurate.',
        content: `When multiple shoppers check out simultaneously, race conditions can oversell limited-edition fashion drops.\n\nIn TC's backend architecture:\n- Passwords are salted and hashed with bcryptjs before storage.\n- Sessions are HTTP-only and role-checked via middleware (requireAuth and requireAdmin).\n- Order placement validates stock availability and records itemized line items atomically.\n\nThis ensures reliable inventory tracking for admins and a seamless, trustworthy checkout for customers.`,
        image: '/images/blog-architecture.svg',
        author: 'TC Systems Architect',
        read_time: '6 min read',
        tags: 'Security,Node.js,Architecture,E-Commerce'
      }
    ];

    for (const b of seedBlogs) {
      await run(
        'INSERT INTO blogs (slug, title, excerpt, content, image, author, read_time, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [b.slug, b.title, b.excerpt, b.content, b.image, b.author, b.read_time, b.tags]
      );
    }
  }
}

module.exports = { db, run, get, all, initDb };
