const SiteSettings = require('../models/SiteSettings');
const Testimonial = require('../models/Testimonial');
const Media = require('../models/Media');
const Course = require('../models/Course');
const defaults = require('../assets/js/site-content');
const sizes = require('../lib/mediaSizes');

const MEDIA_URL = /^\/api\/media\/[0-9a-f]{24}$/;
const ICON = /^fa-[a-z0-9-]{1,40}$/;

const str = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const image = (value) => (typeof value === 'string' && MEDIA_URL.test(value) ? value : '');
const points = (value) => (Array.isArray(value) ? value : String(value || '').split('\n'))
    .map((p) => str(p, 200)).filter(Boolean).slice(0, 8);

// Reading never writes: until the admin saves something, an unsaved default document stands in
async function getSettings() {
    return (await SiteSettings.findOne()) || new SiteSettings();
}

// Sections with a fixed set of cards keep their keys; the admin edits the cards, not the set
function mergeByKey(defaultList, saved) {
    const byKey = new Map((saved || []).map((item) => [item.key, item]));
    return defaultList.map((item) => {
        const stored = byKey.get(item.key) || {};
        const merged = { ...item };
        for (const [field, value] of Object.entries(stored)) {
            if (field === 'image' || (value !== '' && value !== undefined && !(Array.isArray(value) && !value.length))) {
                merged[field] = value;
            }
        }
        return merged;
    });
}

function siteContent(settings) {
    const heroes = {};
    for (const page of defaults.heroPages) heroes[page.key] = (settings.heroes && settings.heroes.get(page.key)) || '';
    return {
        heroes,
        pathways: mergeByKey(defaults.pathways, settings.pathways),
        stats: settings.stats || defaults.stats,
        guideCards: mergeByKey(defaults.guideCards, settings.guideCards),
        serviceCards: mergeByKey(defaults.serviceCards, settings.serviceCards),
        links: settings.links || defaults.links,
        platforms: defaults.platforms,
        // the app's page in each store, once it is published (server settings)
        stores: { ios: process.env.APP_STORE_URL || '', android: process.env.PLAY_STORE_URL || '' },
        app: require('../lib/appFile').info(),
        masterCompare: settings.masterCompare || { ...defaults.masterCompare, visible: true }
    };
}

// Each section accepts only its own fields, with lengths capped and images limited to our uploads
// a link the footer may open: the web, email or phone only
function linkUrl(v) {
    const s = str(v, 400);
    if (/^https?:\/\/[^\s]+$/i.test(s) || /^mailto:[^\s@]+@[^\s@]+$/i.test(s) || /^tel:\+?[\d\s-]{5,20}$/i.test(s)) return s;
    return '';
}
const compareText = (item, k, max = 240) => str(item && item[k], max);

