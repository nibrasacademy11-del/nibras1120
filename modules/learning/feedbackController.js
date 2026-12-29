// Lecture ratings and the modules' "test yourself" quizzes (1 Dec 2026).
// Customers rate a lecture they entered (stars 1–5 shown as a percentage, and a note), and take a
// module's short quiz as often as they like. Neither counts toward attendance, progress or certificates.

const mongoose = require('mongoose');
const Lecture = require('../../models/Lecture');
const LectureAttendance = require('../../models/LectureAttendance');
const LectureRating = require('../../models/LectureRating');
const ProgramModule = require('../../models/ProgramModule');
const QuizAttempt = require('../../models/QuizAttempt');
const Enrollment = require('../../models/Enrollment');
const Customer = require('../../models/Customer');
const audit = require('../../lib/audit');
const { HttpError } = require('../../lib/http');
const groups = require('./groups');
const progress = require('./progress');

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const pct = (score) => Math.round((Number(score) / 5) * 100);
const avg = (list) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null);

// ---- quiz rules, pure so they can be tested ----
const LIMITS = { questions: 30, minOptions: 2, maxOptions: 6 };

function cleanQuestions(input) {
    if (!Array.isArray(input)) throw new HttpError(400, 'الأسئلة غير صحيحة. / Invalid questions.', 'INVALID_QUIZ');
    if (input.length > LIMITS.questions) throw new HttpError(400, `أقصى عدد ${LIMITS.questions} سؤال. / At most ${LIMITS.questions} questions.`, 'INVALID_QUIZ');
    return input.map((x, i) => {
        const q = str(x && x.q, 500);
        const options = (Array.isArray(x && x.options) ? x.options : []).map((o) => str(o, 200)).filter(Boolean);
        const answer = Number(x && x.answer);
        const n = i + 1;
        if (!q) throw new HttpError(400, `السؤال ${n} فاضي. / Question ${n} is empty.`, 'INVALID_QUIZ');
        if (options.length < LIMITS.minOptions || options.length > LIMITS.maxOptions) {
            throw new HttpError(400, `السؤال ${n}: من ${LIMITS.minOptions} لـ ${LIMITS.maxOptions} اختيارات. / Question ${n}: ${LIMITS.minOptions} to ${LIMITS.maxOptions} choices.`, 'INVALID_QUIZ');
        }
        if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) {
            throw new HttpError(400, `السؤال ${n}: اختار الإجابة الصحيحة. / Question ${n}: choose the right answer.`, 'INVALID_QUIZ');
        }
        return { q, options, answer };
    });
}

function grade(questions, answers) {
    const given = Array.isArray(answers) ? answers : [];
    const picked = questions.map((_, i) => (Number.isInteger(Number(given[i])) && given[i] !== null && given[i] !== '' ? Number(given[i]) : -1));
    const correct = questions.reduce((n, q, i) => n + (picked[i] === q.answer ? 1 : 0), 0);
    const total = questions.length;
    return { picked, correct, total, percent: total ? Math.round((correct / total) * 100) : 0 };
}

// ---- the customer ----

// The customer's files with an active enrollment in this program, or a 404
async function enrolledFiles(userId, programId) {
    const files = await groups.customerIdsOfUser(userId);
    const enrolled = await Enrollment.find({ customer: { $in: files }, program: programId, status: { $in: progress.ACTIVE } }).select('customer').lean();
    if (!enrolled.length) throw new HttpError(404, 'Not found.');
    return [...new Set(enrolled.map((e) => String(e.customer)))];
}

