// ===========================================
// Conversations & Messages (with price negotiation/offers)
// ===========================================
const express = require('express');
const db = require('../db/db').adapter;
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function otherParty(conv, userId) {
  return conv.buyer_id === userId
    ? db.prepare('SELECT id, name, avatar_color FROM users WHERE id = ?').get(conv.seller_id)
    : db.prepare('SELECT id, name, avatar_color FROM users WHERE id = ?').get(conv.buyer_id);
}

// ===========================================
// GET /api/conversations - list current user's conversations
// ===========================================
router.get('/', requireAuth, (req, res) => {
  const convs = db.prepare(`
    SELECT c.*, l.title as listing_title, l.price as listing_price
    FROM conversations c
    JOIN listings l ON l.id = c.listing_id
    WHERE c.buyer_id = ? OR c.seller_id = ?
    ORDER BY c.id DESC
  `).all(req.user.id, req.user.id);

  const result = convs.map(c => {
    const last = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1').get(c.id);
    const unread = db.prepare('SELECT COUNT(*) as n FROM messages WHERE conversation_id = ? AND sender_id != ? AND read = 0').get(c.id, req.user.id).n;
    return {
      id: c.id,
      listingId: c.listing_id,
      listingTitle: c.listing_title,
      listingPrice: c.listing_price,
      withUser: otherParty(c, req.user.id),
      lastMessage: last ? (last.type === 'offer' ? `Offer: ₹${last.offer_amount}` : last.body) : null,
      lastMessageTime: last ? last.created_at : c.created_at,
      unread
    };
  });

  res.json({ conversations: result });
});

// ===========================================
// POST /api/conversations - start (or get existing) conversation for a listing
// body: { listingId, message? }
// ===========================================
router.post('/', requireAuth, (req, res) => {
  const { listingId, message } = req.body;
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.seller_id === req.user.id) return res.status(400).json({ error: 'You cannot message yourself about your own listing.' });

  let conv = db.prepare('SELECT * FROM conversations WHERE listing_id = ? AND buyer_id = ?').get(listingId, req.user.id);
  if (!conv) {
    const result = db.prepare('INSERT INTO conversations (listing_id, buyer_id, seller_id) VALUES (?, ?, ?)')
      .run(listingId, req.user.id, listing.seller_id);
    conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(result.lastInsertRowid);
  }

  if (message && message.trim()) {
    db.prepare('INSERT INTO messages (conversation_id, sender_id, type, body) VALUES (?, ?, ?, ?)')
      .run(conv.id, req.user.id, 'text', message.trim());
  }

  res.status(201).json({ conversation: { id: conv.id, listingId: conv.listing_id } });
});

// ===========================================
// GET /api/conversations/:id/messages
// ===========================================
router.get('/:id/messages', requireAuth, (req, res) => {
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (conv.buyer_id !== req.user.id && conv.seller_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized to view this conversation.' });
  }

  // mark messages from the other party as read
  db.prepare('UPDATE messages SET read = 1 WHERE conversation_id = ? AND sender_id != ?').run(conv.id, req.user.id);

  const messages = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC').all(conv.id);
  res.json({
    conversation: {
      id: conv.id,
      listingId: conv.listing_id,
      buyerId: conv.buyer_id,
      sellerId: conv.seller_id,
      withUser: otherParty(conv, req.user.id)
    },
    messages: messages.map(m => ({
      id: m.id,
      senderId: m.sender_id,
      isMe: m.sender_id === req.user.id,
      type: m.type,
      body: m.body,
      offerAmount: m.offer_amount,
      offerStatus: m.offer_status,
      createdAt: m.created_at
    }))
  });
});

// ===========================================
// POST /api/conversations/:id/messages - send a text message
// body: { body }
// ===========================================
router.post('/:id/messages', requireAuth, (req, res) => {
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (conv.buyer_id !== req.user.id && conv.seller_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized.' });
  }
  const { body } = req.body;
  if (!body || !body.trim()) return res.status(400).json({ error: 'Message body is required.' });

  const result = db.prepare('INSERT INTO messages (conversation_id, sender_id, type, body) VALUES (?, ?, ?, ?)')
    .run(conv.id, req.user.id, 'text', body.trim());

  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ message: msg });
});

// ===========================================
// POST /api/conversations/:id/offers - make a price offer
// body: { amount }
// ===========================================
router.post('/:id/offers', requireAuth, (req, res) => {
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (conv.buyer_id !== req.user.id && conv.seller_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized.' });
  }
  const { amount } = req.body;
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'A valid offer amount is required.' });

  const result = db.prepare(`
    INSERT INTO messages (conversation_id, sender_id, type, offer_amount, offer_status)
    VALUES (?, ?, 'offer', ?, 'pending')
  `).run(conv.id, req.user.id, Number(amount));

  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ message: msg });
});

// ===========================================
// PUT /api/conversations/messages/:messageId/offer - accept/decline/counter
// body: { action: 'accept' | 'decline' | 'counter', counterAmount? }
// ===========================================
router.put('/messages/:messageId/offer', requireAuth, (req, res) => {
  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.messageId);
  if (!msg || msg.type !== 'offer') return res.status(404).json({ error: 'Offer not found.' });

  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(msg.conversation_id);
  if (conv.buyer_id !== req.user.id && conv.seller_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized.' });
  }
  if (msg.sender_id === req.user.id) {
    return res.status(400).json({ error: 'You cannot respond to your own offer.' });
  }

  const { action, counterAmount } = req.body;

  if (action === 'accept') {
    db.prepare("UPDATE messages SET offer_status = 'accepted' WHERE id = ?").run(msg.id);
    db.prepare('INSERT INTO messages (conversation_id, sender_id, type, body) VALUES (?, ?, ?, ?)')
      .run(conv.id, req.user.id, 'text', `✅ Offer of ₹${msg.offer_amount} accepted! Proceed to checkout.`);
  } else if (action === 'decline') {
    db.prepare("UPDATE messages SET offer_status = 'declined' WHERE id = ?").run(msg.id);
    db.prepare('INSERT INTO messages (conversation_id, sender_id, type, body) VALUES (?, ?, ?, ?)')
      .run(conv.id, req.user.id, 'text', `Offer of ₹${msg.offer_amount} declined.`);
  } else if (action === 'counter') {
    if (!counterAmount || Number(counterAmount) <= 0) return res.status(400).json({ error: 'counterAmount is required.' });
    db.prepare("UPDATE messages SET offer_status = 'countered' WHERE id = ?").run(msg.id);
    db.prepare(`
      INSERT INTO messages (conversation_id, sender_id, type, offer_amount, offer_status)
      VALUES (?, ?, 'offer', ?, 'pending')
    `).run(conv.id, req.user.id, Number(counterAmount));
  } else {
    return res.status(400).json({ error: "action must be 'accept', 'decline', or 'counter'." });
  }

  const messages = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC').all(conv.id);
  res.json({ messages });
});

module.exports = router;
