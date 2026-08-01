// ===========================================
// Conversations & Messages — MongoDB Edition
// GET /, POST /, GET /:id/messages,
// POST /:id/messages, POST /:id/offers,
// PUT /messages/:messageId/offer
// ===========================================
const express      = require('express');
const Conversation = require('../models/Conversation');
const Message      = require('../models/Message');
const Listing      = require('../models/Listing');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function fmtUser(u) {
  if (!u) return null;
  return { id: u._id, name: u.name, avatar_color: u.avatarColor };
}

// ── GET /api/conversations ─────────────────
router.get('/', requireAuth, async (req, res) => {
  try {
    const convs = await Conversation.find({
      $or: [{ buyer: req.user.id }, { seller: req.user.id }]
    })
      .populate('listing', 'title price images')
      .populate('buyer',  'name avatarColor')
      .populate('seller', 'name avatarColor')
      .sort({ updatedAt: -1 })
      .lean();

    const result = await Promise.all(convs.map(async c => {
      const lastMsg = await Message.findOne({ conversation: c._id }).sort({ createdAt: -1 }).lean();
      const unread  = await Message.countDocuments({
        conversation: c._id,
        sender:       { $ne: req.user.id },
        read:         false
      });

      const withUser = c.buyer._id.toString() === req.user.id ? c.seller : c.buyer;

      return {
        id:              c._id,
        listingId:       c.listing._id,
        listingTitle:    c.listing.title,
        listingPrice:    c.listing.price,
        withUser:        fmtUser(withUser),
        lastMessage:     lastMsg ? (lastMsg.type === 'offer' ? `Offer: ₹${lastMsg.offerAmount}` : lastMsg.body) : null,
        lastMessageTime: lastMsg ? lastMsg.createdAt : c.createdAt,
        unread
      };
    }));

    res.json({ conversations: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/conversations ────────────────
// body: { listingId, message? }
router.post('/', requireAuth, async (req, res) => {
  try {
    const { listingId, message } = req.body;

    const listing = await Listing.findById(listingId);
    if (!listing) return res.status(404).json({ error: 'Listing not found.' });
    if (listing.seller.toString() === req.user.id) {
      return res.status(400).json({ error: 'You cannot message yourself about your own listing.' });
    }

    let conv = await Conversation.findOne({ listing: listingId, buyer: req.user.id });
    if (!conv) {
      conv = await Conversation.create({
        listing: listingId,
        buyer:   req.user.id,
        seller:  listing.seller
      });
    }

    if (message && message.trim()) {
      await Message.create({
        conversation: conv._id,
        sender: req.user.id,
        type: 'text',
        body: message.trim()
      });
    }

    res.status(201).json({ conversation: { id: conv._id, listingId: conv.listing } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/conversations/:id/messages ───
router.get('/:id/messages', requireAuth, async (req, res) => {
  try {
    const conv = await Conversation.findById(req.params.id)
      .populate('buyer',  'name avatarColor')
      .populate('seller', 'name avatarColor')
      .lean();
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

    const buyerId  = conv.buyer._id.toString();
    const sellerId = conv.seller._id.toString();
    if (buyerId !== req.user.id && sellerId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to view this conversation.' });
    }

    // Mark incoming messages as read
    await Message.updateMany(
      { conversation: conv._id, sender: { $ne: req.user.id }, read: false },
      { $set: { read: true } }
    );

    const messages = await Message.find({ conversation: conv._id }).sort({ createdAt: 1 }).lean();

    const withUser = buyerId === req.user.id ? conv.seller : conv.buyer;

    res.json({
      conversation: {
        id:        conv._id,
        listingId: conv.listing,
        buyerId:   buyerId,
        sellerId:  sellerId,
        withUser:  fmtUser(withUser)
      },
      messages: messages.map(m => ({
        id:          m._id,
        senderId:    m.sender,
        isMe:        m.sender.toString() === req.user.id,
        type:        m.type,
        body:        m.body,
        offerAmount: m.offerAmount,
        offerStatus: m.offerStatus,
        createdAt:   m.createdAt
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/conversations/:id/messages ──
router.post('/:id/messages', requireAuth, async (req, res) => {
  try {
    const conv = await Conversation.findById(req.params.id);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

    const buyerId  = conv.buyer.toString();
    const sellerId = conv.seller.toString();
    if (buyerId !== req.user.id && sellerId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized.' });
    }

    const { body } = req.body;
    if (!body || !body.trim()) return res.status(400).json({ error: 'Message body is required.' });

    const msg = await Message.create({
      conversation: conv._id,
      sender: req.user.id,
      type: 'text',
      body: body.trim()
    });

    res.status(201).json({
      message: {
        id:       msg._id,
        senderId: msg.sender,
        isMe:     true,
        type:     msg.type,
        body:     msg.body,
        createdAt: msg.createdAt
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/conversations/:id/offers ────
router.post('/:id/offers', requireAuth, async (req, res) => {
  try {
    const conv = await Conversation.findById(req.params.id);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

    const buyerId  = conv.buyer.toString();
    const sellerId = conv.seller.toString();
    if (buyerId !== req.user.id && sellerId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized.' });
    }

    const { amount } = req.body;
    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'A valid offer amount is required.' });
    }

    const msg = await Message.create({
      conversation: conv._id,
      sender:      req.user.id,
      type:        'offer',
      offerAmount: Number(amount),
      offerStatus: 'pending'
    });

    res.status(201).json({ message: msg });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── PUT /api/conversations/messages/:messageId/offer ──
router.put('/messages/:messageId/offer', requireAuth, async (req, res) => {
  try {
    const msg = await Message.findById(req.params.messageId);
    if (!msg || msg.type !== 'offer') return res.status(404).json({ error: 'Offer not found.' });

    const conv = await Conversation.findById(msg.conversation);
    const buyerId  = conv.buyer.toString();
    const sellerId = conv.seller.toString();

    if (buyerId !== req.user.id && sellerId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized.' });
    }
    if (msg.sender.toString() === req.user.id) {
      return res.status(400).json({ error: 'You cannot respond to your own offer.' });
    }

    const { action, counterAmount } = req.body;

    if (action === 'accept') {
      await Message.findByIdAndUpdate(msg._id, { offerStatus: 'accepted' });
      await Message.create({ conversation: conv._id, sender: req.user.id, type: 'text', body: `✅ Offer of ₹${msg.offerAmount} accepted! Proceed to checkout.` });
    } else if (action === 'decline') {
      await Message.findByIdAndUpdate(msg._id, { offerStatus: 'declined' });
      await Message.create({ conversation: conv._id, sender: req.user.id, type: 'text', body: `Offer of ₹${msg.offerAmount} declined.` });
    } else if (action === 'counter') {
      if (!counterAmount || Number(counterAmount) <= 0) return res.status(400).json({ error: 'counterAmount required.' });
      await Message.findByIdAndUpdate(msg._id, { offerStatus: 'countered' });
      await Message.create({ conversation: conv._id, sender: req.user.id, type: 'offer', offerAmount: Number(counterAmount), offerStatus: 'pending' });
    } else {
      return res.status(400).json({ error: "action must be 'accept', 'decline', or 'counter'." });
    }

    const messages = await Message.find({ conversation: conv._id }).sort({ createdAt: 1 }).lean();
    res.json({ messages });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
