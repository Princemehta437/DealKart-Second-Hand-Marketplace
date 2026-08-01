// ===========================================
// Wishlist Routes — MongoDB / Mongoose Edition
// Uses embedded wishlist array in User model
// ===========================================
const express  = require('express');
const User     = require('../models/User');
const Listing  = require('../models/Listing');
const Alert    = require('../models/Alert');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function formatListing(l) {
  return {
    id:           l._id,
    title:        l.title,
    category:     l.category,
    condition:    l.condition,
    price:        l.price,
    original:     l.originalPrice,
    location:     l.location,
    images:       l.images || [],
    img:          (l.images && l.images[0]) || null,
    acceptOffers: l.acceptOffers,
    co2:          l.co2Estimate,
    status:       l.status,
    seller: l.seller ? {
      id:          l.seller._id,
      name:        l.seller.name,
      verified:    l.seller.verified,
      avatarColor: l.seller.avatarColor
    } : null
  };
}

// ── GET /api/wishlist ──────────────────────
router.get('/', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .populate({
        path: 'wishlist',
        populate: { path: 'seller', select: 'name verified avatarColor' }
      })
      .lean();

    res.json({ listings: (user.wishlist || []).map(formatListing) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/wishlist/alerts/all ──────────
// Must be before /:listingId to avoid "alerts" being treated as an ID
router.get('/alerts/all', requireAuth, async (req, res) => {
  try {
    const alerts = await Alert.find({ user: req.user.id }).sort({ createdAt: -1 }).lean();
    res.json({ alerts: alerts.map(a => ({ id: a._id, keyword: a.keyword, createdAt: a.createdAt })) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/wishlist/alerts ──────────────
router.post('/alerts', requireAuth, async (req, res) => {
  try {
    const { keyword } = req.body;
    if (!keyword || !keyword.trim()) return res.status(400).json({ error: 'keyword is required.' });
    const alert = await Alert.create({ user: req.user.id, keyword: keyword.trim() });
    res.status(201).json({ alert: { id: alert._id, keyword: alert.keyword } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/wishlist/alerts/:id ───────
router.delete('/alerts/:id', requireAuth, async (req, res) => {
  try {
    await Alert.findOneAndDelete({ _id: req.params.id, user: req.user.id });
    res.json({ message: 'Alert removed.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/wishlist/:listingId ──────────
router.post('/:listingId', requireAuth, async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.listingId);
    if (!listing) return res.status(404).json({ error: 'Listing not found.' });

    await User.findByIdAndUpdate(req.user.id, {
      $addToSet: { wishlist: listing._id }
    });
    res.json({ message: 'Added to wishlist.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/wishlist/:listingId ───────
router.delete('/:listingId', requireAuth, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user.id, {
      $pull: { wishlist: req.params.listingId }
    });
    res.json({ message: 'Removed from wishlist.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
