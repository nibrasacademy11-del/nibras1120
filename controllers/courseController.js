const Course = require('../models/Course');
const mongoose = require('mongoose');
const P = require('../lib/permissions');
const specialties = require('../assets/js/specialties');
const { cleanText, cleanList } = require('../lib/cleanText');

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Only these fields can be written through the API
const EDITABLE_FIELDS = [
    'titleAr', 'titleEn', 'slug', 'type', 'specialty', 'descriptionAr', 'descriptionEn',
    'objectivesAr', 'objectivesEn', 'topicsAr', 'topicsEn', 'audienceAr', 'audienceEn',
    'outcomesAr', 'outcomesEn', 'duration', 'deliveryMethod', 'price', 'pdfPrice', 'priceNoteAr', 'priceNoteEn', 'discountPercent', 'currency', 'image',
    'status', 'featured', 'certificateType', 'seoTitleAr', 'seoTitleEn', 'seoDescriptionAr',
    'seoDescriptionEn', 'durationEn', 'deliveryMethodEn', 'certificateTypeEn'
];

// What the website shows of a program from the management system (5 Dec 2026): its modules (محاور)
// with their hours, and the groups a visitor can still join, with their dates and times. Edited in
// the staff portal (Programs page); the visitor sees the same thing.
async function publicPlan(course) {
    const ProgramModule = require('../models/ProgramModule');
    const Cohort = require('../models/Cohort');
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const [mods, groups] = await Promise.all([
        ProgramModule.find({ program: course._id, active: true, auto: { $ne: true } }).select('titleAr titleEn descriptionAr descriptionEn hours order').sort({ order: 1, createdAt: 1 }).lean(),
        Cohort.find({ program: course._id, status: { $in: ['planned', 'open', 'running'] }, $or: [{ startDate: null }, { startDate: { $gte: new Date(today.getTime() - 60 * 864e5) } }, { status: 'open' }] })
            .select('nameAr nameEn startDate endDate schedule delivery capacity status').sort({ startDate: 1 }).limit(6).lean()
    ]);
    let seats = {};
    if (groups.length) {
        const CohortMember = require('../models/CohortMember');
        const counts = await CohortMember.aggregate([{ $match: { cohort: { $in: groups.map((g) => g._id) }, status: 'active' } }, { $group: { _id: '$cohort', n: { $sum: 1 } } }]);
        seats = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
    }
    return {
        modules: mods.map((m) => ({ titleAr: m.titleAr, titleEn: m.titleEn, descriptionAr: m.descriptionAr, descriptionEn: m.descriptionEn, hours: m.hours || 0 })),
        groups: groups.map((g) => ({
            nameAr: g.nameAr, nameEn: g.nameEn, startDate: g.startDate, endDate: g.endDate, schedule: g.schedule, delivery: g.delivery, status: g.status,
            // only "full" or how many seats are left when there is a limit; never who joined
            seatsLeft: g.capacity ? Math.max(0, g.capacity - (seats[String(g._id)] || 0)) : null
        }))
    };
}
exports.publicPlan = publicPlan;

function pickEditable(body) {
    const data = {};
    for (const field of EDITABLE_FIELDS) {
        if (body[field] !== undefined) data[field] = Array.isArray(body[field]) ? cleanList(body[field]) : cleanText(body[field]);
    }
    return data;
}

function makeSlug(text) {
    return String(text)
        .toLowerCase()
        .replace(/[^ء-ي0-9a-zA-Z]+/g, '-')
        .replace(/^-|-$/g, '');
}

// The admin panel is Arabic, so failures are explained in Arabic
const FIELD_NAMES = {
    titleAr: 'اسم البرنامج', slug: 'رابط الصفحة', type: 'المسار', specialty: 'التخصص',
    price: 'السعر', pdfPrice: 'السعر بشهادة PDF', discountPercent: 'نسبة الخصم (من 0 إلى 90)', status: 'الحالة'
};

function saveError(res, error, fallback) {
    if (error.code === 11000) {
        return res.status(409).json({ message: 'يوجد برنامج آخر بنفس الاسم أو الرابط.' });
    }
    if (error.name === 'ValidationError' || error.name === 'CastError') {
        const fields = error.errors ? Object.keys(error.errors) : [error.path];
        const names = fields.map((f) => FIELD_NAMES[f] || f).join('، ');
        return res.status(400).json({ message: `راجع الحقول التالية: ${names}` });
    }
    console.error(fallback, error);
    res.status(500).json({ message: fallback });
}

const CARD_LEAVES_OUT = ['objectives', 'topics', 'audience', 'outcomes', 'seoTitle', 'seoDescription'].map((f) => `-${f}Ar -${f}En`).join(' ') + ' -content -description';

