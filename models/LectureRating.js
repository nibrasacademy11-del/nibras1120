const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// A customer's rating of one lecture they attended (1 Dec 2026): stars from 1 to 5 (shown as a
// percentage) and an optional note. One per customer per lecture; rating again replaces it.
const lectureRatingSchema = new mongoose.Schema({
    lecture: { type: ObjectId, ref: 'Lecture', required: true, index: true },
    program: { type: ObjectId, ref: 'Course', default: null, index: true },
    module: { type: ObjectId, ref: 'ProgramModule', default: null, index: true },
    customer: { type: ObjectId, ref: 'Customer', required: true, index: true },
    score: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', trim: true, maxlength: 1000 }
}, { timestamps: true });

lectureRatingSchema.index({ lecture: 1, customer: 1 }, { unique: true });

module.exports = mongoose.model('LectureRating', lectureRatingSchema);
