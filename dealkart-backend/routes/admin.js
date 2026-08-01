// ===========================================
// Admin Routes — Teacher Demo Dashboard
// No auth restriction (for demo purposes).
// In production: add isAdmin middleware!
//
// GET /api/admin/stats     — collection counts
// GET /api/admin/users     — all users
// GET /api/admin/listings  — all listings
// GET /api/admin/messages  — all messages
// ===========================================
const express      = require('express');
const User         = require('../models/User');
const Listing      = require('../models/Listing');
const Conversation = require('../models/Conversation');
const Message      = require('../models/Message');
const Transaction  = require('../models/Transaction');
const Review       = require('../models/Review');
const Dispute      = require('../models/Dispute');
const Alert        = require('../models/Alert');

const router = express.Router();

// ── GET /api/admin/stats ───────────────────
// Returns live counts from all MongoDB collections
router.get('/stats', async (req, res) => {
  try {
    const [
      users, listings, conversations, messages,
      transactions, reviews, disputes, alerts,
      activeListings, soldListings
    ] = await Promise.all([
      User.countDocuments(),
      Listing.countDocuments(),
      Conversation.countDocuments(),
      Message.countDocuments(),
      Transaction.countDocuments(),
      Review.countDocuments(),
      Dispute.countDocuments(),
      Alert.countDocuments(),
      Listing.countDocuments({ status: 'active' }),
      Listing.countDocuments({ status: 'sold' })
    ]);

    res.json({
      collections: {
        users, listings, conversations, messages,
        transactions, reviews, disputes, alerts
      },
      listings: { active: activeListings, sold: soldListings },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/users ───────────────────
router.get('/users', async (req, res) => {
  try {
    const page  = Math.max(Number(req.query.page)  || 1, 1);
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const skip  = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find()
        .select('-passwordHash -otpCodes')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments()
    ]);

    res.json({
      users: users.map(u => ({
        id:          u._id,
        name:        u.name,
        email:       u.email,
        phone:       u.phone,
        city:        u.city,
        role:        u.role,
        verified:    u.verified,
        wishlistCount: (u.wishlist || []).length,
        createdAt:   u.createdAt
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/listings ────────────────
router.get('/listings', async (req, res) => {
  try {
    const page  = Math.max(Number(req.query.page)  || 1, 1);
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const skip  = (page - 1) * limit;

    const [listings, total] = await Promise.all([
      Listing.find()
        .populate('seller', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Listing.countDocuments()
    ]);

    res.json({
      listings: listings.map(l => ({
        id:         l._id,
        title:      l.title,
        category:   l.category,
        condition:  l.condition,
        price:      l.price,
        location:   l.location,
        status:     l.status,
        views:      l.views,
        imageCount: (l.images || []).length,
        sellerName: l.seller?.name,
        sellerEmail: l.seller?.email,
        createdAt:  l.createdAt
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/messages ────────────────
router.get('/messages', async (req, res) => {
  try {
    const page  = Math.max(Number(req.query.page)  || 1, 1);
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const skip  = (page - 1) * limit;

    const [messages, total] = await Promise.all([
      Message.find()
        .populate('sender',       'name email')
        .populate({
          path: 'conversation',
          populate: { path: 'listing', select: 'title' }
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Message.countDocuments()
    ]);

    res.json({
      messages: messages.map(m => ({
        id:           m._id,
        type:         m.type,
        body:         m.body || (m.type === 'offer' ? `Offer: ₹${m.offerAmount}` : ''),
        offerAmount:  m.offerAmount,
        offerStatus:  m.offerStatus,
        senderName:   m.sender?.name,
        senderEmail:  m.sender?.email,
        listingTitle: m.conversation?.listing?.title,
        conversationId: m.conversation?._id,
        createdAt:    m.createdAt
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/transactions ────────────
router.get('/transactions', async (req, res) => {
  try {
    const txs = await Transaction.find()
      .populate('listing', 'title')
      .populate('buyer',   'name')
      .populate('seller',  'name')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({
      transactions: txs.map(t => ({
        id:           t._id,
        listingTitle: t.listing?.title,
        buyerName:    t.buyer?.name,
        sellerName:   t.seller?.name,
        amount:       t.amount,
        status:       t.status,
        createdAt:    t.createdAt
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
