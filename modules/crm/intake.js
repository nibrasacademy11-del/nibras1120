const crypto = require('crypto');
const Customer = require('../../models/Customer');
const Communication = require('../../models/Communication');
const CustomerEvent = require('../../models/CustomerEvent');
const Inquiry = require('../../models/Inquiry');
const { nextNumber } = require('../../lib/sequence');
const data = require('../../lib/customerData');
const { notify } = require('./service');

// Turns website activity into CRM records: a sign-up becomes a customer file linked to the account,
// a contact or enrollment request becomes a lead (or joins the existing file with the same phone/email).
// New files from the website start unassigned, in the pool the admin or team leaders distribute.
// With { dryRun: true } nothing is written; the result says what would happen (used by the migration).

async function findExisting({ phone, email, userId }) {
    if (userId) {
        const linked = await Customer.findOne({ user: userId, status: { $ne: 'merged' } });
        if (linked) return linked;
    }
    const or = [];
    const p = data.normalizePhone(phone);
    if (p.length >= 7) or.push({ 'contact.phoneNorm': p });
    const e = data.normalizeEmail(email);
    if (e) or.push({ 'contact.email': e });
    if (!or.length) return null;
    return Customer.findOne({ $or: or, status: { $ne: 'merged' } }).sort({ registeredAt: 1 });
}

// ad: the advertisement the visitor came from (lib/adSource.js). The file's source is its platform then.
async function createFile({ name, phone, email, country, source, sourceDetail, userId, registeredAt, status, legacy, application, ad }) {
    const a = application || {};
    if (ad && source === 'website' && Customer.SOURCES.includes(ad.platform) && ad.platform !== 'other') source = ad.platform;
    const { number } = await nextNumber('customer');
    const c = await Customer.create({
        customerNo: number,
        internalId: crypto.randomUUID(),
        nameAr: String(name || email || phone || 'عميل').trim().slice(0, 200),
        nameEn: String(a.nameEn || '').slice(0, 200),
        identity: { nationality: String(a.nationality || '').slice(0, 80) },
        country: String(country || '').slice(0, 80),
        source,
        sourceDetail: String(sourceDetail || '').slice(0, 200),
        status,
        user: userId || null,
        ...(ad ? { ad } : {}),
        registeredAt: registeredAt || new Date(),
        contact: { phone: String(phone || '').slice(0, 30), phoneNorm: data.normalizePhone(phone), email: data.normalizeEmail(email), address: String(a.address || '').slice(0, 400), job: String(a.job || '').slice(0, 120) },
        legacy
    });
    await CustomerEvent.create({ customer: c._id, type: 'created', summary: `File ${c.customerNo} created from the website (${sourceDetail || source})`, actorName: 'system', at: registeredAt || new Date() });
    return c;
}

// linkMatches: link to a file found by phone or email (migration of old accounts only). Live sign-ups
// never do: anyone can type someone else's email, and the file would show them that person's payments.
async function ingestUser(user, { dryRun = false, linkMatches = false, ad = null } = {}) {
    const linked = await Customer.findOne({ user: user._id, status: { $ne: 'merged' } });
    if (linked) return dryRun ? { action: 'already_linked', customerNo: linked.customerNo } : { action: 'linked', customer: linked };
    const existing = linkMatches ? await findExisting({ phone: user.phone, email: user.email }) : null;
    if (existing) {
        if (dryRun) return { action: existing.user ? 'already_linked' : 'link', customerNo: existing.customerNo };
        if (!existing.user) {
            existing.user = user._id;
            await existing.save();
            await CustomerEvent.create({ customer: existing._id, type: 'updated', summary: 'Linked to the customer portal account', actorName: 'system' });
        }
        return { action: 'linked', customer: existing };
    }
    if (dryRun) return { action: 'create' };
    const c = await createFile({
        name: user.name, phone: user.phone, email: user.email, source: 'website', sourceDetail: 'account',
        userId: user._id, ad, registeredAt: user.createdAt, status: (user.enrolledCourses || []).length ? 'customer' : 'lead',
        legacy: { from: 'user', id: String(user._id) }
    });
    if (!linkMatches) {
        const match = await findExisting({ phone: user.phone, email: user.email });
        if (match && String(match._id) !== String(c._id)) {
            await CustomerEvent.create({ customer: match._id, type: 'duplicate', summary: `Website account opened as ${c.customerNo} with the same phone or email. Check and merge it into this file to give the customer portal access.`, actorName: 'system' });
            await CustomerEvent.create({ customer: c._id, type: 'duplicate', summary: `Same phone or email as ${match.customerNo}. Not linked automatically: staff must verify and merge.`, actorName: 'system' });
        }
    }
    return { action: 'created', customer: c };
}

// The registration form of someone who has a file already: it fills what is empty there and never
// changes what is written. Only for the same mobile; the whole form is in the file's messages anyway.
async function fillFromApplication(customer, inquiry) {
    if (!customer.contact.phoneNorm || customer.contact.phoneNorm !== data.normalizePhone(inquiry.phone)) return;
    const a = inquiry.application;
    const filled = [];
    const fill = (at, field, value, name = field) => { if (value && !at[field]) { at[field] = value; filled.push(name); } };
    fill(customer, 'nameEn', a.nameEn);
    fill(customer.contact, 'email', data.normalizeEmail(inquiry.email));
    fill(customer.contact, 'address', a.address);
    fill(customer.contact, 'job', a.job);
    fill(customer.identity, 'nationality', a.nationality);
    if (!filled.length) return;
    await customer.save();
    await CustomerEvent.create({ customer: customer._id, type: 'updated', section: 'contact', summary: `Completed by the customer on the website: ${filled.join(', ')}`, actorName: 'website' });
}

