const mongoose = require('mongoose');

const ObjectId = mongoose.Schema.Types.ObjectId;

// A team leader asks an employee who is on the staff but in no team to join their team
// (24 Nov 2026). The employee accepts or rejects it from the portal; only an acceptance moves them.
// pending -> accepted | rejected | cancelled (by the leader) | expired | void (they got a team another way)
const STATUSES = ['pending', 'accepted', 'rejected', 'cancelled', 'expired', 'void'];

const joinRequestSchema = new mongoose.Schema({
    team: { type: ObjectId, ref: 'Team', required: true, index: true },
    employee: { type: ObjectId, ref: 'Employee', required: true, index: true },
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    invitedBy: { type: ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    expiresAt: { type: Date, required: true },
    decidedAt: { type: Date, default: null },
    note: { type: String, default: '', trim: true, maxlength: 300 }
}, { timestamps: true, optimisticConcurrency: true });

joinRequestSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('TeamJoinRequest', joinRequestSchema);
