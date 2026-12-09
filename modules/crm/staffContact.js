// Each staff member's own ways of being reached (9 Dec 2026, the owner's request):
// - every staff member keeps their WhatsApp number; visitors who came through their link
//   (/r/<code>) reach that number from the website's WhatsApp buttons;
// - team leaders and above connect their own mailbox on the academy's domain and email customers
//   from the portal under their own name and address; each email is logged in the customer's file.
const Customer = require('../../models/Customer');
const Communication = require('../../models/Communication');
const User = require('../../models/User');
const audit = require('../../lib/audit');
const mail = require('../../lib/mail');
const referral = require('../../lib/referral');
const { encrypt, decrypt } = require('../../lib/fieldCrypto');
const { createTransporter } = require('../../config/mailer');
const { waNumber } = require('../../lib/receivables');
const { esc } = require('../../lib/brandEmail');
const { customerAccess } = require('../../lib/customerAccess');
const { HttpError } = require('../../lib/http');
const { addEvent } = require('./service');

const MAIL_ROLES = ['super_admin', 'assistant', 'team_leader'];
const canMailbox = (user) => MAIL_ROLES.includes(user && user.role);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const production = () => process.env.NODE_ENV === 'production';

// The academy's mail domain: staff mailboxes must be on it (the mail server only lets a mailbox send as itself)
function mailDomain() {
    const fromEnv = (process.env.STAFF_MAIL_DOMAIN || '').trim().toLowerCase();
    if (fromEnv) return fromEnv;
    const sys = String(process.env.EMAIL_USER || '').toLowerCase();
    return sys.includes('@') ? sys.split('@')[1] : 'nibras-ac.com';
}

// Signs in to the mail server with the mailbox, to be sure the password is right before saving it.
// Outside production nothing real is reached when emails are only kept for checking.
async function checkMailbox(address, pass) {
    if (!production() && (process.env.MAIL_CAPTURE === '1' || process.env.MAIL_OUTBOX_DIR)) return true;
    try {
        await createTransporter({ user: address, pass }).verify();
        return true;
    } catch (e) {
        return false;
    }
}

const view = (u) => ({
    whatsapp: u.whatsapp || '',
    canMailbox: canMailbox(u),
    domain: mailDomain(),
    mailbox: u.mailbox && u.mailbox.address ? { address: u.mailbox.address, connectedAt: u.mailbox.connectedAt } : null
});

// GET /me/contact
exports.mine = async (req, res) => {
    const u = await User.findById(req.user.id).select('role whatsapp mailbox.address mailbox.connectedAt').lean();
    if (!u) throw new HttpError(404, 'Not found.');
    res.json(view({ ...u, role: req.user.role }));
};

// PUT /me/whatsapp { whatsapp } — empty clears it
exports.setWhatsapp = async (req, res) => {
    const raw = str(req.body && req.body.whatsapp, 30);
    const number = raw ? waNumber(raw) : '';
    if (raw && !number) throw new HttpError(400, 'اكتب رقم واتساب صحيح بكود الدولة، مثل 201001234567. / Write a valid WhatsApp number with the country code, e.g. 201001234567.', 'BAD_NUMBER');
    const before = (await User.findById(req.user.id).select('whatsapp').lean() || {}).whatsapp || '';
    await User.updateOne({ _id: req.user.id }, { $set: { whatsapp: number } });
    await audit.record(req, { action: 'staff.whatsapp_set', resource: 'users', resourceId: req.user.id, summary: number ? `WhatsApp number set` : 'WhatsApp number removed', changes: { whatsapp: { from: before || null, to: number || null } } });
    res.json({ whatsapp: number });
};

// PUT /me/mailbox { address, password }
exports.connectMailbox = async (req, res) => {
    if (!canMailbox(req.user)) throw new HttpError(403, 'Forbidden.');
    const address = str(req.body && req.body.address, 120).toLowerCase();
    const password = typeof (req.body && req.body.password) === 'string' ? req.body.password : '';
    const domain = mailDomain();
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(address) || address.split('@')[1] !== domain) {
        throw new HttpError(400, `اكتب إيميلك الرسمي على @${domain}. / Write your official email on @${domain}.`, 'BAD_ADDRESS');
    }
    if (!password || password.length > 200) throw new HttpError(400, 'اكتب كلمة سر الإيميل. / Write the mailbox password.', 'NO_PASSWORD');
    const taken = await User.exists({ _id: { $ne: req.user.id }, 'mailbox.address': address });
    if (taken) throw new HttpError(409, 'الإيميل ده متوصل بحساب موظف تاني. / This mailbox is connected to another staff account.', 'TAKEN');
    if (!(await checkMailbox(address, password))) {
        throw new HttpError(400, 'مقدرناش ندخل الإيميل بالبيانات دي. اتأكد من الإيميل وكلمة السر. / Could not sign in to the mailbox with these details.', 'MAILBOX_LOGIN_FAILED');
    }
    const connectedAt = new Date();
    await User.updateOne({ _id: req.user.id }, { $set: { 'mailbox.address': address, 'mailbox.passEnc': encrypt(password), 'mailbox.connectedAt': connectedAt } });
    await audit.record(req, { action: 'staff.mailbox_connected', resource: 'users', resourceId: req.user.id, summary: `Mailbox connected: ${address}` });
    res.json({ mailbox: { address, connectedAt } });
};

