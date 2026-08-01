// ===========================================
// Payments & Transactions - Stripe Checkout
// Implements an escrow-style flow:
//   1. Buyer pays -> money held by platform (Stripe) -> status "escrow"
//   2. Buyer confirms receipt -> status "completed" -> seller payout recorded
//   3. Buyer can instead file a dispute -> admin resolves refund/release
//
// NOTE: This MVP collects payment into YOUR platform Stripe account.
// Real money transfer to individual sellers' bank accounts requires
// Stripe Connect (separate onboarding per seller) - see README for the
// upgrade path. For now, "seller payout" is tracked as a ledger entry.
// ===========================================
const express = require('express');
const Stripe = require('stripe');
const db = require('../db/db').adapter;
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const PLATFORM_FEE_PERCENT = Number(process.env.PLATFORM_FEE_PERCENT || 5);
const PAYMENT_PROCESSING_PERCENT = Number(process.env.PAYMENT_PROCESSING_PERCENT || 2);
const SHIPPING_FEE = 150;

function calcFees(amount) {
  const platformFee = Math.round(amount * (PLATFORM_FEE_PERCENT / 100));
  const processingFee = Math.round(amount * (PAYMENT_PROCESSING_PERCENT / 100));
  const sellerPayout = amount - platformFee - processingFee;
  return { platformFee, processingFee, sellerPayout };
}

// ===========================================
// POST /api/payments/checkout - create a Stripe Checkout Session
// body: { listingId }
// ===========================================
router.post('/checkout', requireAuth, async (req, res) => {
  if (!stripe) {
    return res.status(500).json({ error: 'Stripe is not configured. Add STRIPE_SECRET_KEY to your .env file.' });
  }

  const { listingId } = req.body;
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.status !== 'active') return res.status(400).json({ error: 'This item is no longer available.' });
  if (listing.seller_id === req.user.id) return res.status(400).json({ error: 'You cannot buy your own listing.' });

  const { platformFee, processingFee, sellerPayout } = calcFees(listing.price);

  // Create a pending transaction row first
  const txResult = db.prepare(`
    INSERT INTO transactions (listing_id, buyer_id, seller_id, amount, shipping_fee, platform_fee, payment_processing_fee, seller_payout, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(listing.id, req.user.id, listing.seller_id, listing.price, SHIPPING_FEE, platformFee, processingFee, sellerPayout);

  const transactionId = txResult.lastInsertRowid;
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:4000';

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'inr',
            product_data: { name: listing.title, description: `Condition: ${listing.condition}` },
            unit_amount: Math.round(listing.price * 100) // paise
          },
          quantity: 1
        },
        {
          price_data: {
            currency: 'inr',
            product_data: { name: 'Shipping & Handling' },
            unit_amount: SHIPPING_FEE * 100
          },
          quantity: 1
        }
      ],
      metadata: { transactionId: String(transactionId), listingId: String(listing.id) },
      success_url: `${clientUrl}/?payment=success&tx=${transactionId}`,
      cancel_url: `${clientUrl}/?payment=cancelled&tx=${transactionId}`
    });

    db.prepare('UPDATE transactions SET stripe_session_id = ? WHERE id = ?').run(session.id, transactionId);

    res.json({ checkoutUrl: session.url, transactionId });
  } catch (err) {
    console.error('Stripe checkout error:', err.message);
    res.status(500).json({ error: 'Could not create checkout session: ' + err.message });
  }
});

// ===========================================
// POST /api/payments/webhook - Stripe webhook
// Listens for checkout.session.completed -> moves transaction to "escrow"
//
// To test locally with Stripe CLI:
//   stripe listen --forward-to localhost:4000/api/payments/webhook
// ===========================================
router.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!stripe) return res.status(500).send('Stripe not configured');

  const sig = req.headers['stripe-signature'];
  let event;

  try {
    if (process.env.STRIPE_WEBHOOK_SECRET) {
      event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
    } else {
      // Dev fallback: no signature verification (NOT for production)
      event = JSON.parse(req.body.toString());
    }
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const transactionId = session.metadata && session.metadata.transactionId;
    if (transactionId) {
      db.prepare(`
        UPDATE transactions
        SET status = 'escrow', stripe_payment_intent_id = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(session.payment_intent, transactionId);

      // Mark listing as sold
      const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId);
      if (tx) db.prepare("UPDATE listings SET status = 'sold' WHERE id = ?").run(tx.listing_id);

      console.log(`[Stripe] Transaction #${transactionId} payment captured -> held in escrow.`);
    }
  }

  res.json({ received: true });
});

// ===========================================
// GET /api/payments/transactions - current user's transactions (buyer or seller)
// ===========================================
router.get('/transactions', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT t.*, l.title as listing_title,
      b.name as buyer_name, s.name as seller_name
    FROM transactions t
    JOIN listings l ON l.id = t.listing_id
    JOIN users b ON b.id = t.buyer_id
    JOIN users s ON s.id = t.seller_id
    WHERE t.buyer_id = ? OR t.seller_id = ?
    ORDER BY t.created_at DESC
  `).all(req.user.id, req.user.id);

  res.json({
    transactions: rows.map(t => ({
      id: t.id,
      listingId: t.listing_id,
      listingTitle: t.listing_title,
      amount: t.amount,
      shippingFee: t.shipping_fee,
      platformFee: t.platform_fee,
      paymentProcessingFee: t.payment_processing_fee,
      sellerPayout: t.seller_payout,
      status: t.status,
      role: t.buyer_id === req.user.id ? 'buyer' : 'seller',
      buyerName: t.buyer_name,
      sellerName: t.seller_name,
      createdAt: t.created_at,
      updatedAt: t.updated_at
    }))
  });
});

// ===========================================
// POST /api/payments/transactions/:id/confirm-receipt
// Buyer confirms they received the item -> escrow released -> seller paid
// ===========================================
router.post('/transactions/:id/confirm-receipt', requireAuth, (req, res) => {
  const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params.id);
  if (!tx) return res.status(404).json({ error: 'Transaction not found.' });
  if (tx.buyer_id !== req.user.id) return res.status(403).json({ error: 'Only the buyer can confirm receipt.' });
  if (tx.status !== 'escrow') return res.status(400).json({ error: `Cannot confirm receipt for a transaction with status "${tx.status}".` });

  db.prepare("UPDATE transactions SET status = 'completed', updated_at = datetime('now') WHERE id = ?").run(tx.id);

  // In production with Stripe Connect, trigger an actual transfer here:
  //   await stripe.transfers.create({ amount: tx.seller_payout*100, currency:'inr', destination: sellerStripeAccountId })
  console.log(`[Payout] Transaction #${tx.id}: seller payout of ₹${tx.seller_payout} released (instant payout).`);

  res.json({ message: 'Receipt confirmed. Funds released to seller.', status: 'completed' });
});

module.exports = router;
