const mongoose = require('mongoose');

// A member of a training group whose messages this person chose not to see any more (29 Dec 2026)
const chatBlockSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    blocked: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, default: '', maxlength: 160 }
}, { timestamps: true });

chatBlockSchema.index({ user: 1, blocked: 1 }, { unique: true });

module.exports = mongoose.model('ChatBlock', chatBlockSchema);
