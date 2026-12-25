const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const PLATFORMS = ['facebook', 'instagram', 'tiktok', 'snapchat', 'google', 'whatsapp', 'other'];

// One link for each advertisement (23 Dec 2026): www.nibras-ac.com/a/<code>. Whoever comes through
// it and registers, orders or writes within 30 days is counted for the advertisement, so the CRM
// shows what each one brought and what a customer cost.
const adLinkSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    platform: { type: String, enum: PLATFORMS, default: 'other' },
    target: { type: String, default: '/', maxlength: 300 },          // the page of the website it opens
    active: { type: Boolean, default: true, index: true },
    visits: { type: Number, default: 0 },                            // browsers, not clicks: each is counted once
    lastVisitAt: { type: Date, default: null },
    // What was paid to the platform, written by hand; each currency is added on its own
    spend: [{ amount: { type: Number, min: 0 }, currency: { type: String, maxlength: 5 }, date: Date, note: { type: String, maxlength: 200 }, by: { type: ObjectId, ref: 'User' } }],
    createdBy: { type: ObjectId, ref: 'User', default: null }
}, { timestamps: true });

adLinkSchema.statics.PLATFORMS = PLATFORMS;

module.exports = mongoose.model('AdLink', adLinkSchema);