exports.rateLecture = async (req, res) => {
    const l = await Lecture.findById(req.params.id).select('program module status').lean();
    if (!l || l.status === 'cancelled') throw new HttpError(404, 'Not found.');
    const files = await groups.customerIdsOfUser(req.user.id);
    // only a lecture they entered (live, a recording, or marked present)
    const seat = await LectureAttendance.findOne({ lecture: l._id, customer: { $in: files }, $or: [{ enteredAt: { $ne: null } }, { present: true }] }).select('customer').lean();
    if (!seat) throw new HttpError(409, 'قيّم المحاضرة بعد ما تحضرها. / Rate the lecture after you attend it.', 'NOT_ATTENDED');
    const score = Math.round(Number(req.body.score));
    if (!(score >= 1 && score <= 5)) throw new HttpError(400, 'اختار من نجمة لـ 5 نجوم. / Choose 1 to 5 stars.', 'INVALID_SCORE');
    const comment = str(req.body.comment, 1000);
    const r = await LectureRating.findOneAndUpdate(
        { lecture: l._id, customer: seat.customer },
        { $set: { score, comment, program: l.program, module: l.module || null } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    // a low mark reaches whoever can do something about it; the rest is on the program's page
    if (r.score <= 3) {
        const [c, lec] = await Promise.all([require('../../models/Customer').findById(seat.customer).select('nameAr owner team').lean(), Lecture.findById(l._id).select('titleAr').lean()]);
        await require('../crm/service').tell(null, c, { type: 'rating', titleAr: `تقييم ${r.score} من 5 لمحاضرة: ${lec.titleAr}`, titleEn: `A lecture was rated ${r.score} of 5: ${lec.titleAr}`, bodyAr: [c && c.nameAr, comment].filter(Boolean).join(' · '), link: `/customers/${seat.customer}` });
    }
    res.json({ rating: { score: r.score, percent: pct(r.score), comment: r.comment, at: r.updatedAt } });
};

exports.myQuiz = async (req, res) => {
    const m = await ProgramModule.findById(req.params.id).select('program titleAr titleEn quiz active').lean();
    const questions = (m && m.quiz && m.quiz.questions) || [];
    if (!m || !questions.length) throw new HttpError(404, 'Not found.');
    const files = await enrolledFiles(req.user.id, m.program);
    const attempts = await QuizAttempt.find({ module: m._id, customer: { $in: files } }).select('correct total percent createdAt').sort({ createdAt: -1 }).limit(20).lean();
    res.json({
        module: { _id: m._id, titleAr: m.titleAr, titleEn: m.titleEn },
        // the right answers stay on the server until the quiz is sent
        questions: questions.map((q) => ({ q: q.q, options: q.options })),
        best: attempts.length ? Math.max(...attempts.map((a) => a.percent)) : null,
        attempts: attempts.slice(0, 5)
    });
};

exports.takeQuiz = async (req, res) => {
    const m = await ProgramModule.findById(req.params.id).select('program quiz').lean();
    const questions = (m && m.quiz && m.quiz.questions) || [];
    if (!m || !questions.length) throw new HttpError(404, 'Not found.');
    const files = await enrolledFiles(req.user.id, m.program);
    const g = grade(questions, req.body.answers);
    await QuizAttempt.create({ module: m._id, program: m.program, customer: files[0], answers: g.picked, correct: g.correct, total: g.total, percent: g.percent });
    res.json({
        correct: g.correct, total: g.total, percent: g.percent,
        review: questions.map((q, i) => ({ q: q.q, options: q.options, answer: q.answer, picked: g.picked[i], right: g.picked[i] === q.answer }))
    });
};

// What the customer's lectures page shows: their rating of each lecture and each module's quiz
async function forCustomer(files, lectureIds, moduleIds) {
    const [ratings, mods, attempts] = await Promise.all([
        LectureRating.find({ customer: { $in: files }, lecture: { $in: lectureIds } }).select('lecture score comment').lean(),
        ProgramModule.find({ _id: { $in: moduleIds } }).select('quiz.questions').lean(),
        QuizAttempt.aggregate([
            { $match: { customer: { $in: files.map((f) => new mongoose.Types.ObjectId(String(f))) }, module: { $in: moduleIds.map((m) => new mongoose.Types.ObjectId(String(m))) } } },
            { $group: { _id: '$module', best: { $max: '$percent' }, tries: { $sum: 1 } } }
        ])
    ]);
    const best = Object.fromEntries(attempts.map((a) => [String(a._id), a]));
    return {
        ratingOf: Object.fromEntries(ratings.map((r) => [String(r.lecture), { score: r.score, percent: pct(r.score), comment: r.comment }])),
        quizOf: Object.fromEntries(mods.map((m) => {
            const n = ((m.quiz && m.quiz.questions) || []).length;
            const b = best[String(m._id)];
            return [String(m._id), n ? { questions: n, best: b ? b.best : null, tries: b ? b.tries : 0 } : null];
        }))
    };
}

// ---- staff ----

exports.getQuiz = async (req, res) => {
    const m = await ProgramModule.findById(req.params.id).select('program titleAr titleEn quiz').lean();
    if (!m) throw new HttpError(404, 'Not found.');
    const stats = await QuizAttempt.aggregate([
        { $match: { module: m._id } },
        { $group: { _id: '$customer', best: { $max: '$percent' }, tries: { $sum: 1 } } }
    ]);
    res.json({
        module: { _id: m._id, program: m.program, titleAr: m.titleAr, titleEn: m.titleEn },
        questions: (m.quiz && m.quiz.questions) || [],
        updatedAt: (m.quiz && m.quiz.updatedAt) || null,
        stats: { takers: stats.length, tries: stats.reduce((n, s) => n + s.tries, 0), average: avg(stats.map((s) => s.best)) }
    });
};

exports.saveQuiz = async (req, res) => {
    const m = await ProgramModule.findById(req.params.id);
    if (!m) throw new HttpError(404, 'Not found.');
    const questions = cleanQuestions(req.body.questions);
    m.quiz = { questions, updatedAt: new Date() };
    await m.save();
    await audit.record(req, { action: 'module.quiz_saved', resource: 'programs', resourceId: m._id, summary: `${m.titleAr}: ${questions.length} questions` });
    res.json({ questions: m.quiz.questions, updatedAt: m.quiz.updatedAt });
};

// Every rating of one lecture, newest first, with the average
exports.lectureRatings = async (req, res) => {
    const l = await Lecture.findById(req.params.id).select('titleAr titleEn program module startsAt').lean();
    if (!l) throw new HttpError(404, 'Not found.');
    const items = await LectureRating.find({ lecture: l._id }).sort({ updatedAt: -1 }).limit(500).lean();
    const people = await Customer.find({ _id: { $in: items.map((r) => r.customer) } }).select('customerNo nameAr nameEn').lean();
    const who = Object.fromEntries(people.map((c) => [String(c._id), c]));
    const average = avg(items.map((r) => r.score));
    res.json({
        lecture: l,
        count: items.length,
        average,
        percent: average === null ? null : pct(average),
        items: items.map((r) => ({ _id: r._id, score: r.score, percent: pct(r.score), comment: r.comment, at: r.updatedAt, customer: who[String(r.customer)] || null }))
    });
};

// A program's lectures with their average rating (for the programs page)
exports.programRatings = async (req, res) => {
    const programId = new mongoose.Types.ObjectId(String(req.params.id));
    const rows = await LectureRating.aggregate([
        { $match: { program: programId } },
        { $group: { _id: '$lecture', average: { $avg: '$score' }, count: { $sum: 1 }, notes: { $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$comment', ''] } }, 0] }, 1, 0] } } } }
    ]);
    const lectures = await Lecture.find({ _id: { $in: rows.map((r) => r._id) } }).select('titleAr titleEn startsAt module').sort({ startsAt: 1 }).lean();
    const of = Object.fromEntries(rows.map((r) => [String(r._id), r]));
    res.json({
        items: lectures.map((l) => {
            const r = of[String(l._id)];
            const a = Math.round(r.average * 10) / 10;
            return { lecture: l, average: a, percent: pct(a), count: r.count, notes: r.notes };
        })
    });
};

exports._cleanQuestions = cleanQuestions;
exports._grade = grade;
exports.forCustomer = forCustomer;
