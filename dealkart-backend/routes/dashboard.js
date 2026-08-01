// ===========================================
// Analytics dashboard routes (per-seller)
// ===========================================
const express = require('express');
const db = require('../db/db').adapter;
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// ===========================================
// GET /api/dashboard/stats?period=7d|30d|90d
// ===========================================
router.get('/stats', requireAuth, (req, res) => {
  const period = req.query.period || '7d';
  const days = period === '90d' ? 90 : period === '30d' ? 30 : 7;
  const since = `-${days} days`;

  const revenueRow = db.prepare(`
    SELECT COALESCE(SUM(seller_payout), 0) as revenue, COUNT(*) as soldCount
    FROM transactions
    WHERE seller_id = ? AND status = 'completed' AND created_at >= datetime('now', ?)
  `).get(req.user.id, since);

  const viewsRow = db.prepare(`
    SELECT COALESCE(SUM(views), 0) as totalViews FROM listings WHERE seller_id = ?
  `).get(req.user.id);

  const msgsRow = db.prepare(`
    SELECT COUNT(*) as msgCount FROM messages m
    JOIN conversations c ON c.id = m.conversation_id
    WHERE c.seller_id = ? AND m.created_at >= datetime('now', ?)
  `).get(req.user.id, since);

  // Revenue grouped by day for chart
  const dailyRevenue = db.prepare(`
    SELECT date(created_at) as day, COALESCE(SUM(seller_payout), 0) as revenue
    FROM transactions
    WHERE seller_id = ? AND status = 'completed' AND created_at >= datetime('now', ?)
    GROUP BY date(created_at)
    ORDER BY day ASC
  `).all(req.user.id, since);

  // Sales by category
  const byCategory = db.prepare(`
    SELECT l.category, COUNT(*) as count
    FROM transactions t
    JOIN listings l ON l.id = t.listing_id
    WHERE t.seller_id = ? AND t.status = 'completed'
    GROUP BY l.category
  `).all(req.user.id);

  // Top listings by views
  const topListings = db.prepare(`
    SELECT id, title, views, status FROM listings
    WHERE seller_id = ?
    ORDER BY views DESC LIMIT 5
  `).all(req.user.id);

  // Recent transactions
  const recentTx = db.prepare(`
    SELECT t.id, l.title as listing_title, t.amount, t.status, b.name as buyer_name
    FROM transactions t
    JOIN listings l ON l.id = t.listing_id
    JOIN users b ON b.id = t.buyer_id
    WHERE t.seller_id = ?
    ORDER BY t.created_at DESC LIMIT 5
  `).all(req.user.id);

  res.json({
    revenue: revenueRow.revenue,
    itemsSold: revenueRow.soldCount,
    totalViews: viewsRow.totalViews,
    messages: msgsRow.msgCount,
    dailyRevenue,
    byCategory,
    topListings,
    recentTransactions: recentTx
  });
});

module.exports = router;
