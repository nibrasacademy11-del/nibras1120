const mongoose = require('mongoose');
const Inquiry = require('../models/Inquiry');
const Course = require('../models/Course');
const { isMailConfigured, createTransporter } = require('../config/mailer');
const intake = require('../modules/crm/intake');

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clean = (value, maxLength) => (typeof value === 'string' ? value.trim().slice(0, maxLength) : '');
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ENROLLMENT_TYPE = 'طلب تسجيل';
const APPLICATION_TYPE = 'استمارة تسجيل';
const STATUSES = ['New', 'In Progress', 'Replied', 'Closed'];
// Each program carries its own currency (US$, SAR, EGP...): the order shows each price in it
const currencyOf = (c) => { const v = String(c || 'USD').trim().toUpperCase(); return v === 'US$' || v === '$' ? 'USD' : v; };
const money = (amount, currency = 'USD') => `${Number(amount).toFixed(2)} ${currencyOf(currency) === 'USD' ? 'US$' : currencyOf(currency)}`;

// Name, phone and message are required everywhere; the email is optional but must be valid
function readContact(body) {
    const contact = {
        name: clean(body.name, 120),
        email: clean(body.email, 160).toLowerCase(),
        phone: clean(body.phone, 30),
        country: require('../lib/countries').countryName(clean(body.country, 80))
    };
    if (!contact.name || !contact.phone) return { error: 'الاسم ورقم الجوال حقول مطلوبة.' };
    // the input rules (21 Nov 2026): the mobile is digits, the name is letters
    const rules = require('../assets/js/input-rules');
    const phone = rules.check('phone', contact.phone);
    if (!phone.ok) return { error: phone.message.ar };
    contact.phone = phone.value;
    if (/[0-9٠-٩]/.test(contact.name)) return { error: 'الاسم حروف بس من غير أرقام.' };
    if (contact.email && !EMAIL_PATTERN.test(contact.email)) return { error: 'صيغة البريد الإلكتروني غير صحيحة.' };
    return { contact };
}

// Mail failures are logged but never fail the request: the inquiry is already saved
async function notifyAdmin(inquiry) {
    if (!isMailConfigured()) return;
    try {
        await createTransporter().sendMail({
            from: `"Nibras Contact Form" <${process.env.EMAIL_USER}>`,
            to: process.env.ADMIN_EMAIL || 'info@nibras-ac.com',
            subject: `${inquiry.inquiryType}: ${inquiry.subject}`,
            text: `رسالة جديدة عبر موقع أكاديمية نبراس:

الاسم: ${inquiry.name}
الجوال: ${inquiry.phone}
البريد: ${inquiry.email || 'غير مدخل'}
النوع: ${inquiry.inquiryType}
البرنامج/الخدمة: ${inquiry.programOrService || 'غير محدد'}

${inquiry.message}`,
            replyTo: inquiry.email || undefined
        });
    } catch (err) {
        console.error('Email transporter notice:', err.message);
    }
}

// What happens to every request once it is saved: it joins the sender's customer file or opens a new
// one, carries the advertisement they came from, goes to the employee whose link they used, and when
// the customer is with nobody, those who hand customers out are told.
async function file(req, inquiry, { code } = {}) {
    const ad = await intake.safely(() => require('../lib/adSource').read(req), 'ad');
    if (ad) {
        inquiry.ad = ad;
        await intake.safely(() => Inquiry.updateOne({ _id: inquiry._id }, { $set: { ad } }), 'ad');
    }
    const filed = await intake.safely(() => intake.ingestInquiry(inquiry, { ad }), 'inquiry');
    if (filed && filed.customer) await intake.safely(() => require('../lib/referral').apply(req, filed.customer, { code }), 'referral');
    await intake.safely(() => require('../modules/crm/orders').announce(inquiry._id), 'announce');
}

