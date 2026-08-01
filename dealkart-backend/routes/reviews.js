// ===========================================
// Reviews & ratings routes
// ===========================================
const express = require('express');
const db = require('../db/db').adapter;
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// ===========================================
// POST /api/reviews - leave a review after a completed transaction
// body: { transactionId, rating (1-5), comment }
// ===========================================
router.post('/', requireAuth, (req, res) => {
  const { transactionId, rating, comment } = req.body;
  if (!transactionId || !rating) return res.status(400).json({ error: 'transactionId and rating are required.' });
  if (rating < 1 || rating > 5) return res.status(400).json({ error: 'rating must be between 1 and 5.' });

  const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId);
  if (!tx) return res.status(404).json({ error: 'Transaction not found.' });
  if (tx.status !== 'completed') return res.status(400).json({ error: 'You can only review completed transactions.' });

  let revieweeId;
  if (tx.buyer_id === req.user.id) revieweeId = tx.seller_id;
  else if (tx.seller_id === req.user.id) revieweeId = tx.buyer_id;
  else return res.status(403).json({ error: 'Not authorized for this transaction.' });

  const result = db.prepare(`
    INSERT INTO reviews (transaction_id, reviewer_id, reviewee_id, rating, comment)
    VALUES (?, ?, ?, ?, ?)
  `).run(transactionId, req.user.id, revieweeId, Number(rating), comment || null);

  res.status(201).json({ review: { id: result.lastInsertRowid } });
});

// ===========================================
// GET /api/reviews/user/:userId - all reviews received by a user
// ===========================================
router.get('/user/:userId', (req, res) => {
  const rows = db.prepare(`
    SELECT r.*, u.name as reviewer_name, u.avatar_color as reviewer_avatar_color
    FROM reviews r
    JOIN users u ON u.id = r.reviewer_id
    WHERE r.reviewee_id = ?
    ORDER BY r.created_at DESC
  `).all(req.params.userId);

  const avg = db.prepare('SELECT AVG(rating) as avg, COUNT(*) as count FROM reviews WHERE reviewee_id = ?').get(req.params.userId);

  res.json({
    reviews: rows,
    averageRating: avg.avg ? Math.round(avg.avg * 10) / 10 : null,
    totalReviews: avg.count
  });
});

module.exports = router;
