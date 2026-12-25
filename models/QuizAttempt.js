const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// One try of a module's "test yourself" quiz (1 Dec 2026). Optional practice: it never counts
// toward attendance, progress or certificates.
const quizAttemptSchema = new mongoose.Schema({
    module: { type: ObjectId, ref: 'ProgramModule', required: true, index: true },
    program: { type: ObjectId, ref: 'Course', default: null, index: true },
    customer: { type: ObjectId, ref: 'Customer', required: true, index: true },
    answers: [{ type: Number }],
    correct: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    percent: { type: Number, default: 0 }
}, { timestamps: true });

quizAttemptSchema.index({ module: 1, customer: 1, createdAt: -1 });

module.exports = mongoose.model('QuizAttempt', quizAttemptSchema);