exports.createInquiry = async (req, res) => {
    try {
        const { contact, error } = readContact(req.body);
        const message = clean(req.body.message, 4000);
        if (error || !message) {
            return res.status(400).json({ message: error || 'الاسم ورقم الجوال والرسالة حقول مطلوبة.' });
        }
        const inquiryType = clean(req.body.inquiryType, 80);

        const inquiry = await Inquiry.create({
            ...contact,
            inquiryType: inquiryType || 'استفسار عام',
            programOrService: clean(req.body.programOrService, 200),
            subject: clean(req.body.subject, 200) || (inquiryType ? `استفسار: ${inquiryType}` : 'استفسار من الموقع'),
            message,
            status: 'New'
        });
        await notifyAdmin(inquiry);
        // The message joins the sender's customer file, or opens a new lead
        await file(req, inquiry);

        res.status(201).json({ message: 'تم إرسال رسالتك بنجاح! سنتواصل معك قريباً.' });
    } catch (error) {
        console.error('Critical Inquiry error:', error);
        res.status(500).json({ message: 'حدث خطأ في السيرفر أثناء إرسال الرسالة.' });
    }
};

// The registration form (23 Dec 2026): the general one on the website, and every employee's own
// (/r/<code>/form). It opens a customer file with the whole of what was written, or joins the file
// with the same mobile and fills only what is empty there.
exports.createApplication = async (req, res) => {
    const body = req.body || {};
    const isEN = body.lang === 'en';
    const say = (ar, en) => (isEN ? en : ar);
    const done = () => res.status(201).json({ message: say('تم تلقي طلبك، وسيتم التواصل معك في أقرب وقت من خدمة العملاء.', 'We have received your request. Customer service will contact you as soon as possible.') });
    try {
        if (clean(body.website, 200)) return done();   // a box people never see: only robots fill it
        const rules = require('../assets/js/input-rules');
        const f = {};
        for (const [key, label] of [['nameAr', ['الاسم بالعربي', 'the name in Arabic']], ['nameEn', ['الاسم بالإنجليزي', 'the name in English']], ['email', ['البريد الإلكتروني', 'the email']], ['phone', ['رقم الجوال', 'the mobile number']]]) {
            const r = rules.check(key, clean(body[key], key === 'phone' ? 30 : 160));
            if (!r.value) return res.status(400).json({ message: say(`اكتب ${label[0]}.`, `Write ${label[1]}.`), field: key });
            if (!r.ok) return res.status(400).json({ message: say(r.message.ar, r.message.en), field: key });
            f[key] = r.value;
        }
        for (const key of ['nameAr', 'nameEn']) {
            if (f[key].split(' ').length < 3) return res.status(400).json({ message: say('اكتب الاسم كاملاً كما في جواز السفر.', 'Write the full name as in the passport.'), field: key });
        }
        for (const [key, max, ar, en] of [['nationality', 80, 'الجنسية', 'the nationality'], ['job', 120, 'الوظيفة', 'the job'], ['address', 400, 'العنوان', 'the address']]) {
            f[key] = clean(body[key], max);
            if (!f[key]) return res.status(400).json({ message: say(`اكتب ${ar}.`, `Write ${en}.`), field: key });
        }
        // The program by its id, so its name comes from the database; or "not decided yet"
        let course = null;
        if (body.courseId !== 'undecided') {
            course = mongoose.Types.ObjectId.isValid(String(body.courseId || '')) ? await Course.findOne({ _id: String(body.courseId), status: { $ne: 'hidden' } }) : null;
            if (!course) return res.status(400).json({ message: say('اختر التخصص.', 'Choose the program.'), field: 'courseId' });
        }
        const program = course ? course.titleAr : 'لم يحدد التخصص بعد';
        const message = [
            `الاسم بالعربي: ${f.nameAr}`, `الاسم بالإنجليزي: ${f.nameEn}`, `البريد الإلكتروني: ${f.email}`, `التخصص: ${program}`,
            `رقم الجوال: ${f.phone}`, `الجنسية: ${f.nationality}`, `الوظيفة: ${f.job}`, `العنوان: ${f.address}`
        ].join('\n');
        const inquiry = await Inquiry.create({
            name: f.nameAr, email: f.email, phone: f.phone,
            inquiryType: APPLICATION_TYPE, programOrService: program.slice(0, 200), subject: program.slice(0, 200), message,
            application: { nameEn: f.nameEn, nationality: f.nationality, job: f.job, address: f.address, course: course ? course._id : null },
            status: 'New'
        });
        await file(req, inquiry, { code: clean(body.ref, 16) });
        await notifyAdmin(inquiry);
        done();
    } catch (error) {
        console.error('Application form error:', error);
        res.status(500).json({ message: say('تعذر حفظ بياناتك. يرجى المحاولة مرة أخرى.', 'Could not save your details. Please try again.') });
    }
};

