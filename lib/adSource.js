// Which advertisement a visitor came from (23 Dec 2026). Two ways, both read on the server so no
// page changes: the academy's own link for the advertisement (/a/<code>, models/AdLink.js), or an
// address with the usual utm_ marks. A cookie remembers it for 30 days; the customer file and the
// request that come in that time carry it.

const crypto = require('crypto');
const AdLink = require('../models/AdLink');
const { safeTarget } = require('./referral');

const COOKIE = 'nibras_ad';
const DAYS = 30;
const CODE_RE = /^[a-z0-9]{4,24}$/;
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
// Link previews and search robots open the link too, and are not visitors
const ROBOT = /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|preview|whatsapp\/|telegram|curl|wget|headless/i;

const newCode = (n = 6) => [...crypto.randomBytes(n)].map((b) => ALPHABET[b % ALPHABET.length]).join('');
const cookieOptions = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: DAYS * 864e5, path: '/' });

// facebook, fb, ig, tik tok...: the platform's name however it was written
function platformOf(source) {
    const s = String(source || '').toLowerCase();
    for (const [key, re] of [['instagram', /insta|^ig$/], ['facebook', /face|^fb|meta/], ['tiktok', /tik/], ['snapchat', /snap/], ['google', /google|adwords|youtube/], ['whatsapp', /whats|^wa$/]]) if (re.test(s)) return key;
    return 'other';
}

// GET /a/:code: remember the advertisement, count the visitor, open its page
async function landing(req, res) {
    const code = String(req.params.code || '').toLowerCase();
    const ad = CODE_RE.test(code) ? await AdLink.findOne({ code }).lean().catch(() => null) : null;
    if (ad) {
        res.cookie(COOKIE, ad.code, cookieOptions());
        if ((req.cookies || {})[COOKIE] !== ad.code && !ROBOT.test(req.get('user-agent') || '')) {
            await AdLink.updateOne({ _id: ad._id }, { $inc: { visits: 1 }, $set: { lastVisitAt: new Date() } }).catch(() => {});
        }
    }
    // The platform's own marks (fbclid, ttclid...) go on to the page with the visitor
    const [path, hash = ''] = safeTarget(ad ? ad.target : '/').split('#');
    const query = req.originalUrl.split('?')[1] || '';
    res.redirect(302, `${path}${query ? (path.includes('?') ? '&' : '?') + query : ''}${hash ? `#${hash}` : ''}`);
}

// A page opened with utm_source or utm_campaign in its address
function remember(req, res, next) {
    if (req.method !== 'GET' || !/utm_(source|campaign)=/.test(req.originalUrl)) return next();
    const pick = (k) => (typeof req.query[k] === 'string' ? req.query[k].trim().slice(0, 80) : '');
    const source = pick('utm_source');
    const campaign = pick('utm_campaign');
    // an academy link's own advertisement is not replaced by the marks the platform adds to it
    const has = CODE_RE.test(String((req.cookies || {})[COOKIE] || ''));
    if ((source || campaign) && !has) res.cookie(COOKIE, `u.${Buffer.from(JSON.stringify([source, campaign])).toString('base64url')}`, cookieOptions());
    next();
}

// The advertisement of this visitor: { link, name, platform, at }, or null
async function read(req) {
    const value = String((req && req.cookies && req.cookies[COOKIE]) || '');
    if (!value) return null;
    if (value.startsWith('u.')) {
        try {
            const [source, campaign] = JSON.parse(Buffer.from(value.slice(2), 'base64url').toString('utf8'));
            const text = (v) => (typeof v === 'string' ? v.trim().slice(0, 80) : '');
            const name = text(campaign) || text(source);
            return name ? { link: null, name, platform: platformOf(source), at: new Date() } : null;
        } catch {
            return null;
        }
    }
    if (!CODE_RE.test(value)) return null;
    const ad = await AdLink.findOne({ code: value }).select('name platform').lean();
    return ad ? { link: ad._id, name: ad.name, platform: ad.platform, at: new Date() } : null;
}

module.exports = { COOKIE, landing, remember, read, platformOf, newCode };