const SECTIONS = {
    links: (input) => (Array.isArray(input) ? input : []).slice(0, defaults.limits.links).map((item) => ({
        platform: defaults.platforms.some((p) => p.key === (item && item.platform)) ? item.platform : 'website',
        url: linkUrl(item && item.url),
        label: str(item && item.label, 60)
    })).filter((item) => item.url),
    masterCompare: (input) => {
        const i = input || {};
        const out = {};
        for (const k of ['titleAr', 'titleEn', 'professionalAr', 'professionalEn', 'academicAr', 'academicEn', 'ctaAr', 'ctaEn']) out[k] = compareText(i, k, 120);
        for (const k of ['introAr', 'introEn', 'noteAr', 'noteEn']) out[k] = compareText(i, k, 600);
        out.rows = (Array.isArray(i.rows) ? i.rows : []).slice(0, defaults.limits.compareRows).map((r) => ({
            aspectAr: compareText(r, 'aspectAr', 80), aspectEn: compareText(r, 'aspectEn', 80),
            professionalAr: compareText(r, 'professionalAr'), professionalEn: compareText(r, 'professionalEn'),
            academicAr: compareText(r, 'academicAr'), academicEn: compareText(r, 'academicEn')
        })).filter((r) => r.aspectAr);
        out.visible = i.visible !== false;
        return out;
    },
    heroes(input) {
        const out = new Map();
        for (const page of defaults.heroPages) {
            const url = image(input && input[page.key]);
            if (url) out.set(page.key, url);
        }
        return out;
    },
    pathways: (input) => defaults.pathways.map(({ key }) => {
        const item = (input || []).find((p) => p && p.key === key) || {};
        return {
            key, image: image(item.image),
            titleAr: str(item.titleAr, 80), titleEn: str(item.titleEn, 80),
            taglineAr: str(item.taglineAr, 120), taglineEn: str(item.taglineEn, 120),
            descAr: str(item.descAr, 400), descEn: str(item.descEn, 400)
        };
    }),
    stats: (input) => (Array.isArray(input) ? input : []).slice(0, defaults.limits.stats).map((item) => ({
        value: Math.max(0, Math.min(Math.round(Number(item.value) || 0), 10000000)),
        suffix: str(item.suffix, 4),
        icon: ICON.test(item.icon) ? item.icon : 'fa-star',
        labelAr: str(item.labelAr, 60),
        labelEn: str(item.labelEn, 60)
    })).filter((item) => item.labelAr),
    guideCards: (input) => defaults.guideCards.map(({ key }) => {
        const item = (input || []).find((c) => c && c.key === key) || {};
        return {
            key, image: image(item.image),
            titleAr: str(item.titleAr, 100), titleEn: str(item.titleEn, 100),
            textAr: str(item.textAr, 300), textEn: str(item.textEn, 300),
            linkAr: str(item.linkAr, 40), linkEn: str(item.linkEn, 40)
        };
    }),
    serviceCards: (input) => defaults.serviceCards.map(({ key }) => {
        const item = (input || []).find((c) => c && c.key === key) || {};
        return {
            key, image: image(item.image),
            titleAr: str(item.titleAr, 100), titleEn: str(item.titleEn, 100),
            subtitleAr: str(item.subtitleAr, 120), subtitleEn: str(item.subtitleEn, 120),
            textAr: str(item.textAr, 400), textEn: str(item.textEn, 400),
            pointsAr: points(item.pointsAr), pointsEn: points(item.pointsEn),
            linkAr: str(item.linkAr, 40), linkEn: str(item.linkEn, 40)
        };
    })
};

function publicTestimonial(t) {
    return { id: t._id, nameAr: t.nameAr, nameEn: t.nameEn, roleAr: t.roleAr, roleEn: t.roleEn, quoteAr: t.quoteAr, quoteEn: t.quoteEn, image: t.image };
}

// One request gives a page everything the admin controls. The CDN keeps it for 30 seconds.
// The saved content for pages filled on the server
exports.content = async () => siteContent(await getSettings());

exports.getSite = async (req, res) => {
    try {
        const [settings, testimonials] = await Promise.all([
            getSettings(),
            Testimonial.find({ visible: true }).sort({ order: 1, createdAt: -1 }).limit(defaults.limits.testimonials)
        ]);
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=120');
        res.json({ ...siteContent(settings), testimonials: testimonials.map(publicTestimonial) });
    } catch (error) {
        console.error('Site content error:', error);
        res.status(500).json({ message: 'Could not load site content.' });
    }
};

exports.getAdminSite = async (req, res) => {
    try {
        const settings = await getSettings();
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ...siteContent(settings), heroPages: defaults.heroPages });
    } catch (error) {
        res.status(500).json({ message: 'Could not load site content.' });
    }
};

exports.updateSection = async (req, res) => {
    const clean = SECTIONS[req.params.section];
    if (!clean) return res.status(404).json({ message: 'Not found.' });
    try {
        const settings = await getSettings();
        settings.set(req.params.section, clean(req.body.value));
        await settings.save();
        res.json({ message: 'تم الحفظ.', ...siteContent(settings) });
    } catch (error) {
        console.error('Site section save error:', error);
        res.status(500).json({ message: 'تعذر حفظ التعديلات.' });
    }
};