// Checkout sends program ids only. Titles, prices and the total come from the database,
// so an edited cart in the browser cannot change what the order says.
// An order of the same person for exactly the same programs, at the same prices, in the last day, that
// nobody has closed or paid. The name counts too: a parent may register two children with one mobile.
async function sameOrder(contact, items) {
    const norm = (v) => String(v || '').replace(/\s+/g, ' ').trim();
    const recent = await Inquiry.find({
        phone: contact.phone, email: contact.email, inquiryType: ENROLLMENT_TYPE, status: { $in: ['New', 'In Progress'] },
        'paidOnline.at': null, createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    }).select('name items').sort({ createdAt: -1 }).limit(10).lean();
    const keyOf = (list) => list.map((i) => `${i.course}|${i.certificate || ''}|${i.finalPrice}|${i.currency}`).sort().join(',');
    return recent.find((i) => norm(i.name) === norm(contact.name) && keyOf(i.items || []) === keyOf(items)) || null;
}

exports.createEnrollment = async (req, res) => {
    const isEN = req.body.lang === 'en';
    try {
        const { contact, error } = readContact(req.body);
        if (error) return res.status(400).json({ message: error });

        const ids = [...new Set((Array.isArray(req.body.courseIds) ? req.body.courseIds : []).map(String))]
            .filter((id) => mongoose.Types.ObjectId.isValid(id))
            .slice(0, 20);
        if (!ids.length) {
            return res.status(400).json({ message: isEN ? 'Your cart is empty.' : 'السلة فارغة.' });
        }

        const courses = await Course.find({ _id: { $in: ids }, status: 'available' });
        if (courses.length !== ids.length) {
            return res.status(409).json({
                message: isEN
                    ? 'Some programs in your cart are no longer available. Please review your cart.'
                    : 'بعض البرامج في السلة لم تعد متاحة. يرجى مراجعة السلة.',
                available: courses.map((c) => String(c._id))
            });
        }

        // Courses with two prices: the ones the customer wants with the PDF certificate only
        const pdfIds = new Set((Array.isArray(req.body.pdfIds) ? req.body.pdfIds : []).map(String));
        const items = courses.map((c) => {
            const certificate = !(c.pdfPrice > 0) ? '' : pdfIds.has(String(c._id)) ? 'pdf' : 'delivery';
            const pdf = certificate === 'pdf';
            const kind = !certificate ? '' : pdf ? (isEN ? ' (PDF certificate only)' : ' (شهادة PDF فقط)') : (isEN ? ' (certificate delivered)' : ' (الشهادة توصيل للمنزل)');
            return {
                course: c._id,
                title: ((isEN && c.titleEn) || c.titleAr) + kind,
                price: pdf ? c.pdfPrice : c.price,
                finalPrice: pdf ? c.finalPdfPrice : c.finalPrice,
                certificate,
                currency: currencyOf(c.currency)
            };
        });
        // One total per currency: programs priced in different currencies are never added together
        const byCurrency = new Map();
        for (const item of items) byCurrency.set(item.currency, Math.round(((byCurrency.get(item.currency) || 0) + item.finalPrice) * 100) / 100);
        const totals = [...byCurrency].map(([currency, amount]) => ({ currency, amount }));
        const total = totals.length === 1 ? totals[0].amount : 0;
        const totalText = totals.map((x) => money(x.amount, x.currency)).join(' + ');
        const lines = items.map((item, i) => `${i + 1}- ${item.title} (${money(item.finalPrice, item.currency)})`).join('\n');
        // Paying online (28 Dec 2026): only while a gateway is on, and for one currency
        const canPayOnline = totals.length === 1 && total > 0 && require('../modules/pay/onlinePayments').options().on;
        const paymentMethod = req.body.paymentMethod === 'bank' ? 'bank' : req.body.paymentMethod === 'online' && canPayOnline ? 'online' : 'service';
        const payLine = paymentMethod === 'bank' ? (isEN ? '\n\n*Payment:* bank transfer' : '\n\n*طريقة الدفع:* تحويل بنكي')
            : paymentMethod === 'online' ? (isEN ? '\n\n*Payment:* online' : '\n\n*طريقة الدفع:* الدفع الإلكتروني') : '';
        const message = (isEN
            ? `New enrollment request:\n\n*Trainee details:*\n- Name: ${contact.name}\n- Email: ${contact.email || '-'}\n- Phone: ${contact.phone}\n- Country: ${contact.country || '-'}\n\n*Selected programs:*\n${lines}\n\n*Total: ${totalText}*`
            : `طلب اشتراك جديد من الأكاديمية:\n\n*بيانات المتدرب:*\n- الاسم: ${contact.name}\n- البريد: ${contact.email || '-'}\n- الهاتف: ${contact.phone}\n- الدولة: ${contact.country || '-'}\n\n*البرامج المختارة:*\n${lines}\n\n*الإجمالي الكلي: ${totalText}*`) + payLine;

        const answer = (id) => ({
            message: isEN ? 'Request saved.' : 'تم حفظ طلبك.', whatsappText: message, total, totals,
            receiptToken: require('../modules/finance/receiptController').tokenFor(id),
            ...(canPayOnline ? { payToken: require('../modules/pay/payController').tokenFor(id) } : {})
        });
        // The same person sending the same order again (a double press, going back, another way to pay):
        // it stays one order, and the team is not told twice
        const same = await sameOrder(contact, items);
        if (same) {
            await Inquiry.updateOne({ _id: same._id }, { $set: { paymentMethod, message } });
            return res.status(200).json(answer(same._id));
        }

        const inquiry = await Inquiry.create({
            ...contact,
            inquiryType: ENROLLMENT_TYPE,
            programOrService: items.map((item) => item.title).join('، ').slice(0, 200),
            subject: 'طلب تسجيل من صفحة الدفع',
            message,
            items,
            total,
            totals,
            paymentMethod,
            status: 'New'
        });
        await notifyAdmin(inquiry);
        // The message joins the sender's customer file, or opens a new lead
        await file(req, inquiry);

        res.status(201).json(answer(inquiry._id));
    } catch (error) {
        console.error('Enrollment error:', error);
        res.status(500).json({ message: isEN ? 'Could not save your request. Please try again.' : 'تعذر حفظ طلبك. يرجى المحاولة مرة أخرى.' });
    }
};

