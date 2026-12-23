const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// The target of one month (24 Dec 2026), for an employee or for a team: money collected and how many
// customers registered in a program. The owner and the general manager set it; what was reached is
// always counted from the payments and the enrollments themselves, never typed.
const targetSchema = new mongoose.Schema({
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    user: { type: ObjectId, ref: 'User', default: null },
    team: { type: ObjectId, ref: 'Team', default: null },
    amount: { type: Number, default: 0, min: 0, max: 1e10 },
    currency: { type: String, default: 'SAR', uppercase: true, match: /^[A-Z]{3}$/ },
    customers: { type: Number, default: 0, min: 0, max: 100000 },
    setBy: { type: ObjectId, ref: 'User', default: null }
}, { timestamps: true });

targetSchema.index({ month: 1, user: 1, team: 1 }, { unique: true });

module.exports = mongoose.model('Target', targetSchema);
