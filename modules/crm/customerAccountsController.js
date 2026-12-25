// Customer sign-in accounts (15 Nov 2026): customer service and the owner see every customer who
// has an account on the website, with the date they signed up, and can give one a temporary
// password when they forgot theirs and cannot use the emailed link. The temporary password is
// shown once; the customer must choose a new one as soon as they sign in with it.

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../../models/User');
const Customer = require('../../models/Customer');
const sessions = require('../../lib/sessions');
const audit = require('../../lib/audit');
const { HttpError, paging } = require('../../lib/http');
const { isStaffRole } = require('../../lib/permissions');
const { customerAccess } = require('../../lib/customerAccess');
const fieldCrypto = require('../../lib/fieldCrypto');
const { addEvent, approvedSections } = require('./service');

const CUSTOMER_ROLES = ['customer', 'student', 'user'];

// Easy to read aloud on the phone: no 0/O, 1/l/I
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function temporaryPassword(length = 10) {
    const bytes = crypto.randomBytes(length);
    let out = '';
    for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
    return out;
}

// The temporary password stays readable until the customer chooses their own (1 Dec 2026)
function shown(u) {
    const { tempPasswordEnc, ...rest } = u;
    let tempPassword = '';
    if (u.mustChangePassword && tempPasswordEnc) {
        try { tempPassword = fieldCrypto.decrypt(tempPasswordEnc) || ''; } catch (e) { tempPassword = ''; }
    }
    return { ...rest, tempPassword };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

exports.list = async (req, res) => {
    const { limit, page, skip } = paging(req.query, { defaultLimit: 50, maxLimit: 100 });
    const filter = { role: { $in: CUSTOMER_ROLES } };
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (q) {
        const re = require('../../lib/looseMatch').looseRx(q);
        const linked = await Customer.find({ customerNo: re, user: { $ne: null } }).select('user').limit(50).lean();
        filter.$or = [{ name: re }, { email: re }, { phone: re }, { _id: { $in: linked.map((c) => c.user) } }];
    }
    const [items, total] = await Promise.all([
        User.find(filter).select('name email phone status emailVerifiedAt lastLoginAt mustChangePassword tempPasswordEnc createdAt').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        User.countDocuments(filter)
    ]);
    const files = await Customer.find({ user: { $in: items.map((u) => u._id) } }).select('user customerNo').lean();
    const fileOf = new Map(files.map((c) => [String(c.user), c]));
    res.json({
        items: items.map((u) => {
            const c = fileOf.get(String(u._id));
            return { ...shown(u), customer: c ? { _id: c._id, customerNo: c.customerNo } : null };
        }),
        total,
        page,
        limit
    });
};

exports.resetPassword = async (req, res) => {
    const user = await User.findById(req.params.id);
    // customer service resets any account; an employee resets the account of a file they can edit
    if ((req.user.grants || {})['customer_accounts.manage'] !== 'all') {
        const file = user && await Customer.findOne({ user: user._id }).select('_id').lean();
        if (!file) throw new HttpError(404, 'الحساب غير موجود. / Account not found.', 'NOT_FOUND');
        const { access } = await fileFor(req, file._id);
        if (!access.canEdit) throw new HttpError(403, 'Forbidden.', 'FORBIDDEN');
    }
    if (!user) throw new HttpError(404, 'الحساب غير موجود. / Account not found.', 'NOT_FOUND');
    // Staff passwords are never reset from here: only customers' accounts
    if (isStaffRole(user.role)) throw new HttpError(403, 'هذا ليس حساب عميل. / This is not a customer account.', 'NOT_A_CUSTOMER');
    if (user.status === 'disabled') throw new HttpError(409, 'الحساب موقوف. / The account is disabled.', 'DISABLED');

    const password = temporaryPassword();
    user.password = await bcrypt.hash(password, 10);
    user.mustChangePassword = true;
    user.tempPasswordEnc = fieldCrypto.encrypt(password);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    // Sign out every device that was signed in with the old password
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await sessions.revokeAllSessions(user._id, { reason: 'password_reset_by_staff' });
    await audit.record(req, { action: 'customer_account.password_reset', resource: 'customer_accounts', resourceId: user._id, summary: `Temporary password for ${user.email}` });
    res.json({ password, email: user.email });
};

// The website account of one customer file, shown in the file itself (16 Nov 2026). Everyone who
// opens the file sees it (1 Dec 2026), with the temporary password while the customer has not
// chosen their own, so the employee can read it to them.
async function fileFor(req, id) {
    const c = await Customer.findById(id).select('user owner team nameAr nameEn customerNo contact.email contact.phone status');
    if (!c) throw new HttpError(404, 'Not found.');
    let access = customerAccess({ actor: req.user, grants: req.user.grants, customer: c });
    if (!access.inFile) {
        const approved = await approvedSections(req.user.id, c._id);
        if (approved.length) access = customerAccess({ actor: req.user, grants: req.user.grants, customer: c, approvedSections: approved });
    }
    if (access.level === 'basic') throw new HttpError(404, 'Not found.');
    return { c, access };
}

exports.ofCustomer = async (req, res) => {
    const { c, access } = await fileFor(req, req.params.id);
    const canCreate = access.canEdit && c.status !== 'merged';
    if (!c.user) return res.json({ account: null, canCreate, email: c.contact && c.contact.email || '' });
    const u = await User.findById(c.user).select('name email phone role status emailVerifiedAt lastLoginAt mustChangePassword tempPasswordEnc createdAt').lean();
    const grants = req.user.grants || {};
    res.json({
        account: u && !isStaffRole(u.role) ? shown(u) : null,
        canReset: grants['customer_accounts.manage'] === 'all' || access.canEdit,
        canCreate: false
    });
};

// Staff open the customer's website account themselves (1 Dec 2026): any employee who can edit the
// file (the marketer it is with, their team leader, the assistant, the owner). The password is
// theirs to choose or made up here; the customer must change it at the first sign-in.
exports.createForCustomer = async (req, res) => {
    const { c, access } = await fileFor(req, req.params.id);
    if (!access.canEdit) throw new HttpError(403, 'مش مسموح لك تعمل حساب للعميل ده. / You may not create an account for this customer.', 'FORBIDDEN');
    if (c.status === 'merged') throw new HttpError(409, 'الملف ده اتدمج في ملف تاني. / This file was merged into another.', 'MERGED');
    if (c.user) throw new HttpError(409, 'العميل ده عنده حساب بالفعل. / This customer already has an account.', 'HAS_ACCOUNT');
    const email = String(req.body.email || (c.contact && c.contact.email) || '').trim().toLowerCase();
    if (!EMAIL_PATTERN.test(email) || email.length > 200) throw new HttpError(400, 'اكتب إيميل صحيح للعميل. / Enter a valid email for the customer.', 'INVALID_EMAIL');
    if (await User.exists({ email })) throw new HttpError(409, 'الإيميل ده عليه حساب تاني. لو هو نفس العميل، اطلب من مسؤول شؤون المتدربين يربطه. / This email already has an account.', 'EMAIL_TAKEN');
    let password = typeof req.body.password === 'string' ? req.body.password.trim() : '';
    if (password && (password.length < 8 || password.length > 64)) throw new HttpError(400, 'كلمة المرور من 8 لـ 64 حرف. / The password must be 8 to 64 characters.', 'WEAK_PASSWORD');
    if (!password) password = temporaryPassword();

    const user = await User.create({
        name: String(c.nameAr || email).slice(0, 120),
        email,
        phone: String((c.contact && c.contact.phone) || '').slice(0, 30),
        password: await bcrypt.hash(password, 10),
        role: 'customer',
        mustChangePassword: true,
        tempPasswordEnc: fieldCrypto.encrypt(password)
    });
    // the link is set only if nobody linked the file meanwhile
    const linked = await Customer.updateOne({ _id: c._id, user: null }, { $set: { user: user._id, ...(c.contact && c.contact.email ? {} : { 'contact.email': email }) } });
    if (!linked.modifiedCount) {
        await User.deleteOne({ _id: user._id });
        throw new HttpError(409, 'العميل ده عنده حساب بالفعل. / This customer already has an account.', 'HAS_ACCOUNT');
    }
    await addEvent(req, c._id, 'updated', `Website account created by ${req.user.name} (${email})`);
    await audit.record(req, { action: 'customer_account.created', resource: 'customer_accounts', resourceId: user._id, summary: `Website account for ${c.customerNo} (${email})` });
    res.status(201).json({ password, email, name: user.name });
};

exports._temporaryPassword = temporaryPassword;
