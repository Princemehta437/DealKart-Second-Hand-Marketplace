const express     = require('express');
const Listing     = require('../models/Listing');
const Transaction = require('../models/Transaction');
const Message     = require('../models/Message');
const Conversation = require('../models/Conversation');
const { requireAuth } = require('../middleware/auth');
const mongoose = require('mongoose');

const router = express.Router();

router.get('/stats', requireAuth, async (req, res) => {
  try {
    const period = req.query.period || '7d';
    const days   = period === '90d' ? 90 : period === '30d' ? 30 : 7;
    const since  = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const sellerId = new mongoose.Types.ObjectId(req.user.id);

    const revenueAgg = await Transaction.aggregate([
      { $match: { seller: sellerId, status: 'completed', createdAt: { $gte: since } } },
      { $group: { _id: null, revenue: { $sum: '$sellerPayout' }, soldCount: { $sum: 1 } } }
    ]);
    const revenue  = revenueAgg[0]?.revenue   || 0;
    const soldCount = revenueAgg[0]?.soldCount || 0;

    const viewsAgg = await Listing.aggregate([
      { $match: { seller: sellerId } },
      { $group: { _id: null, totalViews: { $sum: '$views' } } }
    ]);
    const totalViews = viewsAgg[0]?.totalViews || 0;

    const convIds = await Conversation.find({ seller: sellerId }).distinct('_id');
    const msgCount = await Message.countDocuments({
      conversation: { $in: convIds },
      createdAt: { $gte: since }
    });

    const dailyRevenue = await Transaction.aggregate([
      { $match: { seller: sellerId, status: 'completed', createdAt: { $gte: since } } },
      { $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenue: { $sum: '$sellerPayout' }
      }},
      { $sort: { _id: 1 } },
      { $project: { day: '$_id', revenue: 1, _id: 0 } }
    ]);

    const byCategory = await Transaction.aggregate([
      { $match: { seller: sellerId, status: 'completed' } },
      { $lookup: { from: 'listings', localField: 'listing', foreignField: '_id', as: 'listingData' } },
      { $unwind: '$listingData' },
      { $group: { _id: '$listingData.category', count: { $sum: 1 } } },
      { $project: { category: '$_id', count: 1, _id: 0 } }
    ]);

    const topListings = await Listing.find({ seller: sellerId })
      .select('title views status')
      .sort({ views: -1 })
      .limit(5)
      .lean();

    const recentTx = await Transaction.find({ seller: sellerId })
      .populate('listing', 'title')
      .populate('buyer',   'name')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    res.json({
      revenue,
      itemsSold:   soldCount,
      totalViews,
      messages:    msgCount,
      dailyRevenue,
      byCategory,
      topListings: topListings.map(l => ({ id: l._id, title: l.title, views: l.views, status: l.status })),
      recentTransactions: recentTx.map(t => ({
        id:            t._id,
        listingTitle:  t.listing?.title,
        amount:        t.amount,
        status:        t.status,
        buyerName:     t.buyer?.name
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

