const mongoose = require('mongoose');

// A phone that has the app and receives its owner's alerts (lib/push.js). A token belongs to one
// account at a time: signing in as someone else on the same phone moves it.
const deviceTokenSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    token: { type: String, required: true, unique: true, maxlength: 500 },
    platform: { type: String, enum: ['android', 'ios'], default: 'android' },
    channel: { type: String, enum: ['store', 'site'], default: 'store' },   // where this copy of the app came from
    lang: { type: String, enum: ['ar', 'en'], default: 'ar' },
    off: { type: [String], default: [] },   // kinds of alerts this phone does not want
    quiet: { type: Boolean, default: false },   // no sound after work (6 pm to 9 am, Cairo)
    seenAt: { type: Date, default: Date.now }
}, { timestamps: true });

deviceTokenSchema.index({ seenAt: 1 }, { expireAfterSeconds: 120 * 24 * 60 * 60 });

module.exports = mongoose.model('DeviceToken', deviceTokenSchema);
