const mongoose = require('mongoose');

// A message the owner or the general manager writes and sends to many phones at once (29 Dec 2026)
const broadcastSchema = new mongoose.Schema({
    // offer: a discount or anything about buying. The versions of the app in the stores sell nothing, so
    // an offer never goes to them (lib/push.js); news: everything else
    kind: { type: String, enum: ['offer', 'news'], required: true },
    title: { type: String, required: true, maxlength: 80 },
    body: { type: String, default: '', maxlength: 400 },
    audience: { type: String, enum: ['customers', 'studying', 'not_studying', 'program', 'staff', 'team'], required: true },
    target: { type: mongoose.Schema.Types.ObjectId, default: null },   // the program or the team
    targetName: { type: String, default: '' },
    status: { type: String, enum: ['sending', 'sent'], default: 'sending', index: true },
    people: { type: Number, default: 0 },
    phones: { type: Number, default: 0 },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    byName: { type: String, default: '' },
    sentAt: { type: Date, default: null }
}, { timestamps: true });

broadcastSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Broadcast', broadcastSchema);
