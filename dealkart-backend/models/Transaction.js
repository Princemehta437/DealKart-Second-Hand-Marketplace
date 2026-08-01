// ===========================================
// Transaction Model — MongoDB / Mongoose
// ===========================================
const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  listing:              { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true },
  buyer:                { type: mongoose.Schema.Types.ObjectId, ref: 'User',    required: true },
  seller:               { type: mongoose.Schema.Types.ObjectId, ref: 'User',    required: true },
  amount:               { type: Number, required: true },
  shippingFee:          { type: Number, default: 0 },
  platformFee:          { type: Number, default: 0 },
  paymentProcessingFee: { type: Number, default: 0 },
  sellerPayout:         { type: Number, default: 0 },
  status:               { type: String, enum: ['pending', 'escrow', 'completed', 'refunded', 'disputed'], default: 'pending' },
  stripeSessionId:      { type: String },
  stripePaymentIntentId:{ type: String }
}, { timestamps: true });

module.exports = mongoose.model('Transaction', transactionSchema);
