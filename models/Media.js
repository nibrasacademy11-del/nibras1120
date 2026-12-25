const mongoose = require('mongoose');

// Files uploaded for the website from the portal (images, brochures), served from /api/media/:id
// with a long browser cache. Since 9 Dec 2026 the bytes are kept exactly as uploaded (no shrinking)
// in GridFS (gridId), which has no size ceiling; older uploads keep theirs in data.
const mediaSchema = new mongoose.Schema({
    data: { type: Buffer, default: undefined },
    gridId: { type: mongoose.Schema.Types.ObjectId, default: null },
    filename: { type: String, default: '' },
    mimetype: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'video/mp4'] },
    size: { type: Number, required: true }
}, { timestamps: true });

mediaSchema.methods.url = function () {
    return `/api/media/${this._id}`;
};

module.exports = mongoose.model('Media', mediaSchema);
