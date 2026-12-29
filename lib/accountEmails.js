// The emails of a customer's account: confirm the address, welcome, password reset, password
// changed, and the answer to a data change request. Arabic first with an English line, in the
// academy's identity (lib/brandEmail). Each returns what lib/mail.send returned.

const { brandedEmail } = require('./brandEmail');
const mail = require('./mail');
const { PROFILE_DEFAULT } = require('./academy');

const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';
const when = (d = new Date()) => new Date(d).toLocaleString('ar-EG', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Cairo' });

async function academy() {
    try {
        const { getSetting } = require('../modules/crm/service');
        return { ...PROFILE_DEFAULT, ...((await getSetting('academy.profile')) || {}) };
    } catch {
        return { ...PROFILE_DEFAULT };
    }
}

async function deliver(kind, to, subject, parts, text) {
    const prof = await academy();
    const footer = [prof.phone, prof.email, prof.website].filter(Boolean).join(' · ');
    return mail.send({ kind, to, subject, html: brandedEmail({ ...parts, footer }), text });
}

// The fields a customer sees on their profile, as the emails name them
const FIELD_LABELS = {
    nameAr: 'الاسم بالعربي', nameEn: 'الاسم بالإنجليزي', phone: 'رقم الموبايل', email: 'الإيميل',
    country: 'الدولة', nationality: 'الجنسية', nationalId: 'رقم الهوية', passport: 'رقم الجواز', birthDate: 'تاريخ الميلاد'
};

function verifyEmail(user, link) {
    return deliver('verify-email', user.email, 'أكّد إيميلك - أكاديمية نبراس / Confirm your email', {
        heading: `أهلاً ${firstName(user.name)}`,
        lines: ['شكراً لتسجيلك في أكاديمية نبراس.', 'اضغط الزر لتأكيد إيميلك. الرابط صالح لمدة 24 ساعة.'],
        button: { url: link, label: 'تأكيد الإيميل' },
        noteEn: 'Thank you for joining Nibras Academy. Press the button to confirm your email; the link works for 24 hours.'
    }, `أهلاً ${firstName(user.name)}، أكّد إيميلك من هذا الرابط (صالح 24 ساعة): ${link}`);
}

function welcome(user, profileLink) {
    return deliver('welcome', user.email, 'أهلاً بك في أكاديمية نبراس / Welcome to Nibras Academy', {
        heading: `أهلاً بك يا ${firstName(user.name)}`,
        lines: [
            'تم تأكيد إيميلك وحسابك جاهز.',
            'من صفحتك الشخصية تكمل بياناتك، وتتابع برامجك ومحاضراتك ومدفوعاتك وشهاداتك.',
            'اكتب اسمك بالعربي والإنجليزي كما في الهوية أو الجواز بالضبط، لأنه هو الذي يُكتب على الشهادة.'
        ],
        button: { url: profileLink, label: 'افتح صفحتي' },
        noteEn: 'Your email is confirmed and your account is ready. Complete your details on your profile; your name in Arabic and English goes on your certificates exactly as written.'
    }, `أهلاً بك في أكاديمية نبراس. صفحتك: ${profileLink}`);
}

function resetPassword(user, link) {
    return deliver('reset-password', user.email, 'إعادة تعيين كلمة المرور - أكاديمية نبراس / Reset your password', {
        heading: 'إعادة تعيين كلمة المرور',
        lines: [
            'وصلنا طلب لتغيير كلمة المرور لحسابك.',
            'الرابط صالح لمدة 10 دقائق ويعمل مرة واحدة فقط.',
            'إذا لم تطلب ذلك، تجاهل هذه الرسالة ولن تتغير كلمة المرور الحالية.'
        ],
        button: { url: link, label: 'اختر كلمة مرور جديدة' },
        noteEn: 'We received a request to reset your password. The link works once, for 10 minutes. If it was not you, ignore this email.'
    }, `لتغيير كلمة المرور افتح هذا الرابط (صالح 10 دقائق): ${link}`);
}

function passwordChanged(user, forgotLink) {
    return deliver('password-changed', user.email, 'تم تغيير كلمة المرور - أكاديمية نبراس / Your password was changed', {
        heading: 'تم تغيير كلمة المرور',
        lines: [
            `تم تغيير كلمة مرور حسابك يوم ${when()}.`,
            'وتم تسجيل الخروج من كل الأجهزة الأخرى.',
            'إذا لم تكن أنت من غيّرها، غيّرها فوراً من الزر أدناه وتواصل معنا.'
        ],
        button: { url: forgotLink, label: 'لست أنا: غيّر كلمة المرور' },
        noteEn: 'Your password was changed and other devices were signed out. If this was not you, reset it now and contact us.'
    }, `تم تغيير كلمة مرور حسابك. إذا لم تكن أنت: ${forgotLink}`);
}

// The management gave the account a new password: the person is told, never the password itself
function passwordSet(user, forgotLink, { mustChange = false } = {}) {
    const lines = [
        `غيّرت إدارة أكاديمية نبراس كلمة مرور حسابك يوم ${when()}، وتم تسجيل الخروج من كل الأجهزة.`,
        `اطلب كلمة المرور الجديدة من فريق الأكاديمية${mustChange ? '، وستختار كلمة خاصة بك عند أول دخول' : ''}.`,
        'وإن أردت أن تختارها بنفسك الآن، اضغط الزر أدناه.'
    ];
    return deliver('password-set', user.email, 'كلمة مرور جديدة لحسابك - أكاديمية نبراس / A new password for your account', {
        heading: `أهلاً ${firstName(user.name)}`,
        lines,
        button: { url: forgotLink, label: 'أختار كلمة المرور بنفسي' },
        noteEn: 'The academy gave your account a new password and signed out your devices. Ask the team for it, or choose your own from the button.'
    }, `${lines.join('\n')}\n${forgotLink}`);
}

// request: { status, changes: [{ field, to }], decisionNote }; reissued: certificate numbers
function profileDecision(user, request, { profileLink, reissued = [] }) {
    const approved = request.status === 'approved';
    const lines = approved
        ? [
            'تمت الموافقة على طلب تعديل بياناتك، وأصبحت البيانات الجديدة:',
            ...request.changes.map((c) => `${FIELD_LABELS[c.field] || c.field}: ${c.to}`),
            reissued.length ? `وأُعيد إصدار شهاداتك بالبيانات الجديدة (${reissued.join('، ')}).` : ''
        ]
        : ['لم تتم الموافقة على طلب تعديل بياناتك.', request.decisionNote ? `السبب: ${request.decisionNote}` : '', 'يمكنك إرسال طلب جديد من صفحتك.'];
    return deliver('profile-decision', user.email, approved ? 'تم تعديل بياناتك - أكاديمية نبراس / Your details were updated' : 'طلب تعديل البيانات - أكاديمية نبراس / Your change request', {
        heading: approved ? 'تم تعديل بياناتك' : 'بخصوص طلب تعديل بياناتك',
        lines,
        button: { url: profileLink, label: 'افتح صفحتي' },
        noteEn: approved ? 'Your change request was approved and your details are updated.' : 'Your change request was not approved. You can send a new one from your profile.'
    }, lines.filter(Boolean).join('\n'));
}

// #12 a new staff account: a link to choose the password (no password is ever written down)
function staffAccount(user, link, { role = '', loginUrl = '' } = {}) {
    return deliver('staff-account', user.email, 'حسابك في نظام نبراس جاهز / Your Nibras staff account', {
        heading: `أهلاً ${firstName(user.name)}`,
        lines: [
            `تم إنشاء حسابك في نظام إدارة أكاديمية نبراس${role ? ` بدور: ${role}` : ''}.`,
            'اختر كلمة المرور من الزر أدناه. الرابط صالح 3 أيام ويعمل مرة واحدة.',
            loginUrl ? `بعدها ادخل من: ${loginUrl}` : ''
        ],
        button: { url: link, label: 'اختر كلمة المرور' },
        noteEn: 'Your Nibras staff account is ready. Choose your password from the button (the link works once, for 3 days), then sign in.'
    }, `حسابك في نظام نبراس جاهز. اختر كلمة المرور من هذا الرابط (صالح 3 أيام): ${link}`);
}

const day = (d) => new Date(d).toLocaleDateString('ar-EG', { dateStyle: 'long', timeZone: 'Africa/Cairo' });
const site = () => process.env.SITE_URL || 'https://www.nibras-ac.com';

function deletionAsked(user, dueAt) {
    const link = `${site()}/pages/ar/profile.html#security`;
    const lines = [
        `وصلنا طلبك لحذف حسابك. سيُحذف الحساب نهائياً يوم ${day(dueAt)}.`,
        'حتى ذلك اليوم يعمل حسابك كالمعتاد، ويمكنك إلغاء الطلب من صفحتك.',
        'إذا لم تكن أنت من أرسل الطلب، ألغِه من الزر أدناه وغيّر كلمة المرور.'
    ];
    return deliver('deletion-asked', user.email, 'طلب حذف حسابك - أكاديمية نبراس / Your account will be deleted', {
        heading: 'طلب حذف الحساب', lines, button: { url: link, label: 'إلغاء الطلب' },
        noteEn: `Your account will be deleted for good on ${new Date(dueAt).toISOString().slice(0, 10)}. Until then it works as usual and you can cancel from your profile.`
    }, `${lines.join('\n')}\n${link}`);
}

// asked: the customer asked for it from their profile; otherwise the academy deleted it
function accountErased(user, { asked = true } = {}) {
    const lines = [`حُذف حسابك وبياناتك الشخصية من أكاديمية نبراس${asked ? ' بناءً على طلبك' : ''}.`, 'نحتفظ بسجلات المدفوعات وبالشهادات الصادرة فقط، كما هو موضح في سياسة الخصوصية.'];
    return deliver('account-erased', user.email, 'تم حذف حسابك - أكاديمية نبراس / Your account was deleted', {
        heading: 'تم حذف حسابك', lines, noteEn: `Your account and personal data were deleted${asked ? ' as you asked' : ''}. Only payment records and issued certificates are kept.`
    }, lines.join('\n'));
}

module.exports = { deletionAsked, accountErased, verifyEmail, welcome, resetPassword, passwordChanged, passwordSet, profileDecision, staffAccount, FIELD_LABELS };
