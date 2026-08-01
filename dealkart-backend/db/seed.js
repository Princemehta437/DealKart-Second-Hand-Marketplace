// ===========================================
// Seed Script — MongoDB / Mongoose Edition
// Run with: npm run seed
// ===========================================
require('dotenv').config();
const dns      = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (e) {}

const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');

const User         = require('../models/User');
const Listing      = require('../models/Listing');
const Conversation = require('../models/Conversation');
const Message      = require('../models/Message');

async function seed() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri || mongoUri.includes('<username>')) {
    console.error('\n❌ MONGO_URI not configured in .env!');
    process.exit(1);
  }

  console.log('\n⏳ Connecting to MongoDB...');
  await mongoose.connect(mongoUri);
  console.log('✅ Connected:', mongoose.connection.host);

  console.log('\n🌱 Clearing existing demo data...');
  await Listing.deleteMany({});
  await Conversation.deleteMany({});
  await Message.deleteMany({});
  console.log('  ✅ Cleared listings, conversations, and messages.');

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

  // ── Real Product Listings ──────────────────
  const listingsData = [
    {
      sellerName: 'Rahul Kapoor',
      title: 'iPhone 13 Pro 256GB Graphite',
      category: 'Electronics', condition: 'Like New',
      price: 42000, originalPrice: 89000,
      location: 'Mumbai, MH', pickupMethod: 'Delivery + Local Pickup',
      co2Estimate: 45,
      description: 'Barely used for 4 months. Original box, Apple cable, battery health 98%. Scratchless body.',
      images: [
        'https://images.unsplash.com/photo-1632661674596-df8be070a5c5?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=800&auto=format&fit=crop'
      ]
    },
    {
      sellerName: 'Priya Mehta',
      title: 'Trek Marlin 7 Mountain Bike 2022',
      category: 'Sports', condition: 'Excellent',
      price: 18500, originalPrice: 42000,
      location: 'Delhi, DL', pickupMethod: 'Local Pickup Only',
      co2Estimate: 120,
      description: 'Well-maintained campus bike. Shimano 2x9 drivetrain, RockShox fork, hydraulic disc brakes.',
      images: [
        'https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?w=800&auto=format&fit=crop'
      ]
    },
    {
      sellerName: 'Arjun Sharma',
      title: 'Sony WH-1000XM4 Wireless ANC Headphones',
      category: 'Electronics', condition: 'Like New',
      price: 14500, originalPrice: 29990,
      location: 'Bangalore, KA', pickupMethod: 'Delivery Only',
      co2Estimate: 22,
      description: 'Includes original carrying case, audio cable, airplane adapter. Active noise cancellation works perfectly.',
      images: [
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1484704849700-f032a568e944?w=800&auto=format&fit=crop'
      ]
    },
    {
      sellerName: 'Sneha Tiwari',
      title: "Levi's Original Denim Trucker Jacket (Medium)",
      category: 'Clothing', condition: 'Good',
      price: 1800, originalPrice: 4999,
      location: 'Pune, MH', pickupMethod: 'Delivery + Local Pickup',
      co2Estimate: 12,
      description: 'Classic dark indigo wash. Worn a few times, no stains or tears. Super stylish vintage look.',
      images: [
        'https://images.unsplash.com/photo-1542272604-780c36856f67?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1576995853123-5a10305d93c0?w=800&auto=format&fit=crop'
      ]
    },
    {
      sellerName: 'Vikram Rao',
      title: 'IKEA Modern Wooden Bookshelf & Organizer',
      category: 'Furniture', condition: 'Good',
      price: 3200, originalPrice: 7500,
      location: 'Chennai, TN', pickupMethod: 'Local Pickup Only',
      co2Estimate: 35,
      description: 'Sturdy wooden frame, ideal for college dorms or study rooms. Clean condition, easily disassemblable.',
      images: [
        'https://images.unsplash.com/photo-1594620302200-9a762244a156?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1538688525198-9b88f6f53126?w=800&auto=format&fit=crop'
      ]
    },
    {
      sellerName: 'Rahul Kapoor',
      title: 'Apple MacBook Air M1 13" Space Grey (8GB/256GB)',
      category: 'Electronics', condition: 'Excellent',
      price: 58000, originalPrice: 92900,
      location: 'Mumbai, MH', pickupMethod: 'Delivery + Local Pickup',
      co2Estimate: 85,
      description: 'M1 chip, ultra fast, 18hr battery life. Original USB-C power adapter and cable included.',
      images: [
        'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=800&auto=format&fit=crop'
      ]
    },
    {
      sellerName: 'Priya Mehta',
      title: 'Nike Air Max 270 Red/Black (Size UK 8 / EU 42)',
      category: 'Clothing', condition: 'Excellent',
      price: 3800, originalPrice: 11995,
      location: 'Delhi, DL', pickupMethod: 'Delivery Only',
      co2Estimate: 14,
      description: 'Super comfortable air unit cushioning. Clean soles, worn only 3 times indoors.',
      images: [
        'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=800&auto=format&fit=crop'
      ]
    },
    {
      sellerName: 'Arjun Sharma',
      title: 'Canon EOS 1500D DSLR Camera with 18-55mm IS II Lens',
      category: 'Electronics', condition: 'Good',
      price: 19500, originalPrice: 47995,
      location: 'Bangalore, KA', pickupMethod: 'Delivery + Local Pickup',
      co2Estimate: 65,
      description: '24.1 MP APS-C CMOS Sensor, Built-in Wi-Fi & NFC. Includes battery, charger, 16GB SD card, and camera bag.',
      images: [
        'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?w=800&auto=format&fit=crop'
      ]
    },
    {
      sellerName: 'Sneha Tiwari',
      title: 'Yamaha F310 Full Size Acoustic Guitar (Natural Finish)',
      category: 'Music', condition: 'Good',
      price: 5200, originalPrice: 11490,
      location: 'Pune, MH', pickupMethod: 'Local Pickup Only',
      co2Estimate: 30,
      description: 'Spruce top acoustic guitar with warm, rich tone. Includes padded gig bag, picks, and spare string set.',
      images: [
        'https://images.unsplash.com/photo-1510915361894-db8b60106cb1?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1525201548942-d8732f6617a0?w=800&auto=format&fit=crop'
      ]
    },
    {
      sellerName: 'Vikram Rao',
      title: 'Sony PlayStation 5 DualSense Wireless Controller',
      category: 'Electronics', condition: 'Like New',
      price: 3900, originalPrice: 6390,
      location: 'Chennai, TN', pickupMethod: 'Delivery Only',
      co2Estimate: 15,
      description: 'Haptic feedback & dynamic trigger effects. Tested and works 100% like new. Original box available.',
      images: [
        'https://images.unsplash.com/photo-1606813907291-d86efa9b94db?w=800&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1592840496694-26d035b52b48?w=800&auto=format&fit=crop'
      ]
    },
  ];

  const listingIds = [];
  for (const l of listingsData) {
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
      views:         Math.floor(Math.random() * 200) + 12
    });
    console.log(`  ✅ Created listing: ${l.title.substring(0, 40)}...`);
    listingIds.push({ id: listing._id, sellerId: userMap[l.sellerName] });
  }

  // ── Sample Conversations ──────────────────
  if (listingIds.length >= 3) {
    const conv1 = await Conversation.create({
      listing: listingIds[0].id,
      buyer: userMap['Priya Mehta'],
      seller: userMap['Rahul Kapoor']
    });
    await Message.create({ conversation: conv1._id, sender: userMap['Priya Mehta'], type: 'text', body: 'Hi Rahul! Is this iPhone 13 Pro still available?' });
    await Message.create({ conversation: conv1._id, sender: userMap['Rahul Kapoor'], type: 'text', body: 'Yes Priya! It is available in pristine condition.' });

    const conv2 = await Conversation.create({
      listing: listingIds[2].id,
      buyer: userMap['Rahul Kapoor'],
      seller: userMap['Arjun Sharma']
    });
    await Message.create({ conversation: conv2._id, sender: userMap['Rahul Kapoor'], type: 'text', body: 'Hey Arjun! How is the battery life on these headphones?' });
    await Message.create({ conversation: conv2._id, sender: userMap['Arjun Sharma'], type: 'text', body: 'Battery gives ~30 hours with Noise Cancelling enabled!' });

    console.log('  ✅ Created sample conversations & messages.');
  }

  console.log('\n🎉 DealKart database seeded successfully!\n');
  process.exit(0);
}

seed().catch(err => {
  console.error('\n❌ Seed failed:', err);
  process.exit(1);
});
