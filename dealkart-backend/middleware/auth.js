// ===========================================
// Authentication middleware — MongoDB edition
// ===========================================
const { verifyToken } = require('../utils/jwt');
const User = require('../models/User');

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  try {
    const payload = verifyToken(token);
    const user = await User.findById(payload.id).select('-passwordHash -otpCodes').lean();
    if (!user) return res.status(401).json({ error: 'User not found. Please sign in again.' });
    req.user = { ...user, id: user._id.toString() };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

async function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = verifyToken(token);
    const user = await User.findById(payload.id).select('-passwordHash -otpCodes').lean();
    if (user) req.user = { ...user, id: user._id.toString() };
  } catch (err) { /* ignore */ }
  next();
}

module.exports = { requireAuth, optionalAuth };