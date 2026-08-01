// ===========================================
// Payments & Transactions — MongoDB Edition
// Stripe Checkout + escrow flow
// ===========================================
const express     = require('express');
const Stripe      = require('stripe');
const Listing     = require('../models/Listing');
const Transaction = require('../models/Transaction');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const PLATFORM_FEE_PERCENT        = Number(process.env.PLATFORM_FEE_PERCENT        || 5);
const PAYMENT_PROCESSING_PERCENT  = Number(process.env.PAYMENT_PROCESSING_PERCENT  || 2);
const SHIPPING_FEE = 150;

function calcFees(amount) {
  const platformFee    = Math.round(amount * (PLATFORM_FEE_PERCENT / 100));
  const processingFee  = Math.round(amount * (PAYMENT_PROCESSING_PERCENT / 100));
  const sellerPayout   = amount - platformFee - processingFee;
  return { platformFee, processingFee, sellerPayout };
}

// ── POST /api/payments/checkout ───────────
router.post('/checkout', requireAuth, async (req, res) => {
  if (!stripe) {
    return res.status(500).json({ error: 'Stripe is not configured. Add STRIPE_SECRET_KEY to .env.' });
  }

  try {
    const { listingId } = req.body;
    const listing = await Listing.findById(listingId);
    if (!listing)                  return res.status(404).json({ error: 'Listing not found.' });
    if (listing.status !== 'active') return res.status(400).json({ error: 'This item is no longer available.' });
    if (listing.seller.toString() === req.user.id) return res.status(400).json({ error: 'You cannot buy your own listing.' });

    const { platformFee, processingFee, sellerPayout } = calcFees(listing.price);

    const tx = await Transaction.create({
      listing:              listing._id,
      buyer:                req.user.id,
      seller:               listing.seller,
      amount:               listing.price,
      shippingFee:          SHIPPING_FEE,
      platformFee,
      paymentProcessingFee: processingFee,
      sellerPayout,
      status:               'pending'
    });

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:4000';

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency:     'inr',
            product_data: { name: listing.title, description: `Condition: ${listing.condition}` },
            unit_amount:  Math.round(listing.price * 100)
          },
          quantity: 1
        },
        {
          price_data: {
            currency:     'inr',
            product_data: { name: 'Shipping & Handling' },
            unit_amount:  SHIPPING_FEE * 100
          },
          quantity: 1
        }
      ],
      metadata: { transactionId: tx._id.toString(), listingId: listing._id.toString() },
      success_url: `${clientUrl}/?payment=success&tx=${tx._id}`,
      cancel_url:  `${clientUrl}/?payment=cancelled&tx=${tx._id}`
    });

    await Transaction.findByIdAndUpdate(tx._id, { stripeSessionId: session.id });

    res.json({ checkoutUrl: session.url, transactionId: tx._id });
  } catch (err) {
    console.error('Stripe checkout error:', err.message);
    res.status(500).json({ error: 'Could not create checkout session: ' + err.message });
  }
});

// ── POST /api/payments/demo-checkout ────────
// Instant Escrow Purchase for Teacher Demo (No Stripe key required)
router.post('/demo-checkout', requireAuth, async (req, res) => {
  try {
    const { listingId } = req.body;
    const listing = await Listing.findById(listingId);
    if (!listing) return res.status(404).json({ error: 'Listing not found.' });
    if (listing.status !== 'active') return res.status(400).json({ error: 'This item is no longer active or is already sold.' });
    if (listing.seller.toString() === req.user.id) return res.status(400).json({ error: 'You cannot buy your own listing.' });

    const { platformFee, processingFee, sellerPayout } = calcFees(listing.price);

    const tx = await Transaction.create({
      listing:              listing._id,
      buyer:                req.user.id,
      seller:               listing.seller,
      amount:               listing.price,
      shippingFee:          SHIPPING_FEE,
      platformFee,
      paymentProcessingFee: processingFee,
      sellerPayout,
      status:               'escrow'
    });

    // Mark listing as sold
    await Listing.findByIdAndUpdate(listing._id, { status: 'sold' });

    res.json({ message: 'Purchase successful! Payment held in escrow.', transactionId: tx._id, status: 'escrow' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/payments/webhook ─────────────
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe) return res.status(500).send('Stripe not configured');

  const sig = req.headers['stripe-signature'];
  let event;

  try {
    if (process.env.STRIPE_WEBHOOK_SECRET) {
      event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
    } else {
      event = JSON.parse(req.body.toString());
    }
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === 'checkout.session.completed') {
    const session      = event.data.object;
    const transactionId = session.metadata && session.metadata.transactionId;
    if (transactionId) {
      const tx = await Transaction.findByIdAndUpdate(transactionId, {
        status:                'escrow',
        stripePaymentIntentId: session.payment_intent
      }, { new: true });

      if (tx) {
        await Listing.findByIdAndUpdate(tx.listing, { status: 'sold' });
        console.log(`[Stripe] Transaction ${transactionId} → escrow.`);
      }
    }
  }

  res.json({ received: true });
});

// ── GET /api/payments/transactions ─────────
router.get('/transactions', requireAuth, async (req, res) => {
  try {
    const txs = await Transaction.find({
      $or: [{ buyer: req.user.id }, { seller: req.user.id }]
    })
      .populate('listing', 'title')
      .populate('buyer',   'name')
      .populate('seller',  'name')
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      transactions: txs.map(t => ({
        id:                   t._id,
        listingId:            t.listing?._id,
        listingTitle:         t.listing?.title,
        amount:               t.amount,
        shippingFee:          t.shippingFee,
        platformFee:          t.platformFee,
        paymentProcessingFee: t.paymentProcessingFee,
        sellerPayout:         t.sellerPayout,
        status:               t.status,
        role:                 t.buyer?._id.toString() === req.user.id ? 'buyer' : 'seller',
        buyerName:            t.buyer?.name,
        sellerName:           t.seller?.name,
        createdAt:            t.createdAt
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/payments/transactions/:id/confirm-receipt ──
router.post('/transactions/:id/confirm-receipt', requireAuth, async (req, res) => {
  try {
    const tx = await Transaction.findById(req.params.id);
    if (!tx) return res.status(404).json({ error: 'Transaction not found.' });
    if (tx.buyer.toString() !== req.user.id) return res.status(403).json({ error: 'Only the buyer can confirm receipt.' });
    if (tx.status !== 'escrow') return res.status(400).json({ error: `Cannot confirm receipt for status "${tx.status}".` });

    await Transaction.findByIdAndUpdate(tx._id, { status: 'completed' });
    console.log(`[Payout] Transaction ${tx._id}: seller payout ₹${tx.sellerPayout} released.`);
    res.json({ message: 'Receipt confirmed. Funds released to seller.', status: 'completed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
