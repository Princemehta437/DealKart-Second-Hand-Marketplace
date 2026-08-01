// ===========================================
// Seed Script — MongoDB / Mongoose Edition
// Run with: npm run seed
//
// Creates 5 users + 10 listings + sample
// conversations & messages so the DB is not
// empty for the teacher demo.
// ===========================================
require('dotenv').config();
const dns      = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (e) {}

const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');

// Import all models
const User         = require('../models/User');
const Listing      = require('../models/Listing');
const Conversation = require('../models/Conversation');
const Message      = require('../models/Message');

async function seed() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri || mongoUri.includes('<username>')) {
    console.error('\n❌ MONGO_URI not configured in .env!');
    console.error('   Please add your MongoDB Atlas connection string first.\n');
    process.exit(1);
  }

  console.log('\n⏳ Connecting to MongoDB...');
  await mongoose.connect(mongoUri);
  console.log('✅ Connected:', mongoose.connection.host);

  console.log('\n🌱 Seeding DealKart database...\n');

  const passwordHash = await bcrypt.hash('password123', 10);

  // ── Users ────────────────────────────────
  const usersData = [
    { name: 'Rahul Kapoor',  email: 'rahul@example.com',  phone: '9810000001', city: 'Mumbai, MH',    verified: true,  role: 'both',  avatarColor: '4f46e5' },
    { name: 'Priya Mehta',   email: 'priya@example.com',  phone: '9810000002', city: 'Delhi, DL',     verified: true,  role: 'both',  avatarColor: 'e74c3c' },
    { name: 'Arjun Sharma',  email: 'arjun@example.com',  phone: '9810000003', city: 'Bangalore, KA', verified: true,  role: 'both',  avatarColor: '27ae60' },
    { name: 'Sneha Tiwari',  email: 'sneha@example.com',  phone: '9810000004', city: 'Pune, MH',      verified: false, role: 'seller', avatarColor: 'f39c12' },
    { name: 'Vikram Rao',    email: 'vikram@example.com', phone: '9810000005', city: 'Chennai, TN',   verified: true,  role: 'both',  avatarColor: '8e44ad' },
  ];

  const userMap = {};
  for (const u of usersData) {
    let user = await User.findOne({ email: u.email });
    if (!user) {
      user = await User.create({ ...u, passwordHash });
      console.log(`  ✅ Created user: ${u.name}`);
    } else {
      console.log(`  ⏭️  User exists: ${u.name}`);
    }
    userMap[u.name] = user._id;
  }

  // ── Listings ──────────────────────────────
  const listingsData = [
    {
      sellerName: 'Rahul Kapoor',
      title: 'iPhone 13 Pro 256GB Space Grey',
      category: 'Electronics', condition: 'Like New',
      price: 42000, originalPrice: 89000,
      location: 'Mumbai, MH', pickupMethod: 'Delivery + Local Pickup',
      co2Estimate: 45,
      description: 'Barely used. Original box, charger, all accessories included. Battery health 97%. No scratches.',
      images: ['https://loremflickr.com/640/480/iphone,smartphone?lock=10', 'https://loremflickr.com/640/480/iphone,smartphone?lock=11']
    },
    {
      sellerName: 'Priya Mehta',
      title: 'Trek 3700 Mountain Bike 2021',
      category: 'Sports', condition: 'Excellent',
      price: 12500, originalPrice: 28000,
      location: 'Delhi, DL', pickupMethod: 'Local Pickup Only',
      co2Estimate: 120,
      description: 'Well-maintained. Shimano gears, disc brakes. New tyres installed 3 months ago.',
      images: ['https://loremflickr.com/640/480/mountainbike,bicycle?lock=20']
    },
    {
      sellerName: 'Arjun Sharma',
      title: 'Sony WH-1000XM4 Noise Cancelling Headphones',
      category: 'Electronics', condition: 'Like New',
      price: 14000, originalPrice: 29990,
      location: 'Bangalore, KA', pickupMethod: 'Delivery Only',
      co2Estimate: 22,
      description: '6 months old. All original accessories included. ANC works perfectly.',
      images: ['https://loremflickr.com/640/480/headphones,audio?lock=30', 'https://loremflickr.com/640/480/headphones,sony?lock=31']
    },
    {
      sellerName: 'Sneha Tiwari',
      title: "Levi's 511 Slim Jeans W32 L32",
      category: 'Fashion', condition: 'Good',
      price: 1500, originalPrice: 4500,
      location: 'Pune, MH', pickupMethod: 'Delivery + Local Pickup',
      co2Estimate: 8,
      description: 'Worn ~10 times. Good condition. No stains or tears.',
      images: ['https://loremflickr.com/640/480/jeans,denim?lock=40']
    },
    {
      sellerName: 'Vikram Rao',
      title: 'IKEA KALLAX Shelf Unit 2x2',
      category: 'Home & Garden', condition: 'Good',
      price: 3500, originalPrice: 7000,
      location: 'Chennai, TN', pickupMethod: 'Local Pickup Only',
      co2Estimate: 35,
      description: 'Minor scuff on corner. Easy to dismantle. Original screws included.',
      images: ['https://loremflickr.com/640/480/bookshelf,furniture?lock=50']
    },
    {
      sellerName: 'Rahul Kapoor',
      title: 'MacBook Air M1 13" 8GB 256GB',
      category: 'Electronics', condition: 'Excellent',
      price: 65000, originalPrice: 92900,
      location: 'Mumbai, MH', pickupMethod: 'Delivery + Local Pickup',
      co2Estimate: 85,
      description: 'Battery health 97%. Original charger included. macOS Sonoma. No scratches.',
      images: ['https://loremflickr.com/640/480/macbook,laptop?lock=60', 'https://loremflickr.com/640/480/macbook,apple?lock=61']
    },
    {
      sellerName: 'Priya Mehta',
      title: 'Nike Air Max 270 Size 42 EU',
      category: 'Fashion', condition: 'Excellent',
      price: 4500, originalPrice: 11000,
      location: 'Delhi, DL', pickupMethod: 'Delivery Only',
      co2Estimate: 12,
      description: 'Worn only 5 times. Sole is clean. Original box available.',
      images: ['https://loremflickr.com/640/480/sneakers,shoes?lock=70']
    },
    {
      sellerName: 'Arjun Sharma',
      title: 'Canon EOS 600D DSLR + 18-55mm Lens',
      category: 'Electronics', condition: 'Good',
      price: 18000, originalPrice: 55000,
      location: 'Bangalore, KA', pickupMethod: 'Delivery + Local Pickup',
      co2Estimate: 65,
      description: 'Shutter count ~12k. Clean sensor. Box and accessories included.',
      images: ['https://loremflickr.com/640/480/dslr,camera?lock=80', 'https://loremflickr.com/640/480/canon,camera?lock=81']
    },
    {
      sellerName: 'Sneha Tiwari',
      title: 'Yamaha F310 Acoustic Guitar',
      category: 'Music', condition: 'Good',
      price: 5500, originalPrice: 13000,
      location: 'Pune, MH', pickupMethod: 'Local Pickup Only',
      co2Estimate: 30,
      description: 'New strings last month. Minor pick scratches on body. Great for beginners.',
      images: ['https://loremflickr.com/640/480/acousticguitar,guitar?lock=90']
    },
    {
      sellerName: 'Vikram Rao',
      title: 'PS5 DualSense Controller White',
      category: 'Electronics', condition: 'Like New',
      price: 4800, originalPrice: 6990,
      location: 'Chennai, TN', pickupMethod: 'Delivery Only',
      co2Estimate: 15,
      description: 'Used only 3-4 times. Original box included. All buttons work perfectly.',
      images: ['https://loremflickr.com/640/480/gamecontroller,gaming?lock=100']
    },
  ];

  const listingIds = [];
  for (const l of listingsData) {
    const exists = await Listing.findOne({ title: l.title });
    if (exists) {
      console.log(`  ⏭️  Listing exists: ${l.title.substring(0, 40)}...`);
      listingIds.push({ id: exists._id, sellerId: exists.seller, buyerName: l.sellerName === 'Rahul Kapoor' ? 'Priya Mehta' : 'Rahul Kapoor' });
      continue;
    }
    const listing = await Listing.create({
      seller:        userMap[l.sellerName],
      title:         l.title,
      description:   l.description,
      category:      l.category,
      condition:     l.condition,
      price:         l.price,
      originalPrice: l.originalPrice,
      acceptOffers:  true,
      location:      l.location,
      pickupMethod:  l.pickupMethod,
      co2Estimate:   l.co2Estimate,
      images:        l.images,
      status:        'active',
      views:         Math.floor(Math.random() * 200)
    });
    console.log(`  ✅ Created listing: ${l.title.substring(0, 40)}...`);
    listingIds.push({ id: listing._id, sellerId: userMap[l.sellerName], buyerName: l.sellerName === 'Rahul Kapoor' ? 'Priya Mehta' : 'Rahul Kapoor' });
  }

  // ── Sample Conversations & Messages ───────
  // Create 3 conversations with messages so the messages collection is populated
  const sampleConvs = [
    { listingIdx: 0, buyerName: 'Priya Mehta',  messages: ['Is this still available?', 'Yes, it is! Pick it up anytime.', 'Can you do ₹40,000?', 'Best I can do is ₹41,000.'] },
    { listingIdx: 2, buyerName: 'Rahul Kapoor', messages: ['What is the battery life like?', 'About 30 hours with ANC off. Great condition!'] },
    { listingIdx: 5, buyerName: 'Sneha Tiwari', messages: ['Does the MacBook come with the original charger?', 'Yes, MagSafe charger is included.', 'I will take it!'] },
  ];

  for (const sc of sampleConvs) {
    const listingInfo = listingIds[sc.listingIdx];
    const buyerId = userMap[sc.buyerName];
    if (!buyerId || !listingInfo) continue;

    let conv = await Conversation.findOne({ listing: listingInfo.id, buyer: buyerId });
    if (!conv) {
      conv = await Conversation.create({
        listing: listingInfo.id,
        buyer:   buyerId,
        seller:  listingInfo.sellerId
      });
      console.log(`  ✅ Created conversation for listing index ${sc.listingIdx}`);
    }

    const existingMsgs = await Message.countDocuments({ conversation: conv._id });
    if (existingMsgs === 0) {
      for (let i = 0; i < sc.messages.length; i++) {
        const isEven = i % 2 === 0;
        await Message.create({
          conversation: conv._id,
          sender:       isEven ? buyerId : listingInfo.sellerId,
          type:         'text',
          body:         sc.messages[i],
          read:         true
        });
      }
      console.log(`  ✅ Created ${sc.messages.length} messages in conversation`);
    }
  }

  console.log('\n🎉 Seeding complete!\n');
  console.log('📊 Test login credentials (password: password123):');
  console.log('   rahul@example.com  — Rahul Kapoor (Verified seller)');
  console.log('   priya@example.com  — Priya Mehta  (Verified seller)');
  console.log('   arjun@example.com  — Arjun Sharma (Verified seller)');
  console.log('   sneha@example.com  — Sneha Tiwari (Seller)');
  console.log('   vikram@example.com — Vikram Rao   (Verified seller)\n');
  console.log('🔗 Admin stats: http://localhost:4000/api/admin/stats\n');

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch(err => {
  console.error('❌ Seed failed:', err.message);
  process.exit(1);
});
