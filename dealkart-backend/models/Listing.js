// ===========================================
// Listing Model — MongoDB / Mongoose
// ===========================================
const mongoose = require('mongoose');

const listingSchema = new mongoose.Schema({
  seller:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title:         { type: String, required: true, trim: true },
  description:   { type: String },
  category:      { type: String, required: true },
  condition:     { type: String, required: true, enum: ['Like New', 'Excellent', 'Good', 'Fair', 'For Parts'] },
  brand:         { type: String, trim: true },
  model:         { type: String, trim: true },
  price:         { type: Number, required: true, min: 0 },
  originalPrice: { type: Number },
  minPrice:      { type: Number },
  acceptOffers:  { type: Boolean, default: true },
  location:      { type: String, required: true },
  pickupMethod:  { type: String, default: 'Delivery + Local Pickup' },
  co2Estimate:   { type: Number, default: 20 },
  images:        [{ type: String }],   // array of URL strings
  status:        { type: String, enum: ['active', 'sold', 'paused', 'deleted'], default: 'active' },
  views:         { type: Number, default: 0 }
}, { timestamps: true });

// Text index for full-text search
listingSchema.index({ title: 'text', description: 'text', brand: 'text', category: 'text' });
listingSchema.index({ category: 1 });
listingSchema.index({ status: 1 });
listingSchema.index({ price: 1 });

module.exports = mongoose.model('Listing', listingSchema);
