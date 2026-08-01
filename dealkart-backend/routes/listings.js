// ===========================================
// Listings Routes — MongoDB / Mongoose Edition
// GET /, GET /:id, POST /, PUT /:id,
// DELETE /:id, GET /mine/all, GET /search
// ===========================================
const express = require('express');
const Listing = require('../models/Listing');
const User    = require('../models/User');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const upload  = require('../middleware/upload');

const router = express.Router();

// CO2 savings per category (kg)
const CO2_MAP = {
  Electronics: 45, Fashion: 8, 'Home & Garden': 35, Sports: 20,
  Books: 5, Music: 25, Toys: 15, Vehicles: 200
};

// Helper: shape a listing doc into the API response format
function formatListing(listing) {
  const s = listing.seller;
  return {
    id:           listing._id,
    title:        listing.title,
    description:  listing.description,
    category:     listing.category,
    condition:    listing.condition,
    brand:        listing.brand,
    model:        listing.model,
    price:        listing.price,
    original:     listing.originalPrice,
    original_price: listing.originalPrice,
    minPrice:     listing.minPrice,
    acceptOffers: listing.acceptOffers,
    location:     listing.location,
    pickup:       listing.pickupMethod,
    pickup_method: listing.pickupMethod,
    co2:          listing.co2Estimate,
    co2_estimate: listing.co2Estimate,
    images:       listing.images || [],
    img:          (listing.images && listing.images[0]) || null,
    status:       listing.status,
    views:        listing.views,
    createdAt:    listing.createdAt,
    created_at:   listing.createdAt,
    seller: s ? {
      id:          s._id,
      name:        s.name,
      city:        s.city,
      verified:    s.verified,
      avatar_color: s.avatarColor,
      avatarColor:  s.avatarColor
    } : null
  };
}

