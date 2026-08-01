// ===========================================
// Authentication middleware
// ===========================================
const { verifyToken } = require('../utils/jwt');
const db = require('../db/db').adapter;

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  try {
    const payload = verifyToken(token);
    const user = db.prepare('SELECT id, name, email, phone, city, role, verified, avatar_color FROM users WHERE id = ?').get(payload.id);
    if (!user) return res.status(401).json({ error: 'User not found. Please sign in again.' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = verifyToken(token);
    const user = db.prepare('SELECT id, name, email, phone, city, role, verified, avatar_color FROM users WHERE id = ?').get(payload.id);
    if (user) req.user = user;
  } catch (err) {}
  next();
}

module.exports = { requireAuth, optionalAuth };