// --- Testimonials ---
function readTestimonial(body) {
    return {
        nameAr: str(body.nameAr, 120), nameEn: str(body.nameEn, 120),
        roleAr: str(body.roleAr, 160), roleEn: str(body.roleEn, 160),
        quoteAr: str(body.quoteAr, 1200), quoteEn: str(body.quoteEn, 1200),
        image: image(body.image),
        order: Math.round(Number(body.order) || 0),
        visible: body.visible !== false
    };
}

exports.listTestimonials = async (req, res) => {
    try {
        res.json({ testimonials: await Testimonial.find().sort({ order: 1, createdAt: -1 }) });
    } catch (error) {
        res.status(500).json({ message: 'Server error.' });
    }
};

exports.createTestimonial = async (req, res) => {
    try {
        const data = readTestimonial(req.body);
        if (!data.nameAr || !data.quoteAr) return res.status(400).json({ message: 'الاسم ونص الرأي بالعربي مطلوبان.' });
        res.status(201).json({ testimonial: await Testimonial.create(data) });
    } catch (error) {
        res.status(500).json({ message: 'تعذر حفظ الرأي.' });
    }
};

exports.updateTestimonial = async (req, res) => {
    try {
        const data = readTestimonial(req.body);
        if (!data.nameAr || !data.quoteAr) return res.status(400).json({ message: 'الاسم ونص الرأي بالعربي مطلوبان.' });
        const testimonial = await Testimonial.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
        if (!testimonial) return res.status(404).json({ message: 'Not found.' });
        res.json({ testimonial });
    } catch (error) {
        res.status(500).json({ message: 'تعذر حفظ الرأي.' });
    }
};

exports.deleteTestimonial = async (req, res) => {
    try {
        const testimonial = await Testimonial.findByIdAndDelete(req.params.id);
        if (!testimonial) return res.status(404).json({ message: 'Not found.' });
        res.json({ message: 'تم الحذف.' });
    } catch (error) {
        res.status(500).json({ message: 'تعذر حذف الرأي.' });
    }
};

// --- Media ---
// The file must really be what it claims, judged by its first bytes: images, PDF brochures, MP4 video
function sniffMedia(buffer) {
    if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (buffer.length > 8 && buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    if (buffer.length > 6 && /^GIF8[79]a$/.test(buffer.toString('ascii', 0, 6))) return 'image/gif';
    if (buffer.length > 4 && buffer.toString('ascii', 0, 4) === '%PDF') return 'application/pdf';
    // an iPhone's HEIC and an AVIF picture start like a video and are not one: browsers cannot show them all
    if (buffer.length > 12 && buffer.toString('ascii', 4, 8) === 'ftyp') return /^(hei|hev|mif1|msf1|avi)/.test(buffer.toString('ascii', 8, 12)) ? null : 'video/mp4';
    return null;
}

// Uploads that nothing points to a week later (replaced or abandoned files) are removed. Every
// collection is searched for the file's address (programs, articles, pages, testimonials, anything),
// and nothing is removed if the search cannot finish. (9 Dec 2026: it used to look in three places
// only, so a picture used anywhere else, like an article cover, was deleted the next day.)
let sweeping = false;
async function sweepOrphanMedia() {
    if (sweeping) return;
    sweeping = true;
    try {
        const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const old = await Media.find({ createdAt: { $lt: cutoff } }).select('_id gridId').lean();
        if (!old.length) return;
        const db = require('mongoose').connection.db;
        const used = new Set();
        const skip = ['media', 'storedfiles', 'uploads.files', 'uploads.chunks', 'ratehits', 'sessions', 'loginattempts', 'auditlogs', 'errorlogs'];
        for (const { name } of await db.listCollections().toArray()) {
            if (skip.includes(name) || name.startsWith('system.')) continue;
            for await (const d of db.collection(name).find({}, { projection: { pdf_data: 0, data: 0 } })) {
                for (const m of JSON.stringify(d).matchAll(/\/api\/media\/([0-9a-f]{24})/g)) used.add(m[1]);
            }
        }
        const orphans = old.filter((m) => !used.has(String(m._id)));
        if (!orphans.length) return;
        const grid = require('../lib/gridStore');
        for (const m of orphans) {
            if (m.gridId) await grid.remove(m.gridId);
            await sizes.forget(m._id);
        }
        await Media.deleteMany({ _id: { $in: orphans.map((m) => m._id) } });
    } finally {
        sweeping = false;
    }
}

const cleanName = (n) => String(n || 'file').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 150);

