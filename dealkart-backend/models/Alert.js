// ===========================================
// Alert Model — MongoDB / Mongoose
// Keyword-based price/listing alert for users
// ===========================================
const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  user:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  keyword: { type: String, required: true, trim: true }
}, { timestamps: true });

module.exports = mongoose.model('Alert', alertSchema);
