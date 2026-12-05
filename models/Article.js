const mongoose = require('mongoose');

// The website's articles (5 Dec 2026): written in the staff portal (Website → Articles), shown on
// the home page and at /articles. Starred ("featured") articles come first, then the newest.
const articleSchema = new mongoose.Schema({
    titleAr: { type: String, required: true, trim: true, maxlength: 200 },
    titleEn: { type: String, default: '', trim: true, maxlength: 200 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 120 },
    // the short text on the card and in search results
    excerptAr: { type: String, default: '', trim: true, maxlength: 400 },
    excerptEn: { type: String, default: '', trim: true, maxlength: 400 },
    // plain text: an empty line starts a paragraph, "## " a heading, "- " a list item
    bodyAr: { type: String, default: '', maxlength: 60000 },
    bodyEn: { type: String, default: '', maxlength: 60000 },
    image: { type: String, default: '' },
    featured: { type: Boolean, default: false, index: true },
    status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
    publishedAt: { type: Date, default: null, index: true },
    seoTitleAr: { type: String, default: '', maxlength: 200 },
    seoTitleEn: { type: String, default: '', maxlength: 200 },
    seoDescriptionAr: { type: String, default: '', maxlength: 300 },
    seoDescriptionEn: { type: String, default: '', maxlength: 300 },
    views: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

articleSchema.index({ status: 1, featured: -1, publishedAt: -1 });

module.exports = mongoose.model('Article', articleSchema);