exports.getAllInquiries = async (req, res) => {
    try {
        const { status, type, search } = req.query;
        const query = {};
        if (STATUSES.includes(status)) query.status = status;
        if (type === 'enrollment') query.inquiryType = { $in: [ENROLLMENT_TYPE, APPLICATION_TYPE] };
        if (type === 'message') query.inquiryType = { $nin: [ENROLLMENT_TYPE, APPLICATION_TYPE] };
        if (search) {
            const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
            query.$or = [{ name: regex }, { phone: regex }, { email: regex }, { message: regex }];
        }
        const inquiries = await Inquiry.find(query).sort({ createdAt: -1 }).limit(1000);
        res.json({ inquiries });
    } catch (error) {
        res.status(500).json({ message: 'Server error.' });
    }
};

exports.updateInquiryStatus = async (req, res) => {
    try {
        const { status } = req.body;
        if (!STATUSES.includes(status)) return res.status(400).json({ message: 'Invalid status.' });
        const inquiry = await Inquiry.findByIdAndUpdate(req.params.id, { status }, { new: true });
        if (!inquiry) return res.status(404).json({ message: 'Inquiry not found.' });
        res.json({ message: 'Inquiry status updated successfully.', inquiry });
    } catch (error) {
        res.status(500).json({ message: 'Server error updating inquiry status.' });
    }
};

exports.deleteInquiry = async (req, res) => {
    try {
        // An order that was paid stays: it is what the payment was for
        const inquiry = await Inquiry.findById(req.params.id);
        if (!inquiry) return res.status(404).json({ message: 'Inquiry not found.' });
        const online = require('../modules/pay/onlinePayments');
        const taken = await require('../models/OnlinePayment').exists({ inquiry: inquiry._id, status: { $in: online.TAKEN } });
        if (taken || (inquiry.paidOnline && inquiry.paidOnline.at)) {
            return res.status(409).json({ message: 'الطلب ده مدفوع، ومينفعش يتمسح. / This order is paid and cannot be deleted.', code: 'PAID' });
        }
        await Inquiry.deleteOne({ _id: inquiry._id });
        res.json({ message: 'Inquiry deleted successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Server error while deleting inquiry.' });
    }
};
