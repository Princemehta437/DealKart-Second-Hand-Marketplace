// ===========================================
// Auth routes: signup, login, forgot password
// ===========================================
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db/db').adapter;
const { signToken } = require('../utils/jwt');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    city: user.city,
    bio: user.bio,
    role: user.role,
    verified: !!user.verified,
    avatarColor: user.avatar_color,
    createdAt: user.created_at
  };
}

function generateOTP() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function sendOTP(identifier, code, purpose) {
  console.log(`\n[DealKart OTP] -> ${identifier} | purpose: ${purpose} | code: ${code}\n`);
}

// POST /api/auth/signup
router.post('/signup', (req, res) => {
  const { name, email, phone, password, city, role } = req.body;
  if (!name || !password || (!email && !phone)) {
    return res.status(400).json({ error: 'Name, password, and either email or phone are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ? OR phone = ?').get(email || null, phone || null);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email or phone already exists.' });
  }
  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    'INSERT INTO users (name, email, phone, password_hash, city, role) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(name, email || null, phone || null, hash, city || null, role || 'buyer');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
  const token = signToken({ id: user.id });
  res.status(201).json({ token, user: publicUser(user) });
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { email, phone, password } = req.body;
  if (!password || (!email && !phone)) {
    return res.status(400).json({ error: 'Email or phone, and password are required.' });
  }
  const user = email
    ? db.prepare('SELECT * FROM users WHERE email = ?').get(email)
    : db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }
  const token = signToken({ id: user.id });
  res.json({ token, user: publicUser(user) });
});

// POST /api/auth/send-otp
router.post('/send-otp', (req, res) => {
  const { identifier, purpose } = req.body;
  if (!identifier) return res.status(400).json({ error: 'identifier is required.' });
  const code = generateOTP();
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO otp_codes (identifier, code, purpose, expires_at) VALUES (?, ?, ?, ?)')
    .run(identifier, code, purpose || 'login', expires);
  sendOTP(identifier, code, purpose);
  res.json({ message: 'OTP sent successfully.' });
});

// POST /api/auth/verify-otp
router.post('/verify-otp', (req, res) => {
  const { identifier, code, purpose, name } = req.body;
  if (!identifier || !code) return res.status(400).json({ error: 'identifier and code are required.' });
  const otp = db.prepare(
    "SELECT * FROM otp_codes WHERE identifier = ? AND code = ? AND used = 0 ORDER BY id DESC LIMIT 1"
  ).get(identifier, code);
  if (!otp) return res.status(400).json({ error: 'Invalid or expired OTP.' });
  const now = new Date().toISOString();
  if (otp.expires_at < now) return res.status(400).json({ error: 'OTP has expired.' });
  db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otp.id);
  let user = db.prepare('SELECT * FROM users WHERE phone = ? OR email = ?').get(identifier, identifier);
  if (!user && purpose === 'signup') {
    const randomPassword = crypto.randomBytes(16).toString('hex');
    const hash = bcrypt.hashSync(randomPassword, 10);
    const isEmail = identifier.includes('@');
    const result = db.prepare(
      'INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)'
    ).run(name || 'New User', isEmail ? identifier : null, isEmail ? null : identifier, hash);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
  }
  if (!user) return res.status(404).json({ error: 'No account found. Please sign up first.' });
  const token = signToken({ id: user.id });
  res.json({ token, user: publicUser(user) });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', (req, res) => {
  const { identifier } = req.body;
  if (!identifier) return res.status(400).json({ error: 'Email or phone is required.' });
  const user = db.prepare('SELECT * FROM users WHERE email = ? OR phone = ?').get(identifier, identifier);
  if (!user) return res.json({ message: 'If an account exists, a reset code has been sent.' });
  const code = generateOTP();
  const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  db.prepare("INSERT INTO otp_codes (identifier, code, purpose, expires_at) VALUES (?, ?, 'reset', ?)")
    .run(identifier, code, expires);
  sendOTP(identifier, code, 'reset');
  res.json({ message: 'If an account exists, a reset code has been sent.' });
});

// POST /api/auth/reset-password
router.post('/reset-password', (req, res) => {
  const { identifier, code, newPassword } = req.body;
  if (!identifier || !code || !newPassword) {
    return res.status(400).json({ error: 'identifier, code, and newPassword are required.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  const otp = db.prepare(
    "SELECT * FROM otp_codes WHERE identifier = ? AND code = ? AND purpose = 'reset' AND used = 0 ORDER BY id DESC LIMIT 1"
  ).get(identifier, code);
  if (!otp) return res.status(400).json({ error: 'Invalid or expired reset code.' });
  const now = new Date().toISOString();
  if (otp.expires_at < now) return res.status(400).json({ error: 'Reset code has expired.' });
  const user = db.prepare('SELECT * FROM users WHERE email = ? OR phone = ?').get(identifier, identifier);
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
  db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otp.id);
  res.json({ message: 'Password reset successfully.' });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// PUT /api/auth/me
router.put('/me', requireAuth, (req, res) => {
  const { name, city, bio, role } = req.body;
  db.prepare('UPDATE users SET name = COALESCE(?, name), city = COALESCE(?, city), bio = COALESCE(?, bio), role = COALESCE(?, role) WHERE id = ?')
    .run(name || null, city || null, bio || null, role || null, req.user.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: publicUser(user) });
});

module.exports = router;