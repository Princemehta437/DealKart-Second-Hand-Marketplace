// ===========================================
// Dispute resolution routes
// ===========================================
const express = require('express');
const db = require('../db/db').adapter;
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// ===========================================
// POST /api/disputes - file a dispute
// body: { transactionId, reason, description, requestedResolution }
// ===========================================
router.post('/', requireAuth, (req, res) => {
  const { transactionId, reason, description, requestedResolution } = req.body;
  if (!transactionId || !reason) return res.status(400).json({ error: 'transactionId and reason are required.' });

  const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId);
  if (!tx) return res.status(404).json({ error: 'Transaction not found.' });
  if (tx.buyer_id !== req.user.id && tx.seller_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized for this transaction.' });
  }

  const result = db.prepare(`
    INSERT INTO disputes (transaction_id, filed_by, reason, description, requested_resolution)
    VALUES (?, ?, ?, ?, ?)
  `).run(transactionId, req.user.id, reason, description || null, requestedResolution || null);

  db.prepare("UPDATE transactions SET status = 'disputed', updated_at = datetime('now') WHERE id = ?").run(transactionId);

  res.status(201).json({ dispute: { id: result.lastInsertRowid, status: 'open' } });
});

// ===========================================
// GET /api/disputes/mine - disputes involving current user
// ===========================================
router.get('/mine', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT d.*, t.amount, t.listing_id, l.title as listing_title
    FROM disputes d
    JOIN transactions t ON t.id = d.transaction_id
    JOIN listings l ON l.id = t.listing_id
    WHERE t.buyer_id = ? OR t.seller_id = ?
    ORDER BY d.created_at DESC
  `).all(req.user.id, req.user.id);
  res.json({ disputes: rows });
});

// ===========================================
// ADMIN: GET /api/disputes - all open disputes (for moderation)
// In production, protect this with an admin-only role check.
// ===========================================
router.get('/', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT d.*, t.amount, t.buyer_id, t.seller_id, l.title as listing_title
    FROM disputes d
    JOIN transactions t ON t.id = d.transaction_id
    JOIN listings l ON l.id = t.listing_id
    ORDER BY d.created_at DESC
  `).all();
  res.json({ disputes: rows });
});

// ===========================================
// ADMIN: PUT /api/disputes/:id/resolve
// body: { resolution: 'full_refund' | 'partial_refund' | 'release_to_seller', amount?, notes? }
// ===========================================
router.put('/:id/resolve', requireAuth, (req, res) => {
  const dispute = db.prepare('SELECT * FROM disputes WHERE id = ?').get(req.params.id);
  if (!dispute) return res.status(404).json({ error: 'Dispute not found.' });

  const { resolution, notes } = req.body;
  if (!resolution) return res.status(400).json({ error: 'resolution is required.' });

  let newTxStatus = 'completed';
  if (resolution === 'full_refund' || resolution === 'partial_refund') newTxStatus = 'refunded';

  db.prepare("UPDATE transactions SET status = ?, updated_at = datetime('now') WHERE id = ?")
    .run(newTxStatus, dispute.transaction_id);

  db.prepare("UPDATE disputes SET status = 'resolved', resolution = ?, resolved_at = datetime('now') WHERE id = ?")
    .run(`${resolution}${notes ? ': ' + notes : ''}`, dispute.id);

  // NOTE: In production with real Stripe Connect, a refund would be issued here via:
  //   await stripe.refunds.create({ payment_intent: tx.stripe_payment_intent_id, amount: ... })
  console.log(`[Dispute] #${dispute.id} resolved: ${resolution}`);

  res.json({ message: 'Dispute resolved.', status: newTxStatus });
});

module.exports = router;
