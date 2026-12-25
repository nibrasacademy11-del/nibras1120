// Every staff member's personal sign-up link (1 Dec 2026): www.nibras-ac.com/r/<code>.
// Opening it leaves a cookie for 30 days; a customer who signs up or sends a request in that time
// becomes this employee's customer (unless the file is already with someone), and the employee is told.

const crypto = require('crypto');
const User = require('../models/User');
const Customer = require('../models/Customer');
const { isStaffRole } = require('./permissions');

const COOKIE = 'nibras_ref';
const FLAG = 'nibras_ref_on';
const DAYS = 30;
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const CODE_RE = /^[a-z0-9]{4,16}$/;

function newCode(length = 7) {
    const bytes = crypto.randomBytes(length);
    let out = '';
    for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
    return out;
}

// The user's code, made the first time it is asked for
async function codeFor(userId) {
    const u = await User.findById(userId).select('refCode');
    if (!u) return null;
    if (u.refCode) return u.refCode;
    for (let i = 0; i < 5; i += 1) {
        const code = newCode();
        try {
            const r = await User.updateOne({ _id: userId, refCode: { $exists: false } }, { $set: { refCode: code } });
            if (r.modifiedCount) return code;
            const again = await User.findById(userId).select('refCode').lean();
            if (again && again.refCode) return again.refCode;
        } catch (e) {
            if (e.code !== 11000) throw e;   // the code was taken: try another
        }
    }
    throw new Error('Could not make a referral code');
}

// The active staff member a code belongs to, or null
async function staffByCode(code) {
    const c = String(code || '').toLowerCase();
    if (!CODE_RE.test(c)) return null;
    const u = await User.findOne({ refCode: c, status: 'active' }).select('name role').lean();
    return u && isStaffRole(u.role) ? u : null;
}

// Only a path on this site: never another address
function safeTarget(to, max = 300) {
    const t = String(to || '');
    return /^\/(?![\/\\])[^\s]*$/.test(t) && t.length <= max ? t : '/';
}

function cookieOptions() {
    return { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: DAYS * 24 * 60 * 60 * 1000, path: '/' };
}

// The registration form of one employee: the code stays in the address too, so the customer is still
// theirs when the cookie is blocked or the page's own address is passed on
const FORM_PAGES = { form: '/pages/ar/application.html', 'form-en': '/pages/en/application.html' };

// GET /r/:code (and /r/:code/register for the sign-up page, /r/:code/form for the registration form)
// — remember who sent the visitor, then open the page
async function landing(req, res) {
    const staff = await staffByCode(req.params.code).catch(() => null);
    if (staff) {
        res.cookie(COOKIE, String(req.params.code).toLowerCase(), cookieOptions());
        // readable by the page: tells it to ask /api/ref/contact for this employee's WhatsApp number
        res.cookie(FLAG, '1', { ...cookieOptions(), httpOnly: false });
    }
    const form = Object.hasOwn(FORM_PAGES, req.params.where || '') ? FORM_PAGES[req.params.where] : '';
    if (form) return res.redirect(302, staff ? `${form}?ref=${String(req.params.code).toLowerCase()}` : form);
    const to = req.params.where === 'register' ? '/pages/ar/register.html' : req.params.where === 'en' ? '/en/index.html' : safeTarget(req.query.to);
    res.redirect(302, to);
}

// A customer file made or found from a website request: it goes to the employee whose link the
// visitor came through, when the file is not with anyone yet. Returns the employee, or null.
// code: the one written in the form's own address; without it, the cookie's.
async function apply(req, customer, { code: given } = {}) {
    if (!customer || customer.owner || customer.status === 'merged') return null;
    const staff = (given && await staffByCode(given)) || await staffByCode(req && req.cookies && req.cookies[COOKIE]);
    if (!staff) return null;
    const { teamOf } = require('./teams');
    const team = await teamOf(staff._id);
    const now = new Date();
    const r = await Customer.updateOne(
        { _id: customer._id, owner: null },
        {
            $set: { owner: staff._id, team, referredBy: staff._id, ...(customer.source === 'website' ? { source: 'referral' } : {}) },
            $push: { ownerHistory: { owner: staff._id, team, from: now, by: null, reason: 'referral_link' } }
        }
    );
    if (!r.modifiedCount) return null;
    const { addEvent, notify } = require('../modules/crm/service');
    await addEvent(null, customer._id, 'transferred', `Signed up through ${staff.name}'s link: the file is with them`, { meta: { to: String(staff._id), via: 'referral_link' } });
    await notify(staff._id, {
        type: 'customer_assigned',
        titleAr: `عميل جديد من لينكك: ${customer.nameAr}`,
        titleEn: `A new customer from your link: ${customer.nameEn || customer.nameAr}`,
        bodyAr: `${customer.customerNo} · بقى مسؤوليتك`,
        bodyEn: `${customer.customerNo} · now yours`,
        link: `/customers/${customer._id}`
    });
    return staff;
}

module.exports = { COOKIE, codeFor, staffByCode, safeTarget, landing, apply, _newCode: newCode };
