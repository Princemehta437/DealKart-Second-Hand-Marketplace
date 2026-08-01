// ===========================================
// Dispute Model — MongoDB / Mongoose
// ===========================================
const mongoose = require('mongoose');

const disputeSchema = new mongoose.Schema({
  transaction:         { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true },
  filedBy:             { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reason:              { type: String, required: true },
  description:         { type: String },
  requestedResolution: { type: String },
  status:              { type: String, enum: ['open', 'under_review', 'resolved', 'closed'], default: 'open' },
  resolution:          { type: String },
  resolvedAt:          { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('Dispute', disputeSchema);
