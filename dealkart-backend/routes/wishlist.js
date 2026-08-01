// ===========================================
// Wishlist & saved-search alert routes
// ===========================================
const express = require('express');
const db = require('../db/db').adapter;
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function attachImages(listing) {
  const images = db.prepare('SELECT url FROM listing_images WHERE listing_id = ? ORDER BY position ASC').all(listing.id);
  return { ...listing, acceptOffers: !!listing.accept_offers, images: images.map(i => i.url), img: images[0] ? images[0].url : null };
}

// ===========================================
// GET /api/wishlist - current user's saved items
// ===========================================
router.get('/', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT l.* FROM wishlist w
    JOIN listings l ON l.id = w.listing_id
    WHERE w.user_id = ?
    ORDER BY w.created_at DESC
  `).all(req.user.id);
  res.json({ listings: rows.map(attachImages) });
});

// ===========================================
// POST /api/wishlist/:listingId - add to wishlist
// ===========================================
router.post('/:listingId', requireAuth, (req, res) => {
  const listing = db.prepare('SELECT id FROM listings WHERE id = ?').get(req.params.listingId);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });

  try {
    db.prepare('INSERT INTO wishlist (user_id, listing_id) VALUES (?, ?)').run(req.user.id, listing.id);
  } catch (e) {
    // already exists (UNIQUE constraint) - treat as success
  }
  res.json({ message: 'Added to wishlist.' });
});

// ===========================================
// DELETE /api/wishlist/:listingId - remove from wishlist
// ===========================================
router.delete('/:listingId', requireAuth, (req, res) => {
  db.prepare('DELETE FROM wishlist WHERE user_id = ? AND listing_id = ?').run(req.user.id, req.params.listingId);
  res.json({ message: 'Removed from wishlist.' });
});

// ===========================================
// GET /api/wishlist/alerts/all - saved keyword alerts
// ===========================================
router.get('/alerts/all', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM alerts WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json({ alerts: rows });
});

// ===========================================
// POST /api/wishlist/alerts - create keyword alert
// body: { keyword }
// ===========================================
router.post('/alerts', requireAuth, (req, res) => {
  const { keyword } = req.body;
  if (!keyword || !keyword.trim()) return res.status(400).json({ error: 'keyword is required.' });

  const result = db.prepare('INSERT INTO alerts (user_id, keyword) VALUES (?, ?)').run(req.user.id, keyword.trim());
  res.status(201).json({ alert: { id: result.lastInsertRowid, keyword: keyword.trim() } });
});

// ===========================================
// DELETE /api/wishlist/alerts/:id
// ===========================================
router.delete('/alerts/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM alerts WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ message: 'Alert removed.' });
});

module.exports = router;
