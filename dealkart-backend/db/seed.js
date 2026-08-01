// ===========================================
// Seed script — run with: npm run seed
// ===========================================
const bcrypt   = require('bcryptjs');
const { initDB, adapter: db } = require('./db');

async function seed() {
  await initDB();   // must come first

  console.log('🌱 Seeding DealKart database...');

  const passwordHash = bcrypt.hashSync('password123', 10);

  const users = [
    { name:'Rahul Kapoor',  email:'rahul@example.com',  phone:'9810000001', city:'Mumbai, MH',    verified:1 },
    { name:'Priya Mehta',   email:'priya@example.com',  phone:'9810000002', city:'Delhi, DL',     verified:1 },
    { name:'Arjun Sharma',  email:'arjun@example.com',  phone:'9810000003', city:'Bangalore, KA', verified:1 },
    { name:'Sneha Tiwari',  email:'sneha@example.com',  phone:'9810000004', city:'Pune, MH',      verified:0 },
    { name:'Vikram Rao',    email:'vikram@example.com', phone:'9810000005', city:'Chennai, TN',   verified:1 },
  ];

  const userIds = {};
  for (const u of users) {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(u.email);
    if (existing) { userIds[u.name] = existing.id; continue; }
    const r = db.prepare(
      'INSERT INTO users (name,email,phone,password_hash,city,role,verified) VALUES (?,?,?,?,?,?,?)'
    ).run(u.name, u.email, u.phone, passwordHash, u.city, 'both', u.verified);
    userIds[u.name] = r.lastInsertRowid;
  }

  const listings = [
    { seller:'Rahul Kapoor', title:'iPhone 13 Pro 256GB Space Grey',          category:'Electronics',   condition:'Like New', price:42000, original:89000,  location:'Mumbai, MH',    co2:45,  pickup:'Delivery + Local Pickup', desc:'Barely used. Original box, charger included.',                  img:'iphone,smartphone' },
    { seller:'Priya Mehta',  title:'Trek 3700 Mountain Bike 2021',             category:'Sports',        condition:'Excellent',price:12500, original:28000,  location:'Delhi, DL',     co2:120, pickup:'Local Pickup Only',        desc:'Well-maintained. Shimano gears, disc brakes.',                  img:'mountainbike,bicycle' },
    { seller:'Arjun Sharma', title:'Sony WH-1000XM4 Noise Cancelling Headphones', category:'Electronics', condition:'Like New',price:14000, original:29990, location:'Bangalore, KA', co2:22,  pickup:'Delivery Only',           desc:'6 months old. Original accessories included.',                  img:'headphones,audio' },
    { seller:'Sneha Tiwari', title:"Levi's 511 Slim Jeans W32 L32",           category:'Fashion',       condition:'Good',     price:1500,  original:4500,   location:'Pune, MH',      co2:8,   pickup:'Delivery + Local Pickup', desc:'Worn ~10 times. Good condition.',                               img:'jeans,denim' },
    { seller:'Vikram Rao',   title:'IKEA KALLAX Shelf Unit 2x2',               category:'Home & Garden', condition:'Good',     price:3500,  original:7000,   location:'Chennai, TN',   co2:35,  pickup:'Local Pickup Only',        desc:'Minor scuff on corner. Easy to transport.',                     img:'bookshelf,furniture' },
    { seller:'Rahul Kapoor', title:'MacBook Air M1 13" 8GB 256GB',             category:'Electronics',   condition:'Excellent',price:65000, original:92900,  location:'Mumbai, MH',    co2:85,  pickup:'Delivery + Local Pickup', desc:'Battery health 97%. Original charger included.',                img:'macbook,laptop' },
    { seller:'Priya Mehta',  title:'Nike Air Max 270 Size 42 EU',              category:'Fashion',       condition:'Excellent',price:4500,  original:11000,  location:'Delhi, DL',     co2:12,  pickup:'Delivery Only',           desc:'Worn only 5 times. Sole is clean.',                             img:'sneakers,shoes' },
    { seller:'Arjun Sharma', title:'Canon EOS 600D DSLR + 18-55mm Lens',       category:'Electronics',   condition:'Good',     price:18000, original:55000,  location:'Bangalore, KA', co2:65,  pickup:'Delivery + Local Pickup', desc:'Shutter count ~12k. Clean sensor. Box included.',               img:'dslr,camera' },
    { seller:'Sneha Tiwari', title:'Yamaha F310 Acoustic Guitar',              category:'Music',         condition:'Good',     price:5500,  original:13000,  location:'Pune, MH',      co2:30,  pickup:'Local Pickup Only',        desc:'New strings last month. Minor pick scratches.',                 img:'acousticguitar,guitar' },
    { seller:'Vikram Rao',   title:'PS5 DualSense Controller White',           category:'Electronics',   condition:'Like New', price:4800,  original:6990,   location:'Chennai, TN',   co2:15,  pickup:'Delivery Only',           desc:'Used only 3-4 times. Original box included.',                   img:'gamecontroller,gaming' },
  ];

  let created = 0;
  for (const l of listings) {
    const exists = db.prepare('SELECT id FROM listings WHERE title = ?').get(l.title);
    if (exists) continue;

    const r = db.prepare(`
      INSERT INTO listings
        (seller_id,title,description,category,condition,price,original_price,location,pickup_method,co2_estimate,accept_offers)
      VALUES (?,?,?,?,?,?,?,?,?,?,1)
    `).run(
      userIds[l.seller], l.title, l.desc, l.category, l.condition,
      l.price, l.original, l.location, l.pickup, l.co2
    );

    // Add 4 images per listing
    for (let i = 0; i < 4; i++) {
      db.prepare('INSERT INTO listing_images (listing_id,url,position) VALUES (?,?,?)')
        .run(r.lastInsertRowid, `https://loremflickr.com/640/480/${l.img}?lock=${r.lastInsertRowid * 10 + i}`, i);
    }
    created++;
  }

  console.log(`✅ Done! ${Object.keys(userIds).length} users, ${created} new listings created.`);
  console.log('\nTest login credentials:');
  console.log('  Email: rahul@example.com   Password: password123');
  console.log('  Email: priya@example.com   Password: password123\n');
  process.exit(0);
}

seed().catch(err => { console.error('Seed failed:', err); process.exit(1); });