// ===========================================
// GET /api/listings/search?q=... (live suggestions)
// Returns up to 8 quick results for autocomplete
// ===========================================
router.get('/search', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json({ suggestions: [] });

    const listings = await Listing.find({
      status: 'active',
      $or: [
        { title:    { $regex: q, $options: 'i' } },
        { brand:    { $regex: q, $options: 'i' } },
        { category: { $regex: q, $options: 'i' } }
      ]
    })
      .select('title category price images')
      .limit(8)
      .lean();

    res.json({
      suggestions: listings.map(l => ({
        id:       l._id,
        title:    l.title,
        category: l.category,
        price:    l.price,
        img:      (l.images && l.images[0]) || null
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===========================================
// GET /api/listings/mine/all — current user's listings
// MUST be before /:id to avoid "mine" being treated as an ID
// ===========================================
router.get('/mine/all', requireAuth, async (req, res) => {
  try {
    const listings = await Listing.find({ seller: req.user.id })
      .populate('seller', 'name city verified avatarColor')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ listings: listings.map(formatListing) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===========================================
// GET /api/listings
// Query: category, minPrice, maxPrice, condition (comma list),
//        location, verified, localPickup, q, sort, page, limit
// ===========================================
router.get('/', async (req, res) => {
  try {
    const {
      category, minPrice, maxPrice, condition, location,
      verified, localPickup, q,
      sort = 'recent', page = 1, limit = 12
    } = req.query;

    const filter = { status: 'active' };

    if (category)         filter.category = category;
    if (minPrice)         filter.price = { ...filter.price, $gte: Number(minPrice) };
    if (maxPrice)         filter.price = { ...filter.price, $lte: Number(maxPrice) };
    if (location)         filter.location = { $regex: location, $options: 'i' };
    if (localPickup === '1') filter.pickupMethod = { $regex: 'Local', $options: 'i' };
    if (condition) {
      const conds = condition.split(',').map(c => c.trim()).filter(Boolean);
      if (conds.length) filter.condition = { $in: conds };
    }
    if (q) {
      filter.$or = [
        { title:       { $regex: q, $options: 'i' } },
        { category:    { $regex: q, $options: 'i' } },
        { brand:       { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } }
      ];
    }

    // Sort
    let sortObj = { createdAt: -1 };
    if (sort === 'price-asc')  sortObj = { price: 1 };
    if (sort === 'price-desc') sortObj = { price: -1 };
    if (sort === 'popular')    sortObj = { views: -1 };

    const limitNum = Math.min(Number(limit) || 12, 50);
    const pageNum  = Math.max(Number(page)  || 1,  1);
    const skip     = (pageNum - 1) * limitNum;

    // If verified-only, need to filter by seller's verified field via aggregation
    if (verified === '1') {
      // Get verified seller IDs first
      const verifiedSellers = await User.find({ verified: true }).select('_id').lean();
      filter.seller = { $in: verifiedSellers.map(u => u._id) };
    }

    const [listings, total] = await Promise.all([
      Listing.find(filter)
        .populate('seller', 'name city verified avatarColor')
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Listing.countDocuments(filter)
    ]);

    res.json({
      listings:   listings.map(formatListing),
      total,
      page:       pageNum,
      totalPages: Math.ceil(total / limitNum)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===========================================
// GET /api/listings/:id — single listing
// ===========================================
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.id)
      .populate('seller', 'name city verified avatarColor')
      .lean();

    if (!listing) return res.status(404).json({ error: 'Listing not found.' });

    // Increment views (not for seller)
    const isOwner = req.user && req.user.id === listing.seller._id.toString();
    if (!isOwner) {
      await Listing.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } });
      listing.views = (listing.views || 0) + 1;
    }

    res.json({ listing: formatListing(listing) });
  } catch (err) {
    if (err.name === 'CastError') return res.status(404).json({ error: 'Listing not found.' });
    res.status(500).json({ error: err.message });
  }
});

// ===========================================
// POST /api/listings — create listing
// multipart/form-data with up to 10 "images" files
// ===========================================
router.post('/', requireAuth, upload.array('images', 10), async (req, res) => {
  try {
    const {
      title, description, category, condition, brand, model,
      price, originalPrice, minPrice, acceptOffers, location, pickupMethod
    } = req.body;

    if (!title || !category || !condition || !price || !location) {
      return res.status(400).json({ error: 'title, category, condition, price, and location are required.' });
    }

    const imageUrls = (req.files || []).map(f => `/uploads/${f.filename}`);

    const listing = await Listing.create({
      seller:        req.user.id,
      title,
      description:   description || undefined,
      category,
      condition,
      brand:         brand || undefined,
      model:         model || undefined,
      price:         Number(price),
      originalPrice: originalPrice ? Number(originalPrice) : undefined,
      minPrice:      minPrice ? Number(minPrice) : undefined,
      acceptOffers:  acceptOffers === 'false' ? false : true,
      location,
      pickupMethod:  pickupMethod || 'Delivery + Local Pickup',
      co2Estimate:   CO2_MAP[category] || 20,
      images:        imageUrls
    });

    const populated = await listing.populate('seller', 'name city verified avatarColor');
    res.status(201).json({ listing: formatListing(populated.toObject()) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===========================================
// PUT /api/listings/:id — update (owner only)
// ===========================================
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.id);
    if (!listing) return res.status(404).json({ error: 'Listing not found.' });
    if (listing.seller.toString() !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit your own listings.' });
    }

    const allowed = ['title', 'description', 'category', 'condition', 'brand', 'model',
                     'price', 'minPrice', 'acceptOffers', 'location', 'pickupMethod', 'status'];
    const updates = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    const updated = await Listing.findByIdAndUpdate(req.params.id, updates, { new: true })
      .populate('seller', 'name city verified avatarColor')
      .lean();

    res.json({ listing: formatListing(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===========================================
// DELETE /api/listings/:id (owner only)
// ===========================================
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.id);
    if (!listing) return res.status(404).json({ error: 'Listing not found.' });
    if (listing.seller.toString() !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own listings.' });
    }

    await listing.deleteOne();
    res.json({ message: 'Listing deleted.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
