# DealKart — Real Marketplace Backend

A fully functional peer-to-peer second-hand marketplace with:
- Real user accounts (email + mobile/OTP signup & login)
- Forgot password with OTP verification
- Real item listings with photo upload
- In-app messaging + price negotiation (offers/counter-offers)
- Stripe payment with escrow (buyer protection)
- Instant seller payout on receipt confirmation
- Dispute resolution system
- Reviews & ratings
- Seller analytics dashboard
- Wishlist + keyword alerts
- SQLite database (zero setup, upgradeable to PostgreSQL)

---

## Quick Start (5 minutes)

### 1. Install Node.js
Download from https://nodejs.org (version 18 or higher)

### 2. Set up the project
```bash
# Unzip the dealkart-backend folder, then:
cd dealkart-backend
npm install
```

### 3. Configure environment
```bash
# Copy the example env file
cp .env.example .env

# Open .env and set your values:
# - JWT_SECRET: any long random string
# - STRIPE_SECRET_KEY: from your Stripe dashboard (see below)
```

### 4. Seed sample data
```bash
npm run seed
```
This creates sample users and listings so the marketplace isn't empty.
You can log in as: `rahul@example.com` / `password123`

### 5. Start the server
```bash
npm start         # production
npm run dev       # development (auto-restarts on file changes)
```

### 6. Open the app
Go to: **http://localhost:4000**

---

## Setting Up Stripe (Real Payments)

1. Create a free account at https://dashboard.stripe.com/register
2. Go to **Developers → API keys**
3. Copy your **Secret key** (starts with `sk_test_...` for testing)
4. Paste it into your `.env` file as `STRIPE_SECRET_KEY`

### For webhooks (payment confirmation):
1. Install Stripe CLI: https://stripe.com/docs/stripe-cli
2. Run:
   ```bash
   stripe login
   stripe listen --forward-to localhost:4000/api/payments/webhook
   ```
3. Copy the printed `whsec_...` value into `.env` as `STRIPE_WEBHOOK_SECRET`

### Testing payments
Use Stripe test card: `4242 4242 4242 4242`
- Any future expiry date, any 3-digit CVC, any ZIP

---

## OTP / SMS Integration

Currently, OTPs are printed to the **server console** so you can test without paying for SMS. To send real SMS/email:

**For SMS (Twilio):**
```bash
npm install twilio
```
In `routes/auth.js`, replace `sendOTP()` with:
```js
const twilio = require('twilio')(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
async function sendOTP(identifier, code, purpose) {
  await twilio.messages.create({
    body: `Your DealKart OTP is: ${code}`,
    from: process.env.TWILIO_PHONE_NUMBER,
    to: identifier
  });
}
```

**For email (SendGrid):**
```bash
npm install @sendgrid/mail
```
```js
const sgMail = require('@sendgrid/mail');
sgMail.setApiKey(process.env.SENDGRID_API_KEY);
async function sendOTP(identifier, code, purpose) {
  await sgMail.send({
    to: identifier,
    from: 'noreply@dealkart.in',
    subject: 'Your DealKart OTP',
    text: `Your OTP is: ${code}. Valid for 10 minutes.`
  });
}
```

---

## API Reference

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/signup | Register (email or phone) |
| POST | /api/auth/login | Login with email+password |
| POST | /api/auth/send-otp | Send OTP to phone/email |
| POST | /api/auth/verify-otp | Verify OTP (mobile login/signup) |
| POST | /api/auth/forgot-password | Send reset code |
| POST | /api/auth/reset-password | Set new password with code |
| GET | /api/auth/me | Get current user |
| PUT | /api/auth/me | Update profile |

### Listings
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/listings | Browse with filters & search |
| GET | /api/listings/:id | Get single listing |
| POST | /api/listings | Create listing (multipart) |
| PUT | /api/listings/:id | Update listing |
| DELETE | /api/listings/:id | Delete listing |
| GET | /api/listings/mine/all | My listings |

### Messages
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/conversations | My conversations |
| POST | /api/conversations | Start conversation |
| GET | /api/conversations/:id/messages | Get messages |
| POST | /api/conversations/:id/messages | Send message |
| POST | /api/conversations/:id/offers | Make offer |
| PUT | /api/conversations/messages/:id/offer | Accept/decline/counter |

### Payments
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/payments/checkout | Create Stripe checkout |
| POST | /api/payments/webhook | Stripe webhook |
| GET | /api/payments/transactions | My transactions |
| POST | /api/payments/transactions/:id/confirm-receipt | Confirm delivery |

### Other
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST/DELETE | /api/wishlist | Manage wishlist |
| GET/POST/DELETE | /api/wishlist/alerts | Keyword alerts |
| POST | /api/disputes | File a dispute |
| GET | /api/disputes/mine | My disputes |
| POST | /api/reviews | Leave a review |
| GET | /api/reviews/user/:id | User's reviews |
| GET | /api/dashboard/stats | Analytics (seller) |

---

## Deploying Online (Free)

### Option 1: Railway.app (easiest)
1. Create account at https://railway.app
2. Click "Deploy from GitHub" → push your folder to GitHub first
3. Railway auto-detects Node.js and deploys
4. Add your `.env` variables in Railway's dashboard under "Variables"
5. Get a free `*.up.railway.app` URL

### Option 2: Render.com
1. Create account at https://render.com
2. New → Web Service → connect your GitHub repo
3. Build command: `npm install`
4. Start command: `npm start`
5. Add environment variables in the dashboard
6. Free `*.onrender.com` URL (sleeps after 15min inactivity on free tier)

### Option 3: Fly.io
```bash
npm install -g flyctl
fly launch
fly secrets set JWT_SECRET=your_secret STRIPE_SECRET_KEY=sk_test_...
fly deploy
```

### Custom domain
Once deployed, add your custom domain (e.g. `dealkart.in`) in the platform's domain settings. Point your domain's DNS to the platform.

---

## Upgrading to PostgreSQL

When you're ready to scale beyond SQLite:

1. Install: `npm install pg`
2. Change `db/db.js` to use `pg` instead of `better-sqlite3`
3. Run the same `schema.sql` on your PostgreSQL database
4. Update `DATABASE_URL` in `.env`

Free PostgreSQL: https://neon.tech (5GB free) or https://supabase.com

---

## Project Structure

```
dealkart-backend/
├── server.js           # Express server entry point
├── .env.example        # Environment variable template
├── package.json
├── db/
│   ├── db.js           # SQLite connection
│   ├── schema.sql      # Database tables
│   └── seed.js         # Sample data seed script
├── routes/
│   ├── auth.js         # Signup, login, OTP, forgot password
│   ├── listings.js     # Browse, create, edit, delete
│   ├── conversations.js # Messaging + offers
│   ├── payments.js     # Stripe checkout + escrow
│   ├── wishlist.js     # Wishlist + alerts
│   ├── disputes.js     # Dispute resolution
│   ├── reviews.js      # Ratings & reviews
│   └── dashboard.js    # Seller analytics
├── middleware/
│   ├── auth.js         # JWT middleware
│   └── upload.js       # Multer file upload
├── utils/
│   └── jwt.js          # Token sign/verify
├── uploads/            # Uploaded listing images
└── public/             # Frontend files served by Express
    ├── index.html
    ├── auth.html
    ├── styles.css
    ├── api.js          # Frontend API client
    ├── app.js          # Core frontend logic
    └── app-extra.js    # Messages, profile, wishlist, dashboard
```