// DELETE /me/mailbox
exports.disconnectMailbox = async (req, res) => {
    const u = await User.findById(req.user.id).select('mailbox.address').lean();
    await User.updateOne({ _id: req.user.id }, { $set: { 'mailbox.address': '', 'mailbox.passEnc': '', 'mailbox.connectedAt': null } });
    if (u && u.mailbox && u.mailbox.address) await audit.record(req, { action: 'staff.mailbox_disconnected', resource: 'users', resourceId: req.user.id, summary: `Mailbox disconnected: ${u.mailbox.address}` });
    res.json({ mailbox: null });
};

function emailHtml(text, sender) {
    const body = esc(text).split(/\r?\n/).map((l) => l || '&nbsp;').join('<br>');
    return `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.8;color:#2a2023">${body}`
        + `<div style="margin-top:22px;padding-top:12px;border-top:2px solid #b98a35;font-size:13px;color:#62555a">`
        + `<strong style="color:#5a020e">${esc(sender.name)}</strong><br>${esc(sender.roleAr)} · أكاديمية نبراس<br>`
        + `<span dir="ltr">${esc(sender.address)}</span>${sender.whatsapp ? `<br>واتساب: <span dir="ltr">+${esc(sender.whatsapp)}</span>` : ''}`
        + `</div></div>`;
}

const ROLE_AR = { super_admin: 'الإدارة', assistant: 'المدير العام', team_leader: 'قائد فريق' };

// POST /customers/:id/email { subject, text }
exports.emailCustomer = async (req, res) => {
    if (!canMailbox(req.user)) throw new HttpError(403, 'Forbidden.');
    const customer = await Customer.findById(req.params.id).select('customerNo nameAr owner team contact status');
    if (!customer) throw new HttpError(404, 'Not found.');
    const access = customerAccess({ actor: req.user, grants: req.user.grants, customer: customer.toObject() });
    if (!access.inFile || !access.sections.contact) throw new HttpError(403, 'Forbidden.');
    const to = String((customer.contact && customer.contact.email) || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new HttpError(400, 'مفيش إيميل صحيح للعميل. / The customer has no valid email.', 'NO_EMAIL');
    const subject = str(req.body && req.body.subject, 200);
    const text = str(req.body && req.body.text, 5000);
    if (!subject || !text) throw new HttpError(400, 'اكتب عنوان الرسالة ونصها. / Write the subject and the message.');
    const me = await User.findById(req.user.id).select('name whatsapp mailbox.address +mailbox.passEnc').lean();
    if (!me || !me.mailbox || !me.mailbox.address || !me.mailbox.passEnc) {
        throw new HttpError(400, 'وصّل إيميلك الرسمي الأول من صفحة «ملفي». / Connect your official mailbox first, from My profile.', 'NO_MAILBOX');
    }
    let pass;
    try { pass = decrypt(me.mailbox.passEnc); } catch (e) { pass = ''; }
    if (!pass) throw new HttpError(400, 'وصّل إيميلك الرسمي تاني من صفحة «ملفي». / Connect your mailbox again, from My profile.', 'NO_MAILBOX');
    const sender = { address: me.mailbox.address, pass, name: `${me.name} | أكاديمية نبراس`, };
    const r = await mail.send({ to, subject, text: `${text}\n\n${me.name}\n${me.mailbox.address}`, html: emailHtml(text, { name: me.name, roleAr: ROLE_AR[req.user.role] || '', address: me.mailbox.address, whatsapp: me.whatsapp }), kind: 'staff_email', sender });
    if (!mail.delivered(r)) {
        throw new HttpError(502, 'الإيميل متبعتش. لو غيرت كلمة سر الإيميل، وصّله تاني من «ملفي». / The email was not sent. If the mailbox password changed, connect it again.', 'SEND_FAILED');
    }
    const at = new Date();
    await Communication.create({ customer: customer._id, channel: 'email', direction: 'outbound', kind: 'staff_email', summary: `${subject}\n\n${text}`.slice(0, 3000), at, by: req.user.id });
    await Customer.updateOne({ _id: customer._id }, { $set: { lastContactAt: at } });
    await addEvent(req, customer._id, 'communication', `Email from ${me.mailbox.address}: ${subject}`, { section: 'contact' });
    res.json({ sent: true, from: me.mailbox.address, to });
};

// GET /api/ref/contact (public) — the WhatsApp number of the staff member whose link the visitor came through
exports.refContact = async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const code = req.cookies && req.cookies[referral.COOKIE];
    const staff = code ? await referral.staffByCode(code) : null;
    if (!staff) return res.json({ whatsapp: '' });
    const u = await User.findById(staff._id).select('whatsapp').lean();
    res.json({ whatsapp: (u && u.whatsapp) || '' });
};

exports._mailDomain = mailDomain;
exports.MAIL_ROLES = MAIL_ROLES;
