// ===========================================
// Listings routes: browse, search, filter,
// create/edit/delete with image upload
// ===========================================
const express = require('express');
const db = require('../db/db').adapter;
const { requireAuth, optionalAuth } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

// CO2 savings estimate per category (kg of CO2 saved vs buying new)
const CO2_MAP = {
  Electronics: 45, Fashion: 8, 'Home & Garden': 35, Sports: 20,
  Books: 5, Music: 25, Toys: 15, Vehicles: 200
};

function attachImages(listing) {
  const images = db.prepare('SELECT url FROM listing_images WHERE listing_id = ? ORDER BY position ASC').all(listing.id);
  return {
    ...listing,
    acceptOffers: !!listing.accept_offers,
    images: images.map(i => i.url),
    image: images[0] ? images[0].url : null
  };
}

function attachSeller(listing) {
  const seller = db.prepare('SELECT id, name, city, verified, avatar_color FROM users WHERE id = ?').get(listing.seller_id);
  return { ...listing, seller };
}

// ===========================================
// GET /api/listings
// Query params: category, minPrice, maxPrice, condition (comma list),
// location, verified (1), localPickup (1), q (search), sort, page, limit
// ===========================================
router.get('/', (req, res) => {
  const {
    category, minPrice, maxPrice, condition, location,
    verified, localPickup, q, sort = 'recent', page = 1, limit = 12
  } = req.query;

  let where = ["l.status = 'active'"];
  let params = [];

  if (category) { where.push('l.category = ?'); params.push(category); }
  if (minPrice) { where.push('l.price >= ?'); params.push(Number(minPrice)); }
  if (maxPrice) { where.push('l.price <= ?'); params.push(Number(maxPrice)); }
  if (location) { where.push('l.location LIKE ?'); params.push(`%${location}%`); }
  if (verified === '1') { where.push('u.verified = 1'); }
  if (localPickup === '1') { where.push("l.pickup_method LIKE '%Local%'"); }
  if (q) { where.push('(l.title LIKE ? OR l.category LIKE ? OR l.brand LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (condition) {
    const conds = condition.split(',').map(c => c.trim()).filter(Boolean);
    if (conds.length) {
      where.push(`l.condition IN (${conds.map(() => '?').join(',')})`);
      params.push(...conds);
    }
  }

  let orderBy = 'l.created_at DESC';
  if (sort === 'price-asc') orderBy = 'l.price ASC';
  else if (sort === 'price-desc') orderBy = 'l.price DESC';
  else if (sort === 'popular') orderBy = 'l.views DESC';

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limitNum = Math.min(Number(limit) || 12, 50);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * limitNum;

  const countRow = db.prepare(`
    SELECT COUNT(*) as count FROM listings l
    JOIN users u ON u.id = l.seller_id
    ${whereClause}
  `).get(...params);

  const rows = db.prepare(`
    SELECT l.*, u.name as seller_name, u.verified as seller_verified, u.avatar_color as seller_avatar_color
    FROM listings l
    JOIN users u ON u.id = l.seller_id
    ${whereClause}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `).all(...params, limitNum, offset);

  const listings = rows.map(row => {
    const images = db.prepare('SELECT url FROM listing_images WHERE listing_id = ? ORDER BY position ASC').all(row.id);
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      condition: row.condition,
      price: row.price,
      original: row.original_price,
      location: row.location,
      pickup: row.pickup_method,
      co2: row.co2_estimate,
      views: row.views,
      acceptOffers: !!row.accept_offers,
      createdAt: row.created_at,
      seller: { name: row.seller_name, verified: !!row.seller_verified, avatarColor: row.seller_avatar_color },
      images: images.map(i => i.url),
      img: images[0] ? images[0].url : null
    };
  });

  res.json({
    listings,
    total: countRow.count,
    page: Number(page) || 1,
    totalPages: Math.ceil(countRow.count / limitNum)
  });
});

// ===========================================
// GET /api/listings/:id
// ===========================================
router.get('/:id', optionalAuth, (req, res) => {
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });

  // increment view count (only if not the owner)
  if (!req.user || req.user.id !== listing.seller_id) {
    db.prepare('UPDATE listings SET views = views + 1 WHERE id = ?').run(listing.id);
    listing.views += 1;
  }

  const full = attachSeller(attachImages(listing));
  res.json({ listing: full });
});

// ===========================================
// POST /api/listings - create a new listing
// multipart/form-data with up to 10 "images" files + JSON fields
// ===========================================
router.post('/', requireAuth, upload.array('images', 10), (req, res) => {
  const {
    title, description, category, condition, brand, model,
    price, originalPrice, minPrice, acceptOffers, location, pickupMethod
  } = req.body;

  if (!title || !category || !condition || !price || !location) {
    return res.status(400).json({ error: 'title, category, condition, price, and location are required.' });
  }

  const co2 = CO2_MAP[category] || 20;

  const result = db.prepare(`
    INSERT INTO listings
      (seller_id, title, description, category, condition, brand, model, price, original_price, min_price, accept_offers, location, pickup_method, co2_estimate)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id, title, description || null, category, condition, brand || null, model || null,
    Number(price), originalPrice ? Number(originalPrice) : null, minPrice ? Number(minPrice) : null,
    acceptOffers === 'false' ? 0 : 1, location, pickupMethod || 'Delivery + Local Pickup', co2
  );

  const listingId = result.lastInsertRowid;

  const files = req.files || [];
  files.forEach((file, idx) => {
    db.prepare('INSERT INTO listing_images (listing_id, url, position) VALUES (?, ?, ?)')
      .run(listingId, `/uploads/${file.filename}`, idx);
  });

  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId);
  res.status(201).json({ listing: attachImages(listing) });
});

// ===========================================
// PUT /api/listings/:id - update a listing (owner only)
// ===========================================
router.put('/:id', requireAuth, (req, res) => {
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.seller_id !== req.user.id) return res.status(403).json({ error: 'You can only edit your own listings.' });

  const fields = ['title', 'description', 'category', 'condition', 'brand', 'model', 'price', 'min_price', 'accept_offers', 'location', 'pickup_method', 'status'];
  const updates = [];
  const values = [];
  for (const f of fields) {
    const bodyKey = f.replace(/_([a-z])/g, (_, c) => c.toUpperCase()); // snake->camel
    if (req.body[bodyKey] !== undefined) {
      updates.push(`${f} = ?`);
      values.push(req.body[bodyKey]);
    }
  }
  if (updates.length) {
    updates.push("updated_at = datetime('now')");
    db.prepare(`UPDATE listings SET ${updates.join(', ')} WHERE id = ?`).run(...values, listing.id);
  }

  const updated = db.prepare('SELECT * FROM listings WHERE id = ?').get(listing.id);
  res.json({ listing: attachImages(updated) });
});

// ===========================================
// DELETE /api/listings/:id (owner only)
// ===========================================
router.delete('/:id', requireAuth, (req, res) => {
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.seller_id !== req.user.id) return res.status(403).json({ error: 'You can only delete your own listings.' });

  db.prepare('DELETE FROM listings WHERE id = ?').run(listing.id);
  res.json({ message: 'Listing deleted.' });
});

// ===========================================
// GET /api/listings/mine/all - current user's listings
// ===========================================
router.get('/mine/all', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM listings WHERE seller_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json({ listings: rows.map(attachImages) });
});

module.exports = router;
