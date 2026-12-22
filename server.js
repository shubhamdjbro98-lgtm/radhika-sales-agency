import express from 'express';
import session from 'express-session';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import db from './src/db.js';
import { translations, productCategories } from './src/i18n.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

if (IS_PROD) {
  app.set('trust proxy', 1);
}

const SHOP = {
  name_en: 'Radhika Sales Agency',
  name_mr: 'राधिका सेल्स एजन्सी',
  address_en: '10th Lane, Behind Bus Stand, Jayasingpur, Maharashtra 416101',
  address_mr: '१०वी गल्ली, बस स्टँड मागे, जयसिंहपूर, महाराष्ट्र ४१६१०१',
  phone1: '9271418547',
  phone2: '9890426187',
  whatsapp: '919271418547', // with country code
  whatsappDisplay: '9271418547',
  email: 'vivekanandjadhav21@gmail.com',
  hours_en: '9:00 AM to 9:00 PM (Everyday)',
  hours_mr: 'सकाळी 9:00 ते रात्री 9:00 (दररोज)',
  mapQuery: 'Radhika Sales Agency 10th Lane Behind Bus Stand Jayasingpur 416101 Maharashtra',
  serviceArea_en: 'All over Maharashtra',
  serviceArea_mr: 'संपूर्ण महाराष्ट्र'
};

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'radhika-sales-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PROD,
    maxAge: 1000 * 60 * 60 * 24 * 7
  }
}));

// Language + locals middleware
app.use((req, res, next) => {
  const qLang = req.query.lang;
  if (qLang === 'en' || qLang === 'mr') {
    req.session.lang = qLang;
  }
  const lang = req.session.lang || 'en';
  req.lang = lang;
  res.locals.lang = lang;
  res.locals.t = translations[lang];
  res.locals.altLang = lang === 'en' ? 'mr' : 'en';
  res.locals.altLangLabel = lang === 'en' ? 'मराठी' : 'English';
  res.locals.shop = SHOP;
  res.locals.shopName = lang === 'mr' ? SHOP.name_mr : SHOP.name_en;
  res.locals.shopAddress = lang === 'mr' ? SHOP.address_mr : SHOP.address_en;
  res.locals.shopHours = lang === 'mr' ? SHOP.hours_mr : SHOP.hours_en;
  res.locals.serviceArea = lang === 'mr' ? SHOP.serviceArea_mr : SHOP.serviceArea_en;
  res.locals.currentUser = req.session.user || null;
  res.locals.isAdmin = req.session.user?.role === 'admin';
  res.locals.path = req.path;
  res.locals.query = req.query;
  res.locals.categories = productCategories;
  res.locals.mapEmbedUrl = `https://www.google.com/maps?q=${encodeURIComponent(SHOP.mapQuery)}&output=embed`;
  res.locals.mapLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SHOP.mapQuery)}`;
  // flash
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  next();
});

function setFlash(req, type, message) {
  req.session.flash = { type, message };
}

function requireAuth(req, res, next) {
  if (!req.session.user) {
    setFlash(req, 'error', req.lang === 'mr' ? 'कृपया प्रथम लॉगिन करा.' : 'Please login first.');
    return res.redirect('/login?lang=' + req.lang);
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin') {
    setFlash(req, 'error', req.lang === 'mr' ? 'अ‍ॅडमिन प्रवेश आवश्यक.' : 'Admin access required.');
    return res.redirect('/admin/login?lang=' + req.lang);
  }
  next();
}

function getProducts({ category, activeOnly = true } = {}) {
  let sql = 'SELECT * FROM products';
  const conds = [];
  const params = {};
  if (activeOnly) conds.push('is_active = 1');
  if (category) { conds.push('(category_en = @category OR category_mr = @category)'); params.category = category; }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' ORDER BY sort_order ASC, id ASC';
  return db.prepare(sql).all(params);
}

function getProductBySlug(slug) {
  return db.prepare('SELECT * FROM products WHERE slug = ?').get(slug);
}

function parseJsonField(val, fallback = []) {
  try { return JSON.parse(val || '[]'); } catch { return fallback; }
}

function productForView(p, lang) {
  if (!p) return null;
  return {
    ...p,
    name: lang === 'mr' ? p.name_mr : p.name_en,
    category: lang === 'mr' ? p.category_mr : p.category_en,
    short: lang === 'mr' ? p.short_mr : p.short_en,
    description: lang === 'mr' ? p.description_mr : p.description_en,
    specs: parseJsonField(lang === 'mr' ? p.specs_mr : p.specs_en),
    applications: parseJsonField(lang === 'mr' ? p.applications_mr : p.applications_en)
  };
}

function buildWhatsAppMessage({ name, phone, product, quantity, address, message, lang }) {
  const lines = lang === 'mr'
    ? [
        'नमस्कार, मला कोटेशन हवे आहे.',
        `नाव: ${name}`,
        `मोबाईल: ${phone}`,
        `उत्पादन: ${product}`,
        quantity ? `प्रमाण: ${quantity}` : null,
        address ? `पत्ता: ${address}` : null,
        message ? `मेसेज: ${message}` : null,
        '',
        'कृपया किंमत/कोटेशन कळवा. धन्यवाद.'
      ]
    : [
        'Hello, I would like to get a quotation.',
        `Name: ${name}`,
        `Mobile: ${phone}`,
        `Product: ${product}`,
        quantity ? `Quantity: ${quantity}` : null,
        address ? `Address: ${address}` : null,
        message ? `Message: ${message}` : null,
        '',
        'Please share the price/quotation. Thank you.'
      ];
  return lines.filter(Boolean).join('\n');
}

function waLink(text) {
  return `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}`;
}

async function notifyAdminNewInquiry(inquiry) {
  // Optional webhook notification (WhatsApp Cloud API / custom webhook)
  const webhook = process.env.ADMIN_NOTIFY_WEBHOOK;
  if (webhook) {
    try {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'new_inquiry', shop: SHOP.name_en, inquiry })
      });
    } catch (e) {
      console.error('Notify webhook failed:', e.message);
    }
  }
  // Optional WhatsApp Cloud API direct message
  const token = process.env.WHATSAPP_CLOUD_TOKEN;
  const phoneId = process.env.WHATSAPP_CLOUD_PHONE_ID;
  const adminWa = process.env.ADMIN_WHATSAPP_NUMBER; // e.g. 919271418547
  if (token && phoneId && adminWa) {
    try {
      const body = `New quote request (#${inquiry.id})\nName: ${inquiry.name}\nPhone: ${inquiry.phone}\nProduct: ${inquiry.product_interest}\nQty: ${inquiry.quantity || '-'}\nAddress: ${inquiry.address || '-'}\nMessage: ${inquiry.message || '-'}`;
      await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: adminWa,
          type: 'text',
          text: { body }
        })
      });
    } catch (e) {
      console.error('WhatsApp Cloud notify failed:', e.message);
    }
  }
}