// Kept exactly as uploaded: no resizing or recompression, at any size the upload limit allows.
// The pages show lighter copies made from it (lib/mediaSizes.js); two are made at once so the
// first visitor does not wait for them.
exports.uploadMedia = async (req, res) => {
    try {
        if (!req.file || !req.file.buffer) return res.status(400).json({ message: 'لم يتم اختيار ملف. / No file chosen.' });
        const mimetype = sniffMedia(req.file.buffer);
        if (!mimetype) return res.status(400).json({ message: 'الملف لازم يكون صورة (JPG أو PNG أو WebP أو GIF) أو PDF أو فيديو MP4. / The file must be an image, a PDF or an MP4 video.' });
        const grid = require('../lib/gridStore');
        const filename = cleanName(req.file.originalname);
        const gridId = await grid.save(req.file.buffer, { filename, contentType: mimetype, metadata: { kind: 'media' } });
        const media = await Media.create({ gridId, filename, mimetype, size: req.file.size });
        sweepOrphanMedia().catch((err) => console.error('Media sweep failed:', err.message));
        if (sizes.canResize(mimetype)) {
            const bytes = req.file.buffer;
            sizes.copy(media._id, 800, async () => bytes).then(() => sizes.copy(media._id, 480, async () => bytes)).catch(() => {});
        }
        res.status(201).json({ url: media.url(), mimetype, size: media.size, filename });
    } catch (error) {
        console.error('Media upload error:', error);
        res.status(500).json({ message: 'تعذر رفع الملف. / Could not upload the file.' });
    }
};

// The original's bytes, wherever they are kept
async function mediaBytes(media) {
    if (media.gridId) return require('../lib/gridStore').read(media.gridId);
    const d = await Media.findById(media._id).select('data').lean();
    return d && d.data ? Buffer.from(d.data.buffer || d.data) : null;
}

exports.getMedia = async (req, res) => {
    try {
        const media = await Media.findById(req.params.id).select('-data').lean();
        if (!media) return res.status(404).json({ message: 'Not found.' });
        // An id always names the same bytes, so browsers and the CDN may keep it for a year
        const cache = 'public, max-age=31536000, s-maxage=31536000, immutable';
        const width = sizes.widthFor(req.query.w);
        if (width && sizes.canResize(media.mimetype)) {
            res.setHeader('Vary', 'Accept');
            if (/image\/webp|image\/\*|\*\/\*/.test(req.headers.accept || '')) {
                const small = await sizes.copy(media._id, width, () => mediaBytes(media));
                if (small) {
                    res.setHeader('ETag', `"${media._id}-${width}"`);
                    res.setHeader('Cache-Control', cache);
                    return res.type('image/webp').send(small);
                }
            }
        }
        res.setHeader('ETag', `"${media._id}"`);
        if (media.filename && media.mimetype === 'application/pdf') res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(media.filename)}`);
        if (media.gridId) {
            const ok = await require('../lib/gridStore').stream(media.gridId, req, res, { contentType: media.mimetype, cache });
            if (!ok && !res.headersSent) res.status(404).json({ message: 'Not found.' });
            return;
        }
        const data = await mediaBytes(media);
        if (!data) return res.status(404).json({ message: 'Not found.' });
        res.setHeader('Content-Type', media.mimetype);
        res.setHeader('Content-Length', data.length);
        res.setHeader('Cache-Control', cache);
        res.send(data);
    } catch (error) {
        if (!res.headersSent) res.status(500).json({ message: 'Could not load the file.' });
    }
};
