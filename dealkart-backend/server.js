// ===========================================
// DealKart Backend Server
// MongoDB + Mongoose Edition
// ===========================================
require('dotenv').config();
const dns       = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (e) {}

const express   = require('express');
const cors      = require('cors');
const path      = require('path');
const mongoose  = require('mongoose');

const app  = express();
const PORT = process.env.PORT || 4000;

async function start() {
  // ── 1. Connect to MongoDB ──────────────────
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('\n❌ MONGO_URI is not set in your .env file!');
    console.error('   Please add: MONGO_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/dealkart\n');
    process.exit(1);
  }

  console.log('\n⏳ Connecting to MongoDB...');
  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 8000,
  });
  console.log('✅ MongoDB connected:', mongoose.connection.host);

  // ── 2. Load routes ─────────────────────────
  const authRoutes          = require('./routes/auth');
  const listingsRoutes      = require('./routes/listings');
  const wishlistRoutes      = require('./routes/wishlist');
  const conversationsRoutes = require('./routes/conversations');
  const paymentsRoutes      = require('./routes/payments');
  const disputesRoutes      = require('./routes/disputes');
  const reviewsRoutes       = require('./routes/reviews');
  const dashboardRoutes     = require('./routes/dashboard');
  const adminRoutes         = require('./routes/admin');

  // ── 3. Global Middleware ───────────────────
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
  app.use('/api/admin',         adminRoutes);

  // Health check
  app.get('/api/health', (req, res) =>
    res.json({
      status: 'ok',
      time: new Date().toISOString(),
      mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
    })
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
    console.log(`🗄️  MongoDB:  ${mongoUri.replace(/:([^:@]{1,})@/, ':****@')}`);
    console.log(`💳 Stripe:   ${process.env.STRIPE_SECRET_KEY ? 'configured ✅' : 'not configured (payments disabled) ⚠️'}\n`);
  });
}

start().catch(err => {
  console.error('❌ Failed to start server:', err.message);
  process.exit(1);
});