// ---------- Public routes ----------
app.get('/', (req, res) => {
  const products = getProducts().slice(0, 6).map(p => productForView(p, req.lang));
  res.render('home', { title: res.locals.t.nav.home, products });
});

app.get('/products', (req, res) => {
  const category = req.query.category || '';
  const products = getProducts({ category: category || undefined }).map(p => productForView(p, req.lang));
  const allCategories = [...new Set(getProducts().map(p => req.lang === 'mr' ? p.category_mr : p.category_en))];
  res.render('products', { title: res.locals.t.products.title, products, category, allCategories });
});

app.get('/products/:slug', (req, res) => {
  const p = getProductBySlug(req.params.slug);
  if (!p || !p.is_active) {
    return res.status(404).render('404', { title: 'Not Found' });
  }
  const product = productForView(p, req.lang);
  const related = getProducts().filter(x => x.id !== p.id && x.category_en === p.category_en).slice(0, 3).map(x => productForView(x, req.lang));
  res.render('product-detail', { title: product.name, product, related });
});

app.get('/about', (req, res) => {
  res.render('about', { title: res.locals.t.about.title });
});

app.get('/contact', (req, res) => {
  const products = getProducts();
  res.render('contact', { title: res.locals.t.contact.title, products: products.map(p => productForView(p, req.lang)) });
});

app.post('/contact', (req, res) => {
  const { name, phone, message, product_interest } = req.body;
  if (!name || !phone) {
    setFlash(req, 'error', req.lang === 'mr' ? 'नाव आणि फोन नंबर आवश्यक आहे.' : 'Name and phone are required.');
    return res.redirect('/contact?lang=' + req.lang);
  }
  db.prepare(`INSERT INTO contact_messages (name,phone,message,product_interest,language,status) VALUES (?,?,?,?,?,?)`)
    .run(name.trim(), phone.trim(), (message || '').trim(), (product_interest || '').trim(), req.lang, 'new');
  setFlash(req, 'success', res.locals.t.contact.success);
  res.redirect('/contact?lang=' + req.lang);
});

