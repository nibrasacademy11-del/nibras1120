const mongoose = require('mongoose');

// How far a person has read in a group's conversation, whether its alerts are off for them, and
// whether the academy has stopped them from writing in it
const groupReadSchema = new mongoose.Schema({
    cohort: { type: mongoose.Schema.Types.ObjectId, ref: 'Cohort', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    readAt: { type: Date, default: null },
    muted: { type: Boolean, default: false },
    stoppedAt: { type: Date, default: null },
    stoppedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    stoppedName: { type: String, default: '', maxlength: 160 }
}, { timestamps: true });

groupReadSchema.index({ cohort: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('GroupRead', groupReadSchema);
