const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const DATA_DIR = path.join(__dirname, 'data');

function readJSON(file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'));
  } catch (e) {
    return [];
  }
}
function writeJSON(file, data) {
  fs.writeFileSync(path.join(DATA_DIR, file), JSON.stringify(data, null, 2));
}

// Middleware
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: 'dev-secret-123',
  resave: false,
  saveUninitialized: true,
  cookie: { maxAge: 1000 * 60 * 60 }
}));

// Simple API routes

// Get all products
app.get('/api/products', (req, res) => {
  const products = readJSON('products.json');
  res.json(products);
});

// Get product by id
app.get('/api/products/:id', (req, res) => {
  const products = readJSON('products.json');
  const p = products.find(x => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  res.json(p);
});

// Auth: register (simple, not production ready)
app.post('/api/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email & password required' });
  const users = readJSON('users.json');
  if (users.find(u => u.email === email)) return res.status(400).json({ error: 'Email already used' });
  const user = { id: uuidv4(), name: name || '', email, password }; // plaintext for demo only
  users.push(user);
  writeJSON('users.json', users);
  req.session.user = { id: user.id, email: user.email, name: user.name };
  res.json({ ok: true, user: { id: user.id, email: user.email, name: user.name } });
});

// Login
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const users = readJSON('users.json');
  const user = users.find(u => u.email === email && u.password === password);
  if (!user) return res.status(400).json({ error: 'Invalid credentials' });
  req.session.user = { id: user.id, email: user.email, name: user.name };
  res.json({ ok: true, user: req.session.user });
});

// Logout
app.post('/api/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).json({ error: 'Cannot logout' });
    res.json({ ok: true });
  });
});

// Cart stored in session
app.get('/api/cart', (req, res) => {
  req.session.cart = req.session.cart || [];
  res.json(req.session.cart);
});
app.post('/api/cart', (req, res) => {
  const { productId, qty } = req.body;
  const products = readJSON('products.json');
  const p = products.find(x => x.id === productId);
  if (!p) return res.status(400).json({ error: 'Invalid product' });
  req.session.cart = req.session.cart || [];
  const item = req.session.cart.find(i => i.productId === productId);
  if (item) item.qty += Number(qty || 1);
  else req.session.cart.push({ productId, qty: Number(qty || 1) });
  res.json(req.session.cart);
});
app.post('/api/cart/remove', (req, res) => {
  const { productId } = req.body;
  req.session.cart = (req.session.cart || []).filter(i => i.productId !== productId);
  res.json(req.session.cart);
});
app.post('/api/cart/clear', (req, res) => {
  req.session.cart = [];
  res.json({ ok: true });
});

// Order processing (store in orders.json)
app.post('/api/orders', (req, res) => {
  const user = req.session.user || null;
  const cart = req.session.cart || [];
  if (cart.length === 0) return res.status(400).json({ error: 'Cart empty' });

  const products = readJSON('products.json');
  const orderItems = cart.map(i => {
    const p = products.find(x => x.id === i.productId);
    return {
      productId: i.productId,
      name: p ? p.title : 'Unknown',
      price: p ? p.price : 0,
      qty: i.qty
    };
  });
  const total = orderItems.reduce((s, it) => s + (it.price * it.qty), 0);

  const orders = readJSON('orders.json');
  const order = {
    id: uuidv4(),
    user: user ? { id: user.id, email: user.email, name: user.name } : null,
    items: orderItems,
    total,
    createdAt: new Date().toISOString()
  };
  orders.push(order);
  writeJSON('orders.json', orders);

  // clear cart
  req.session.cart = [];
  res.json({ ok: true, order });
});

// Simple admin endpoint to list orders (not protected)
app.get('/api/orders', (req, res) => {
  const orders = readJSON('orders.json');
  res.json(orders);
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(Server started on http://localhost:${PORT});
});