// Quote / WhatsApp order
app.get('/quote', (req, res) => {
  const products = getProducts().map(p => productForView(p, req.lang));
  const selected = req.query.product || '';
  res.render('quote', { title: res.locals.t.quote.title, products, selected });
});

app.post('/quote', async (req, res) => {
  const { name, phone, product_interest, quantity, address, message } = req.body;
  if (!name || !phone || !product_interest) {
    setFlash(req, 'error', req.lang === 'mr' ? 'कृपया नाव, मोबाईल आणि उत्पादन भरा.' : 'Please fill name, mobile and product.');
    return res.redirect('/quote?lang=' + req.lang + (product_interest ? '&product=' + encodeURIComponent(product_interest) : ''));
  }
  const info = db.prepare(`INSERT INTO inquiries (user_id,name,phone,message,product_interest,quantity,address,language,status,source)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(req.session.user?.id || null, name.trim(), phone.trim(), (message||'').trim(), (product_interest||'').trim(), (quantity||'').trim(), (address||'').trim(), req.lang, 'new', 'whatsapp-quote');

  const inquiry = { id: info.lastInsertRowid, name: name.trim(), phone: phone.trim(), message: (message||'').trim(), product_interest: (product_interest||'').trim(), quantity: (quantity||'').trim(), address: (address||'').trim(), language: req.lang };
  await notifyAdminNewInquiry(inquiry);

  const text = buildWhatsAppMessage({ name: name.trim(), phone: phone.trim(), product: product_interest.trim(), quantity: (quantity||'').trim(), address: (address||'').trim(), message: (message||'').trim(), lang: req.lang });
  const url = waLink(text);
  // For normal form posts, redirect to WhatsApp
  return res.redirect(url);
});

// ---------- Auth ----------
app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/account?lang=' + req.lang);
  res.render('login', { title: res.locals.t.auth.loginTitle, error: null });
});

app.post('/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ? AND role = ?').get((email || '').trim().toLowerCase(), 'customer');
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
    return res.status(401).render('login', { title: res.locals.t.auth.loginTitle, error: req.lang === 'mr' ? 'अवैध ईमेल किंवा पासवर्ड.' : 'Invalid email or password.' });
  }
  req.session.user = { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role };
  res.redirect('/account?lang=' + req.lang);
});

app.get('/register', (req, res) => {
  if (req.session.user) return res.redirect('/account?lang=' + req.lang);
  res.render('register', { title: res.locals.t.auth.registerTitle, error: null, form: {} });
});

app.post('/register', (req, res) => {
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const phone = (req.body.phone || '').trim();
  const password = req.body.password || '';
  const form = { name, email, phone };
  if (!name || !email || !password) {
    return res.status(400).render('register', { title: res.locals.t.auth.registerTitle, error: req.lang === 'mr' ? 'सर्व आवश्यक माहिती भरा.' : 'Please fill all required fields.', form });
  }
  if (password.length < 6) {
    return res.status(400).render('register', { title: res.locals.t.auth.registerTitle, error: req.lang === 'mr' ? 'पासवर्ड किमान 6 अक्षरांचा असावा.' : 'Password must be at least 6 characters.', form });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(400).render('register', { title: res.locals.t.auth.registerTitle, error: req.lang === 'mr' ? 'हा ईमेल आधीच नोंदणीकृत आहे.' : 'This email is already registered.', form });
  }
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(`INSERT INTO users (name,email,phone,password_hash,role,provider) VALUES (?,?,?,?,?,?)`)
    .run(name, email, phone, hash, 'customer', 'local');
  req.session.user = { id: info.lastInsertRowid, name, email, phone, role: 'customer' };
  setFlash(req, 'success', req.lang === 'mr' ? 'खाते तयार झाले.' : 'Account created successfully.');
  res.redirect('/account?lang=' + req.lang);
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/?lang=' + (req.lang || 'en'));
  });
});

// Placeholder OAuth routes (ready for real keys)
app.get('/auth/google', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    setFlash(req, 'error', req.lang === 'mr' ? 'Google लॉगिन सेटअप बाकी आहे. कृपया ईमेल/पासवर्डने लॉगिन करा.' : 'Google login setup is pending. Please login with email/password for now.');
    return res.redirect('/login?lang=' + req.lang);
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account'
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

app.get('/auth/google/callback', async (req, res) => {
  const { code } = req.query;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!code || !clientId || !clientSecret || !redirectUri) {
    setFlash(req, 'error', 'Google login could not be completed.');
    return res.redirect('/login?lang=' + req.lang);
  }
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' })
    });
    const tokenData = await tokenRes.json();
    const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const profile = await userRes.json();
    if (!profile.email) throw new Error('No email from Google');
    let user = db.prepare('SELECT * FROM users WHERE email = ?').get(profile.email.toLowerCase());
    if (!user) {
      const hash = bcrypt.hashSync(Math.random().toString(36) + Date.now(), 10);
      const info = db.prepare(`INSERT INTO users (name,email,phone,password_hash,role,provider) VALUES (?,?,?,?,?,?)`)
        .run(profile.name || 'Google User', profile.email.toLowerCase(), '', hash, 'customer', 'google');
      user = { id: info.lastInsertRowid, name: profile.name || 'Google User', email: profile.email.toLowerCase(), phone: '', role: 'customer' };
    }
    req.session.user = { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role };
    res.redirect('/account?lang=' + req.lang);
  } catch (e) {
    console.error('Google auth error', e);
    setFlash(req, 'error', 'Google login failed. Please try again.');
    res.redirect('/login?lang=' + req.lang);
  }
});

app.get('/auth/apple', (req, res) => {
  // Apple Sign-In requires Apple Developer config (Service ID, Team ID, Key ID, private key).
  setFlash(req, 'error', req.lang === 'mr' ? 'Apple लॉगिन सेटअप बाकी आहे. कृपया ईमेल/पासवर्डने लॉगिन करा.' : 'Apple login setup is pending. Please login with email/password for now.');
  res.redirect('/login?lang=' + req.lang);
});

app.get('/account', requireAuth, (req, res) => {
  const inquiries = db.prepare('SELECT * FROM inquiries WHERE user_id = ? ORDER BY id DESC').all(req.session.user.id);
  res.render('account', { title: res.locals.t.account.title, inquiries });
});

// ---------- Admin ----------
app.get('/admin/login', (req, res) => {
  if (req.session.user?.role === 'admin') return res.redirect('/admin?lang=' + req.lang);
  res.render('admin-login', { title: res.locals.t.admin.loginTitle, error: null });
});

app.post('/admin/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE email = ? AND role='admin'").get((email||'').trim().toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
    return res.status(401).render('admin-login', { title: res.locals.t.admin.loginTitle, error: req.lang === 'mr' ? 'अवैध लॉगिन.' : 'Invalid login.' });
  }
  req.session.user = { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role };
  res.redirect('/admin?lang=' + req.lang);
});

app.get('/admin', requireAdmin, (req, res) => {
  const tab = req.query.tab || 'inquiries';
  const inquiries = db.prepare(`SELECT i.*, u.name as user_name, u.email as user_email FROM inquiries i LEFT JOIN users u ON u.id=i.user_id ORDER BY i.id DESC`).all();
  const contacts = db.prepare('SELECT * FROM contact_messages ORDER BY id DESC').all();
  const products = db.prepare('SELECT * FROM products ORDER BY sort_order ASC, id ASC').all();
  const customers = db.prepare("SELECT id,name,email,phone,provider,created_at FROM users WHERE role='customer' ORDER BY id DESC").all();
  const counts = {
    newInquiries: inquiries.filter(i => i.status === 'new').length,
    newContacts: contacts.filter(c => c.status === 'new').length,
    products: products.length,
    customers: customers.length
  };
  res.render('admin', { title: res.locals.t.admin.title, tab, inquiries, contacts, products, customers, counts });
});

app.post('/admin/inquiries/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body;
  const allowed = ['new','contacted','quoted','closed'];
  if (allowed.includes(status)) {
    db.prepare('UPDATE inquiries SET status=? WHERE id=?').run(status, req.params.id);
  }
  res.redirect('/admin?tab=inquiries&lang=' + req.lang);
});

app.post('/admin/contacts/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body;
  const allowed = ['new','contacted','closed'];
  if (allowed.includes(status)) {
    db.prepare('UPDATE contact_messages SET status=? WHERE id=?').run(status, req.params.id);
  }
  res.redirect('/admin?tab=contacts&lang=' + req.lang);
});

app.post('/admin/products/:id/toggle', requireAdmin, (req, res) => {
  db.prepare('UPDATE products SET is_active = CASE WHEN is_active=1 THEN 0 ELSE 1 END WHERE id=?').run(req.params.id);
  res.redirect('/admin?tab=products&lang=' + req.lang);
});

app.post('/admin/products/:id/delete', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM products WHERE id=?').run(req.params.id);
  res.redirect('/admin?tab=products&lang=' + req.lang);
});

app.get('/admin/products/new', requireAdmin, (req, res) => {
  res.render('admin-product-form', { title: res.locals.t.admin.addProduct, product: null, error: null });
});

app.post('/admin/products/new', requireAdmin, (req, res) => {
  try {
    const b = req.body;
    const slug = (b.slug || b.name_en || '').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    db.prepare(`INSERT INTO products (slug,category_en,category_mr,name_en,name_mr,short_en,short_mr,description_en,description_mr,specs_en,specs_mr,applications_en,applications_mr,image,brand,sort_order,is_active)
      VALUES (@slug,@category_en,@category_mr,@name_en,@name_mr,@short_en,@short_mr,@description_en,@description_mr,@specs_en,@specs_mr,@applications_en,@applications_mr,@image,@brand,@sort_order,@is_active)`)
      .run({
        slug, category_en: b.category_en||'', category_mr: b.category_mr||b.category_en||'',
        name_en: b.name_en||'', name_mr: b.name_mr||b.name_en||'',
        short_en: b.short_en||'', short_mr: b.short_mr||b.short_en||'',
        description_en: b.description_en||'', description_mr: b.description_mr||b.description_en||'',
        specs_en: b.specs_en || '[]', specs_mr: b.specs_mr || b.specs_en || '[]',
        applications_en: b.applications_en || '[]', applications_mr: b.applications_mr || b.applications_en || '[]',
        image: b.image || '/images/products/placeholder.svg', brand: b.brand||'', sort_order: Number(b.sort_order||0), is_active: b.is_active ? 1 : 0
      });
    res.redirect('/admin?tab=products&lang=' + req.lang);
  } catch (e) {
    res.status(400).render('admin-product-form', { title: res.locals.t.admin.addProduct, product: req.body, error: e.message });
  }
});

app.get('/admin/products/:id/edit', requireAdmin, (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
  if (!product) return res.redirect('/admin?tab=products&lang=' + req.lang);
  res.render('admin-product-form', { title: 'Edit Product', product, error: null });
});

app.post('/admin/products/:id/edit', requireAdmin, (req, res) => {
  const b = req.body;
  try {
    db.prepare(`UPDATE products SET category_en=@category_en,category_mr=@category_mr,name_en=@name_en,name_mr=@name_mr,
      short_en=@short_en,short_mr=@short_mr,description_en=@description_en,description_mr=@description_mr,
      specs_en=@specs_en,specs_mr=@specs_mr,applications_en=@applications_en,applications_mr=@applications_mr,
      image=@image,brand=@brand,sort_order=@sort_order,is_active=@is_active WHERE id=@id`)
      .run({
        id: req.params.id,
        category_en: b.category_en||'', category_mr: b.category_mr||b.category_en||'',
        name_en: b.name_en||'', name_mr: b.name_mr||b.name_en||'',
        short_en: b.short_en||'', short_mr: b.short_mr||b.short_en||'',
        description_en: b.description_en||'', description_mr: b.description_mr||b.description_en||'',
        specs_en: b.specs_en || '[]', specs_mr: b.specs_mr || b.specs_en || '[]',
        applications_en: b.applications_en || '[]', applications_mr: b.applications_mr || b.applications_en || '[]',
        image: b.image || '/images/products/placeholder.svg', brand: b.brand||'', sort_order: Number(b.sort_order||0), is_active: b.is_active ? 1 : 0
      });
    res.redirect('/admin?tab=products&lang=' + req.lang);
  } catch (e) {
    res.status(400).render('admin-product-form', { title: 'Edit Product', product: { ...b, id: req.params.id }, error: e.message });
  }
});

// 404
app.use((req, res) => {
  res.status(404).render('404', { title: res.locals.t.common.notFound });
});

app.listen(PORT, () => {
  console.log(`Radhika Sales Agency website running at http://localhost:${PORT}`);
  console.log(`Admin login: admin@radhikasales.com / admin123 (change after first login)`);
});
