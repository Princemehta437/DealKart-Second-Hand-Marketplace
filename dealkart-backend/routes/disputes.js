// ===========================================
// Disputes — MongoDB Edition
// ===========================================
const express     = require('express');
const Dispute     = require('../models/Dispute');
const Transaction = require('../models/Transaction');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// ── POST /api/disputes ─────────────────────
router.post('/', requireAuth, async (req, res) => {
  try {
    const { transactionId, reason, description, requestedResolution } = req.body;
    if (!transactionId || !reason) {
      return res.status(400).json({ error: 'transactionId and reason are required.' });
    }

    const tx = await Transaction.findById(transactionId);
    if (!tx) return res.status(404).json({ error: 'Transaction not found.' });

    const isBuyer  = tx.buyer.toString()  === req.user.id;
    const isSeller = tx.seller.toString() === req.user.id;
    if (!isBuyer && !isSeller) return res.status(403).json({ error: 'Not authorized for this transaction.' });

    const dispute = await Dispute.create({
      transaction:         transactionId,
      filedBy:             req.user.id,
      reason,
      description:         description || undefined,
      requestedResolution: requestedResolution || undefined
    });

    // Update transaction status
    await Transaction.findByIdAndUpdate(transactionId, { status: 'disputed' });

    res.status(201).json({ dispute: { id: dispute._id, status: dispute.status } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/disputes/mine ─────────────────
router.get('/mine', requireAuth, async (req, res) => {
  try {
    const disputes = await Dispute.find({ filedBy: req.user.id })
      .populate({ path: 'transaction', populate: { path: 'listing', select: 'title' } })
      .sort({ createdAt: -1 })
      .lean();

    res.json({ disputes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
