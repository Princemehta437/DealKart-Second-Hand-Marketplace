// ===========================================
// DealKart Backend Server
// ===========================================
require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 4000;

async function start() {
  // ── 1. Initialise database FIRST ──────────
  const { initDB } = require('./db/db');
  await initDB();

  // ── 2. Load routes AFTER db is ready ──────
  // (routes require db at load time, so they must
  //  be require()'d only after initDB() resolves)
  const authRoutes          = require('./routes/auth');
  const listingsRoutes      = require('./routes/listings');
  const wishlistRoutes      = require('./routes/wishlist');
  const conversationsRoutes = require('./routes/conversations');
  const paymentsRoutes      = require('./routes/payments');
  const disputesRoutes      = require('./routes/disputes');
  const reviewsRoutes       = require('./routes/reviews');
  const dashboardRoutes     = require('./routes/dashboard');

  // ── 3. Middleware ──────────────────────────
  app.use(cors());

  // Stripe webhook needs raw body — mount BEFORE express.json()
  app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));
  app.use(express.json());

  // Serve uploaded images
  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

  // Serve the frontend static files
  app.use(express.static(path.join(__dirname, 'public')));

  // ── 4. API Routes ──────────────────────────
  app.use('/api/auth',          authRoutes);
  app.use('/api/listings',      listingsRoutes);
  app.use('/api/wishlist',      wishlistRoutes);
  app.use('/api/conversations', conversationsRoutes);
  app.use('/api/payments',      paymentsRoutes);
  app.use('/api/disputes',      disputesRoutes);
  app.use('/api/reviews',       reviewsRoutes);
  app.use('/api/dashboard',     dashboardRoutes);

  // Health check
  app.get('/api/health', (req, res) =>
    res.json({ status: 'ok', time: new Date().toISOString() })
  );

  // SPA fallback — serve index.html for any non-API GET route
  app.get(/^\/(?!api|uploads).*/, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  // Global error handler
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  });

  // ── 5. Start listening ─────────────────────
  app.listen(PORT, () => {
    console.log(`\n🚀 DealKart running at http://localhost:${PORT}`);
    console.log(`💳 Stripe: ${process.env.STRIPE_SECRET_KEY ? 'configured ✅' : 'not configured (payments disabled) ⚠️'}\n`);
  });
}

start().catch(err => {
  console.error('❌ Failed to start server:', err);
  process.exit(1);
});
