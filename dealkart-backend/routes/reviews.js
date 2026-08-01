// ===========================================
// Reviews & Ratings — MongoDB Edition
// ===========================================
const express     = require('express');
const Review      = require('../models/Review');
const Transaction = require('../models/Transaction');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// ── POST /api/reviews ──────────────────────
router.post('/', requireAuth, async (req, res) => {
  try {
    const { transactionId, rating, comment } = req.body;
    if (!transactionId || !rating) return res.status(400).json({ error: 'transactionId and rating are required.' });
    if (rating < 1 || rating > 5)  return res.status(400).json({ error: 'rating must be 1-5.' });

    const tx = await Transaction.findById(transactionId);
    if (!tx) return res.status(404).json({ error: 'Transaction not found.' });
    if (tx.status !== 'completed') return res.status(400).json({ error: 'Can only review completed transactions.' });

    let revieweeId;
    if (tx.buyer.toString()  === req.user.id) revieweeId = tx.seller;
    else if (tx.seller.toString() === req.user.id) revieweeId = tx.buyer;
    else return res.status(403).json({ error: 'Not authorized for this transaction.' });

    // Prevent duplicate reviews
    const existing = await Review.findOne({ transaction: transactionId, reviewer: req.user.id });
    if (existing) return res.status(409).json({ error: 'You have already reviewed this transaction.' });

    const review = await Review.create({
      transaction: transactionId,
      reviewer:    req.user.id,
      reviewee:    revieweeId,
      rating:      Number(rating),
      comment:     comment || undefined
    });

    res.status(201).json({ review: { id: review._id } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/reviews/user/:userId ─────────
router.get('/user/:userId', async (req, res) => {
  try {
    const reviews = await Review.find({ reviewee: req.params.userId })
      .populate('reviewer', 'name avatarColor')
      .sort({ createdAt: -1 })
      .lean();

    const agg = await Review.aggregate([
      { $match: { reviewee: require('mongoose').Types.ObjectId.createFromHexString(req.params.userId) } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }
    ]);

    const avgRating  = agg[0] ? Math.round(agg[0].avg * 10) / 10 : null;
    const totalReviews = agg[0] ? agg[0].count : 0;

    res.json({
      reviews: reviews.map(r => ({
        id:              r._id,
        rating:          r.rating,
        comment:         r.comment,
        createdAt:       r.createdAt,
        reviewerName:    r.reviewer?.name,
        reviewerAvatar:  r.reviewer?.avatarColor
      })),
      averageRating: avgRating,
      totalReviews
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
