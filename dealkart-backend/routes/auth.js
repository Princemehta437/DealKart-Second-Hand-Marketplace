// ===========================================
// Auth Routes — MongoDB / Mongoose Edition
// POST /signup, POST /login, GET /me, PUT /me
// POST /send-otp, POST /verify-otp
// POST /forgot-password, POST /reset-password
// ===========================================
const express = require('express');
const bcrypt  = require('bcryptjs');
const crypto  = require('crypto');
const User    = require('../models/User');
const { signToken }   = require('../utils/jwt');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// ── Helpers ────────────────────────────────
function generateOTP() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function sendOTP(identifier, code, purpose) {
  // In production: send via email (Nodemailer/SendGrid) or SMS (Twilio)
  console.log(`\n[DealKart OTP] → ${identifier} | purpose: ${purpose} | code: ${code}\n`);
}

// ── POST /api/auth/signup ──────────────────
router.post('/signup', async (req, res) => {
  try {
    const { name, email, phone, password, city, role } = req.body;

    if (!name || !password || (!email && !phone)) {
      return res.status(400).json({ error: 'Name, password, and email or phone are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const query = [];
    if (email)  query.push({ email:  email.toLowerCase() });
    if (phone)  query.push({ phone });
    const existing = await User.findOne({ $or: query });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email or phone already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email:        email ? email.toLowerCase() : undefined,
      phone:        phone || undefined,
      passwordHash,
      city:         city || undefined,
      role:         role || 'buyer'
    });

    const token = signToken({ id: user._id });
    res.status(201).json({ token, user: user.toPublic() });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/auth/login ───────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, phone, password } = req.body;
    if (!password || (!email && !phone)) {
      return res.status(400).json({ error: 'Email or phone, and password are required.' });
    }

    const user = email
      ? await User.findOne({ email: email.toLowerCase() })
      : await User.findOne({ phone });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = signToken({ id: user._id });
    res.json({ token, user: user.toPublic() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/auth/send-otp ────────────────
router.post('/send-otp', async (req, res) => {
  try {
    const { identifier, purpose } = req.body;
    if (!identifier) return res.status(400).json({ error: 'identifier is required.' });

    const code    = generateOTP();
    const expires = new Date(Date.now() + 10 * 60 * 1000);

    // Store OTP in the user document if they exist, else in a temp user
    let user = await User.findOne({ $or: [{ email: identifier.toLowerCase() }, { phone: identifier }] });
    if (!user) {
      // For signup flow, store against a temp placeholder
      user = await User.findOneAndUpdate(
        { email: identifier.toLowerCase() },
        { $setOnInsert: { name: 'Pending', email: identifier.toLowerCase(), passwordHash: 'pending', role: 'buyer' } },
        { upsert: true, new: true }
      );
    }

    await User.findByIdAndUpdate(user._id, {
      $push: { otpCodes: { identifier, code, purpose: purpose || 'login', expiresAt: expires } }
    });

    sendOTP(identifier, code, purpose);
    res.json({ message: 'OTP sent successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/auth/verify-otp ─────────────
router.post('/verify-otp', async (req, res) => {
  try {
    const { identifier, code, purpose, name } = req.body;
    if (!identifier || !code) return res.status(400).json({ error: 'identifier and code are required.' });

    const user = await User.findOne({
      $or: [{ email: identifier.toLowerCase() }, { phone: identifier }],
      'otpCodes': {
        $elemMatch: {
          identifier,
          code,
          purpose:   purpose || 'login',
          used:      false,
          expiresAt: { $gt: new Date() }
        }
      }
    });

    if (!user) return res.status(400).json({ error: 'Invalid or expired OTP.' });

    // Mark OTP used
    await User.updateOne(
      { _id: user._id, 'otpCodes.code': code, 'otpCodes.identifier': identifier },
      { $set: { 'otpCodes.$.used': true } }
    );

    const token = signToken({ id: user._id });
    res.json({ token, user: user.toPublic() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/auth/forgot-password ────────
router.post('/forgot-password', async (req, res) => {
  try {
    const { identifier } = req.body;
    if (!identifier) return res.status(400).json({ error: 'Email or phone is required.' });

    const user = await User.findOne({
      $or: [{ email: identifier.toLowerCase() }, { phone: identifier }]
    });

    if (!user) return res.json({ message: 'If an account exists, a reset code has been sent.' });

    const code    = generateOTP();
    const expires = new Date(Date.now() + 15 * 60 * 1000);

    await User.findByIdAndUpdate(user._id, {
      $push: { otpCodes: { identifier, code, purpose: 'reset', expiresAt: expires } }
    });

    sendOTP(identifier, code, 'reset');
    res.json({ message: 'If an account exists, a reset code has been sent.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/auth/reset-password ─────────
router.post('/reset-password', async (req, res) => {
  try {
    const { identifier, code, newPassword } = req.body;
    if (!identifier || !code || !newPassword) {
      return res.status(400).json({ error: 'identifier, code, and newPassword are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const user = await User.findOne({
      $or: [{ email: identifier.toLowerCase() }, { phone: identifier }],
      'otpCodes': {
        $elemMatch: { identifier, code, purpose: 'reset', used: false, expiresAt: { $gt: new Date() } }
      }
    });

    if (!user) return res.status(400).json({ error: 'Invalid or expired reset code.' });

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await User.updateOne(
      { _id: user._id, 'otpCodes.code': code },
      {
        $set: {
          passwordHash,
          'otpCodes.$.used': true
        }
      }
    );

    res.json({ message: 'Password reset successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/auth/me ───────────────────────
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash -otpCodes');
    if (!user) return res.status(404).json({ error: 'User not found.' });
    res.json({ user: user.toPublic() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── PUT /api/auth/me ───────────────────────
router.put('/me', requireAuth, async (req, res) => {
  try {
    const { name, city, bio, role } = req.body;
    const updates = {};
    if (name) updates.name = name;
    if (city) updates.city = city;
    if (bio  !== undefined) updates.bio  = bio;
    if (role) updates.role = role;

    const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true });
    res.json({ user: user.toPublic() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;