// ===========================================
// Message Model — MongoDB / Mongoose
// ===========================================
const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
  sender:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type:         { type: String, enum: ['text', 'offer'], default: 'text' },
  body:         { type: String },
  offerAmount:  { type: Number },
  offerStatus:  { type: String, enum: ['pending', 'accepted', 'declined', 'countered'] },
  read:         { type: Boolean, default: false }
}, { timestamps: true });

messageSchema.index({ conversation: 1 });

module.exports = mongoose.model('Message', messageSchema);
