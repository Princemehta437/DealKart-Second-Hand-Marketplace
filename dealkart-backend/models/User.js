// ===========================================
// User Model — MongoDB / Mongoose
// ===========================================
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name:          { type: String, required: true, trim: true },
  email:         { type: String, unique: true, sparse: true, lowercase: true, trim: true },
  phone:         { type: String, unique: true, sparse: true, trim: true },
  passwordHash:  { type: String, required: true },
  city:          { type: String, trim: true },
  bio:           { type: String },
  role:          { type: String, enum: ['buyer', 'seller', 'both', 'admin'], default: 'buyer' },
  verified:      { type: Boolean, default: false },
  avatarColor:   { type: String, default: '4f46e5' },
  // OTP / reset codes stored inline (simple approach for single-server MVP)
  otpCodes: [{
    identifier: String,
    code:       String,
    purpose:    String,
    expiresAt:  Date,
    used:       { type: Boolean, default: false },
    createdAt:  { type: Date, default: Date.now }
  }],
  // Wishlist — array of Listing refs
  wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Listing' }]
}, { timestamps: true });

// Virtual for public-safe user object
userSchema.methods.toPublic = function () {
  return {
    id:          this._id,
    name:        this.name,
    email:       this.email,
    phone:       this.phone,
    city:        this.city,
    bio:         this.bio,
    role:        this.role,
    verified:    this.verified,
    avatarColor: this.avatarColor,
    createdAt:   this.createdAt
  };
};

module.exports = mongoose.model('User', userSchema);
