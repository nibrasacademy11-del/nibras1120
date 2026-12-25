const mongoose = require('mongoose');

// How far a person has read in a group's conversation, and whether its alerts are off for them
const groupReadSchema = new mongoose.Schema({
    cohort: { type: mongoose.Schema.Types.ObjectId, ref: 'Cohort', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    readAt: { type: Date, default: null },
    muted: { type: Boolean, default: false }
}, { timestamps: true });

groupReadSchema.index({ cohort: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('GroupRead', groupReadSchema);
