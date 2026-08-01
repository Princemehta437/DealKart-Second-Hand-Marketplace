# DealKart — Second-Hand Marketplace (MongoDB Edition)

A full-stack, production-ready peer-to-peer marketplace built with:

- **Frontend**: HTML, CSS, Vanilla JavaScript (Single Page App)
- **Backend**: Node.js + Express.js
- **Database**: MongoDB Atlas (cloud) + Mongoose ODM
- **Auth**: JWT (JSON Web Tokens) stored in localStorage
- **File Uploads**: Multer (local disk)
- **Payments**: Stripe (escrow checkout flow)

---

## 🚀 Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Connect MongoDB Atlas (FREE)

1. Go to [https://cloud.mongodb.com](https://cloud.mongodb.com) and create a free account
2. Create a **free M0 cluster** (any region)
3. In **Security → Database Access** → Add a database user with a password
4. In **Security → Network Access** → Add IP `0.0.0.0/0` (allow all, for dev)
5. Click **Connect** on your cluster → **Drivers** → Copy the connection string

6. Open `.env` and update `MONGO_URI`:

```env
MONGO_URI=mongodb+srv://yourUsername:yourPassword@cluster0.abc123.mongodb.net/dealkart?retryWrites=true&w=majority
```

> ⚠️ Replace `yourUsername`, `yourPassword`, and the cluster hostname with your real values.

### 3. Run the server

```bash
npm start
# or for auto-restart on file changes:
npm run dev
```

Open **http://localhost:4000** in your browser.

### 4. Seed sample data (recommended for demo)

```bash
npm run seed
```

This creates:
- **5 users** (verified sellers + buyers)
- **10 listings** (Electronics, Fashion, Sports, Music, Home)  
- **3 conversations** with **sample messages** in each

Seed login credentials (password: `password123`):
| Email | Name |
|---|---|
| `rahul@example.com` | Rahul Kapoor ✅ Verified |
| `priya@example.com` | Priya Mehta ✅ Verified |
| `arjun@example.com` | Arjun Sharma ✅ Verified |
| `sneha@example.com` | Sneha Tiwari |
| `vikram@example.com` | Vikram Rao ✅ Verified |

---

## 🗄️ Viewing Data in MongoDB Compass / Atlas

### MongoDB Compass (desktop app)

1. Download [MongoDB Compass](https://www.mongodb.com/try/download/compass)
2. Open it and paste your `MONGO_URI` from `.env`
3. Click Connect
4. You'll see the **dealkart** database with these collections:
   - `users` — all registered users
   - `listings` — all marketplace listings
   - `conversations` — all chat threads
   - `messages` — all messages
   - `transactions` — all Stripe payments
   - `reviews` — seller/buyer ratings
   - `disputes` — filed disputes
   - `alerts` — keyword price alerts

### MongoDB Atlas Dashboard

1. Go to [https://cloud.mongodb.com](https://cloud.mongodb.com)
2. Click **Browse Collections** on your cluster
3. Select the **dealkart** database

---

## 🛡️ Admin Panel

The **Admin Panel** is built into the frontend and shows live MongoDB data.

1. Start the app (`npm start`)
2. Click the **🛡️ Admin Panel** button in the nav dropdown
3. Browse tabs: **Stats**, **Users**, **Listings**, **Messages**, **Transactions**

Or call the API directly:

```bash
# Collection counts (all MongoDB collections at a glance)
GET http://localhost:4000/api/admin/stats

# All users (paginated)
GET http://localhost:4000/api/admin/users?page=1

# All listings
GET http://localhost:4000/api/admin/listings?page=1

# All messages
GET http://localhost:4000/api/admin/messages?page=1

# All transactions
GET http://localhost:4000/api/admin/transactions
```

---

## 📡 API Endpoints

### Auth
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/signup` | Register (email/phone + password) |
| POST | `/api/auth/login` | Login → returns JWT |
| GET  | `/api/auth/me` | Get current user (requires token) |
| PUT  | `/api/auth/me` | Update profile |
| POST | `/api/auth/forgot-password` | Send OTP reset code |
| POST | `/api/auth/reset-password` | Reset password with code |

### Listings
| Method | Path | Description |
|--------|------|-------------|
| GET  | `/api/listings` | Browse listings (filter/sort/paginate) |
| GET  | `/api/listings/search?q=...` | Live search suggestions |
| GET  | `/api/listings/:id` | Single listing detail |
| POST | `/api/listings` | Create listing (multipart/form-data) |
| PUT  | `/api/listings/:id` | Update listing (owner only) |
| DELETE | `/api/listings/:id` | Delete listing (owner only) |
| GET  | `/api/listings/mine/all` | Current user's listings |

### Wishlist
| Method | Path | Description |
|--------|------|-------------|
| GET  | `/api/wishlist` | Get saved listings |
| POST | `/api/wishlist/:id` | Add to wishlist |
| DELETE | `/api/wishlist/:id` | Remove from wishlist |
| GET  | `/api/wishlist/alerts/all` | Get keyword alerts |
| POST | `/api/wishlist/alerts` | Add alert |
| DELETE | `/api/wishlist/alerts/:id` | Remove alert |

### Conversations & Messages
| Method | Path | Description |
|--------|------|-------------|
| GET  | `/api/conversations` | List user's conversations |
| POST | `/api/conversations` | Start conversation (body: listingId) |
| GET  | `/api/conversations/:id/messages` | Get messages in a conversation |
| POST | `/api/conversations/:id/messages` | Send a message |
| POST | `/api/conversations/:id/offers` | Make a price offer |
| PUT  | `/api/conversations/messages/:id/offer` | Accept/decline/counter offer |

### Payments (Stripe)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/payments/checkout` | Create Stripe checkout session |
| POST | `/api/payments/webhook` | Stripe webhook handler |
| GET  | `/api/payments/transactions` | User's transactions |
| POST | `/api/payments/transactions/:id/confirm-receipt` | Buyer confirms receipt → releases escrow |

### Reviews
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/reviews` | Leave a review after transaction |
| GET  | `/api/reviews/user/:userId` | Get reviews for a user |

### Admin (Teacher Demo)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/admin/stats` | All collection counts |
| GET | `/api/admin/users` | All users (paginated) |
| GET | `/api/admin/listings` | All listings (paginated) |
| GET | `/api/admin/messages` | All messages (paginated) |
| GET | `/api/admin/transactions` | All transactions |

### Health
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Server + MongoDB status |

---

## 📁 Project Structure

```
dealkart-backend/
├── server.js               ← Express server + MongoDB connect
├── package.json
├── .env                    ← Your environment variables (never commit!)
├── .env.example            ← Template for .env
│
├── models/                 ← Mongoose schemas (MongoDB collections)
│   ├── User.js             ← users collection
│   ├── Listing.js          ← listings collection
│   ├── Conversation.js     ← conversations collection
│   ├── Message.js          ← messages collection
│   ├── Transaction.js      ← transactions collection
│   ├── Review.js           ← reviews collection
│   ├── Dispute.js          ← disputes collection
│   └── Alert.js            ← alerts collection
│
├── routes/
│   ├── auth.js             ← Signup, login, OTP, reset password
│   ├── listings.js         ← Browse, create, edit, delete, search
│   ├── wishlist.js         ← Save/unsave, keyword alerts
│   ├── conversations.js    ← Messages + price negotiation offers
│   ├── payments.js         ← Stripe checkout + escrow
│   ├── reviews.js          ← Ratings after transactions
│   ├── disputes.js         ← Conflict resolution
│   ├── dashboard.js        ← Seller analytics (aggregations)
│   └── admin.js            ← Teacher demo — all collection data
│
├── middleware/
│   ├── auth.js             ← JWT requireAuth / optionalAuth
│   └── upload.js           ← Multer image upload
│
├── utils/
│   └── jwt.js              ← signToken / verifyToken
│
├── db/
│   └── seed.js             ← Creates sample users, listings, messages
│
├── uploads/                ← Uploaded listing images (local)
│
└── public/                 ← Frontend SPA
    ├── index.html          ← All pages (home, browse, sell, messages, profile, admin...)
    ├── auth.html           ← Login/signup page
    ├── styles.css          ← All styles
    ├── api.js              ← API client (fetch wrapper + auth)
    ├── app.js              ← Core SPA logic
    └── app-extra.js        ← Messages, profile, wishlist, dashboard, admin
```

---

## 🔑 MongoDB Collections Created by Users

| Action | Collection updated |
|--------|--------------------|
| User signs up | `users` — new document with name, email, hashed password |
| User creates listing | `listings` — new document with title, price, images, seller ref |
| User sends message | `conversations` + `messages` — conversation thread + message |
| User saves wishlist | `users` — `wishlist` array updated |
| Stripe payment | `transactions` — escrow transaction record |
| User leaves review | `reviews` — rating + comment |
| Dispute filed | `disputes` — dispute record |

---

## 🔒 Security Notes

- Passwords are hashed with **bcryptjs** (10 rounds)
- JWT tokens expire after 30 days
- NEVER commit `.env` to git (it's in `.gitignore`)
- For production: add rate limiting, helmet, and move to Stripe Connect for payouts

---

## 💳 Stripe Setup (Optional)

Payments work without Stripe configured — you'll just see a friendly error.  
To enable:

1. Create account at https://dashboard.stripe.com/register
2. Use **test keys** (start with `sk_test_`)
3. Add to `.env`:
```env
STRIPE_SECRET_KEY=sk_test_...
```
4. For webhooks (local testing):
```bash
stripe listen --forward-to localhost:4000/api/payments/webhook
```
