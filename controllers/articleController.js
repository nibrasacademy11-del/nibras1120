// Articles: the public list and page (/api/articles), and writing them in the staff portal
// (/api/v2/website/articles, the website permission). 5 Dec 2026.
const mongoose = require('mongoose');
const Article = require('../models/Article');
const audit = require('../lib/audit');
const { HttpError } = require('../lib/http');

const PUBLIC_FIELDS = 'titleAr titleEn slug excerptAr excerptEn image featured publishedAt';
const ORDER = { featured: -1, publishedAt: -1, _id: -1 };
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// a link name from the title: Arabic letters, Latin letters and digits, joined by dashes
function slugOf(text) {
    return String(text || '').toLowerCase().replace(/[^\u0621-\u064Aa-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

// ---- public ----

exports.list = async (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 60);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const filter = { status: 'published' };
    const [items, total] = await Promise.all([
        Article.find(filter).select(PUBLIC_FIELDS).sort(ORDER).skip((page - 1) * limit).limit(limit).lean(),
        Article.countDocuments(filter)
    ]);
    // no copy kept by the browser: a just-published article shows at once
    res.setHeader('Cache-Control', 'no-cache');
    res.json({ items, total, page, limit });
};

// one published article by its link name; counts the visit
async function published(slug) {
    const s = String(slug || '').slice(0, 120).toLowerCase();
    if (!s) return null;
    return Article.findOne({ slug: s, status: 'published' }).select('-createdBy -updatedBy -__v').lean();
}
exports.published = published;

exports.get = async (req, res) => {
    const a = await published(req.params.slug);
    if (!a) return res.status(404).json({ message: 'Article not found.' });
    Article.updateOne({ _id: a._id }, { $inc: { views: 1 } }).catch(() => {});
    const more = await Article.find({ status: 'published', _id: { $ne: a._id } }).select(PUBLIC_FIELDS).sort(ORDER).limit(3).lean();
    res.json({ item: a, more });
};

// ---- staff ----

function input(b) {
    const out = {};
    for (const [k, max] of [['titleAr', 200], ['titleEn', 200], ['excerptAr', 400], ['excerptEn', 400], ['bodyAr', 60000], ['bodyEn', 60000], ['image', 500],
        ['seoTitleAr', 200], ['seoTitleEn', 200], ['seoDescriptionAr', 300], ['seoDescriptionEn', 300]]) {
        if (b[k] !== undefined) out[k] = str(b[k], max);
    }
    if (b.slug !== undefined) out.slug = slugOf(b.slug);
    if (b.featured !== undefined) out.featured = b.featured === true;
    if (b.status !== undefined) {
        if (!['draft', 'published'].includes(b.status)) throw new HttpError(400, 'حالة غير صحيحة. / Invalid status.');
        out.status = b.status;
    }
    if (b.publishedAt !== undefined) {
        const d = b.publishedAt ? new Date(b.publishedAt) : null;
        if (d && Number.isNaN(d.getTime())) throw new HttpError(400, 'تاريخ غير صحيح. / Invalid date.');
        out.publishedAt = d;
    }
    // images: an uploaded one (/api/media/...) or a page on this site, never a script address
    if (out.image && !/^(\/|https:\/\/)/.test(out.image)) throw new HttpError(400, 'رابط الصورة غير صحيح. / Invalid image address.');
    return out;
}

async function uniqueSlug(base, exceptId) {
    let slug = base || `article-${Date.now().toString(36)}`;
    for (let i = 2; await Article.exists({ slug, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }); i += 1) slug = `${base}-${i}`;
    return slug;
}

exports.adminList = async (req, res) => {
    const filter = {};
    if (['draft', 'published'].includes(req.query.status)) filter.status = req.query.status;
    if (req.query.q) {
        const rx = new RegExp(String(req.query.q).trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ titleAr: rx }, { titleEn: rx }];
    }
    const items = await Article.find(filter).select('-bodyAr -bodyEn').sort({ featured: -1, publishedAt: -1, updatedAt: -1 }).limit(300).lean();
    res.json({ items });
};

exports.adminGet = async (req, res) => {
    const a = await Article.findById(req.params.id).lean();
    if (!a) throw new HttpError(404, 'Not found.');
    res.json({ item: a });
};

exports.create = async (req, res) => {
    const data = input(req.body || {});
    if (!data.titleAr) throw new HttpError(400, 'العنوان بالعربي مطلوب. / The Arabic title is required.', 'TITLE_REQUIRED');
    data.slug = await uniqueSlug(data.slug || slugOf(data.titleEn) || slugOf(data.titleAr));
    if (data.status === 'published' && !data.publishedAt) data.publishedAt = new Date();
    const a = await Article.create({ ...data, createdBy: req.user.id, updatedBy: req.user.id });
    await audit.record(req, { action: 'article.created', resource: 'website', resourceId: a._id, summary: a.titleAr });
    res.status(201).json({ item: a });
};

exports.update = async (req, res) => {
    const a = await Article.findById(req.params.id);
    if (!a) throw new HttpError(404, 'Not found.');
    const data = input(req.body || {});
    if (data.titleAr === '') throw new HttpError(400, 'العنوان بالعربي مطلوب. / The Arabic title is required.', 'TITLE_REQUIRED');
    if (data.slug !== undefined) data.slug = await uniqueSlug(data.slug || slugOf(a.titleEn) || slugOf(a.titleAr), a._id);
    const before = a.toObject();
    a.set(data);
    // the first time it is published it takes today's date (unless one was written)
    if (a.status === 'published' && !a.publishedAt) a.publishedAt = new Date();
    a.updatedBy = req.user.id;
    await a.save();
    await audit.record(req, { action: 'article.updated', resource: 'website', resourceId: a._id, summary: a.titleAr, changes: audit.diff(before, a.toObject(), Object.keys(data).filter((k) => !/^body/.test(k))) });
    res.json({ item: a });
};

exports.remove = async (req, res) => {
    const a = await Article.findById(req.params.id);
    if (!a) throw new HttpError(404, 'Not found.');
    await Article.deleteOne({ _id: a._id });
    await audit.record(req, { action: 'article.deleted', resource: 'website', resourceId: a._id, summary: a.titleAr });
    res.json({ ok: true });
};

exports._slugOf = slugOf;
exports._valid = (id) => mongoose.Types.ObjectId.isValid(id);