async function ingestInquiry(inquiry, { dryRun = false, ad = null } = {}) {
    if (inquiry.customer) return { action: 'already_linked' };
    const existing = await findExisting({ phone: inquiry.phone, email: inquiry.email });
    if (dryRun) return { action: existing ? 'attach' : 'create', customerNo: existing && existing.customerNo };
    const isApplication = !!(inquiry.application && inquiry.application.nameEn);
    const isEnrollment = isApplication || (inquiry.items || []).length > 0;
    const kind = isApplication ? { ar: 'استمارة تسجيل', en: 'registration form' } : isEnrollment ? { ar: 'طلب تسجيل', en: 'enrollment request' } : { ar: 'رسالة', en: 'message' };
    const customer = existing || await createFile({
        name: inquiry.name, phone: inquiry.phone, email: inquiry.email, country: inquiry.country,
        source: 'website', sourceDetail: isApplication ? 'application_form' : isEnrollment ? 'enrollment_request' : 'contact_form',
        application: isApplication ? inquiry.application : null, ad,
        registeredAt: inquiry.createdAt, status: isEnrollment ? 'interested' : 'lead',
        legacy: { from: 'inquiry', id: String(inquiry._id) }
    });
    if (existing && isEnrollment && existing.status === 'lead') {
        existing.status = 'interested';
        await existing.save();
    }
    if (existing && isApplication) await fillFromApplication(existing, inquiry);
    const programs = (inquiry.items || []).map((i) => i.title).filter(Boolean);
    const summary = [inquiry.inquiryType, inquiry.subject, programs.length ? programs.join('، ') : '', String(inquiry.message || '').slice(0, 1500)].filter(Boolean).join(' — ');
    const at = inquiry.createdAt || new Date();
    await Communication.create({ customer: customer._id, channel: 'other', direction: 'inbound', summary: summary.slice(0, 3000), at, by: null, inquiry: inquiry._id });
    await CustomerEvent.create({ customer: customer._id, type: 'communication', section: 'contact', summary: `Website ${kind.en}: ${summary.slice(0, 300)}`, actorName: 'website', at });
    // The customer wrote; it is not a contact by the staff, so the file waits for a reply (service.WAITING)
    await Customer.updateOne({ _id: customer._id, $or: [{ lastInboundAt: null }, { lastInboundAt: { $lt: at } }] }, { $set: { lastInboundAt: at } });
    await Inquiry.updateOne({ _id: inquiry._id }, { $set: { customer: customer._id } });
    // The employee responsible for the customer hears about it at once
    if (customer.owner) {
        await notify(customer.owner, {
            type: 'website_message',
            titleAr: `${kind.ar} من الموقع: ${customer.customerNo} ${customer.nameAr}`.slice(0, 200),
            titleEn: `Website ${kind.en}: ${customer.customerNo} ${customer.nameAr}`.slice(0, 200),
            bodyAr: summary.slice(0, 300), bodyEn: summary.slice(0, 300), link: `/customers/${customer._id}`, dedupeKey: `inquiry:${inquiry._id}`
        });
    }
    return { action: existing ? 'attached' : 'created', customer };
}

// For live requests: CRM problems are logged and never break the public form
async function safely(fn, label) {
    try {
        return await fn();
    } catch (err) {
        console.error(`CRM intake (${label}) failed:`, err.message);
        return null;
    }
}

// Someone opened an account on the website or in the app (25 Dec 2026). When the phone or email is
// already in another file that has an employee, that employee is told; otherwise the owner, the
// general manager and customer service, who hand customers out.
const bossTell = async (same, customer, phone) => {
    const { tell } = require('./service');
    const staff = await require('../../models/User').findById(same.owner).select('name').lean();
    await tell(null, { owner: same.owner, team: same.team }, {
        type: 'new_account', titleAr: `عميل فتح حساب: ${customer.nameAr}`, titleEn: `A customer opened an account: ${customer.nameEn || customer.nameAr}`,
        bodyAr: [customer.customerNo, phone, staff && `مع ${staff.name}`].filter(Boolean).join(' · '), bodyEn: [customer.customerNo, phone, staff && `with ${staff.name}`].filter(Boolean).join(' · '),
        link: `/customers/${same._id}`, dedupeKey: `account-boss:${customer._id}`
    }, { skip: [same.owner] });
};
async function announceAccount(customer) {
    const phone = customer.contact && customer.contact.phone, email = customer.contact && customer.contact.email;
    const same = customer.owner ? customer : await findExisting({ phone, email });
    const owner = same && same.owner;
    if (owner) await bossTell(same, customer, phone);
    const people = owner ? [owner] : (await require('../../models/User').find({ role: { $in: ['super_admin', 'assistant', 'customer_support', 'customer_service'] }, status: 'active' }).select('_id').lean()).map((u) => u._id);
    const other = owner && String(same._id) !== String(customer._id);
    await Promise.all(people.map((id) => notify(id, {
        type: 'new_account',
        titleAr: `${owner ? 'عميلك فتح حساب' : 'حساب جديد من غير موظف'}: ${customer.nameAr}`.slice(0, 200),
        titleEn: `${owner ? 'Your customer opened an account' : 'A new account with no employee'}: ${customer.nameEn || customer.nameAr}`.slice(0, 200),
        bodyAr: [customer.customerNo, phone, other ? `ملفه عندك ${same.customerNo}` : ''].filter(Boolean).join(' · '),
        bodyEn: [customer.customerNo, phone, other ? `your file ${same.customerNo}` : ''].filter(Boolean).join(' · '),
        link: `/customers/${(other ? same : customer)._id}`, dedupeKey: `account:${customer._id}:${id}`
    })));
    return people.length;
}

module.exports = { ingestUser, ingestInquiry, findExisting, announceAccount, safely };