exports.getAllCourses = async (req, res) => {
    try {
        const { type, specialty, status, search, featured, ids, limit, page } = req.query;
        const isAdmin = !!req.user && P.isManagement(req.user.role);
        const query = {};

        // The cart and checkout ask for the programs they hold, to show current prices
        if (ids) {
            const list = String(ids).split(',').map((s) => s.trim()).filter((s) => mongoose.Types.ObjectId.isValid(s)).slice(0, 50);
            query._id = { $in: list };
        }

        if (type) {
            const t = String(type).toLowerCase().trim();
            if (t === 'masters' || t === 'master') {
                query.type = 'master';
            } else if (t === 'courses' || t === 'course') {
                query.type = 'course';
            } else if (t === 'diplomas' || t === 'diploma') {
                query.type = 'diploma';
            } else if (t === 'phd' || t === 'doctorate') {
                query.type = 'phd';
            } else {
                return res.json({ courses: [], total: 0, page: 1, totalPages: 0 });
            }
        }
        if (specialty) {
            const key = String(specialty).trim();
            const spec = specialties.byKey(specialties.some((s) => s.key === key) ? key : specialties.keyFor('', key));
            // Programs saved before specialtyKey existed are matched by name and title
            query.$and = [{
                $or: [
                    { specialtyKey: spec.key },
                    { specialty: spec.ar },
                    ...spec.match.map((term) => ({ titleAr: new RegExp(escapeRegex(term)) }))
                ]
            }];
        }

        // Hidden programs are visible to admins only
        if (status && (isAdmin || String(status) !== 'hidden')) {
            query.status = String(status);
        } else if (!isAdmin) {
            query.status = { $ne: 'hidden' };
        }

        if (featured === 'true') query.featured = true;

        if (search && String(search).trim()) {
            const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
            query.$or = [
                { titleAr: regex },
                { titleEn: regex },
                { title: regex },
                { specialty: regex },
                { descriptionAr: regex },
                { descriptionEn: regex }
            ];
        }

        const lim = Math.min(parseInt(limit, 10) || 100, 500);
        const p = Math.max(parseInt(page, 10) || 1, 1);
        const skip = (p - 1) * lim;

        const total = await Course.countDocuments(query);
        // view=card: what a card shows, without the long lists of the program's own page
        const courses = await Course.find(query)
            .select(req.query.view === 'card' ? CARD_LEAVES_OUT : '')
            .sort({ featured: -1, createdAt: -1 })
            .skip(skip)
            .limit(lim);
        // Programs saved before specialtyKey existed: told by their name, as the website's pages do, so the
        // phone app draws them under their own specialty. Nothing is written, and the admin sees what is saved.
        if (!isAdmin) for (const c of courses) if (!c.specialtyKey) c.specialtyKey = specialties.keyFor(c.titleAr, c.specialty);

        res.json({ courses, total, page: p, totalPages: Math.ceil(total / lim) });
    } catch (error) {
        console.error('Error in getAllCourses:', error);
        res.status(500).json({ message: 'Server error while fetching programs.' });
    }
};

exports.getCourseById = async (req, res) => {
    try {
        const identifier = req.params.id;
        let course = null;

        if (mongoose.Types.ObjectId.isValid(identifier)) {
            course = await Course.findById(identifier);
        }

        if (!course) {
            course = await Course.findOne({ slug: identifier });
        }

        const isAdmin = !!req.user && P.isManagement(req.user.role);
        if (!course || (course.status === 'hidden' && !isAdmin)) {
            return res.status(404).json({ message: 'Program not found.' });
        }
        res.json({ course, ...(await publicPlan(course)) });
    } catch (error) {
        res.status(500).json({ message: 'Server error.' });
    }
};

exports.createCourse = async (req, res) => {
    try {
        const data = pickEditable(req.body);
        if (!data.slug && data.titleAr) {
            data.slug = makeSlug(data.titleAr) || ('prog-' + Date.now());
        }
        const course = new Course(data);
        await course.save();
        res.status(201).json({ message: 'Program created successfully.', course });
    } catch (error) {
        saveError(res, error, 'تعذر إضافة البرنامج. حاول مرة أخرى.');
    }
};

exports.updateCourse = async (req, res) => {
    try {
        const course = await Course.findById(req.params.id);
        if (!course) return res.status(404).json({ message: 'Program not found.' });
        course.set(pickEditable(req.body));
        await course.save();
        res.json({ message: 'Program updated successfully.', course });
    } catch (error) {
        saveError(res, error, 'تعذر حفظ البرنامج. حاول مرة أخرى.');
    }
};

exports.deleteCourse = async (req, res) => {
    try {
        // A program with modules, enrollments, charges or certificates is part of people's records
        const id = req.params.id;
        const used = (await require('../models/Enrollment').exists({ program: id }))
            || (await require('../models/ProgramModule').exists({ program: id }))
            || (await require('../models/Certificate').exists({ program: id }));
        if (used) return res.status(409).json({ message: 'البرنامج مستخدم في تسجيلات أو محاور أو شهادات، فلا يمكن حذفه. غيّر حالته إلى «مخفي» بدلاً من الحذف.' });
        const course = await Course.findByIdAndDelete(id);
        if (!course) return res.status(404).json({ message: 'Program not found.' });
        res.json({ message: 'Program deleted successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'تعذر حذف البرنامج. حاول مرة أخرى.' });
    }
};
