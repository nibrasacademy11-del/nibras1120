const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// One message in a training group's conversation (the phone app): text, a file or a poll.
const groupMessageSchema = new mongoose.Schema({
    cohort: { type: ObjectId, ref: 'Cohort', required: true },
    author: { type: ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true, maxlength: 160 },
    staff: { type: Boolean, default: false },
    text: { type: String, default: '', maxlength: 2000 },
    file: { type: new mongoose.Schema({ name: String, key: String, mimetype: String, size: Number }, { _id: false }), default: null },
    poll: { type: new mongoose.Schema({ question: { type: String, maxlength: 200 }, options: [{ type: String, maxlength: 100 }] }, { _id: false }), default: null },
    votes: [{ _id: false, user: { type: ObjectId, ref: 'User' }, option: Number }],
    likes: [{ type: ObjectId, ref: 'User' }],
    replyTo: { type: new mongoose.Schema({ message: ObjectId, name: String, text: String }, { _id: false }), default: null },
    reports: [{ _id: false, user: { type: ObjectId, ref: 'User' }, at: Date }],
    deletedAt: { type: Date, default: null },
    deletedBy: { type: ObjectId, ref: 'User', default: null }
}, { timestamps: true });

groupMessageSchema.index({ cohort: 1, _id: -1 });

module.exports = mongoose.model('GroupMessage', groupMessageSchema);
