const jwt = require('jsonwebtoken');
const Session = require('../models/Session');
const LoginAttempt = require('../models/LoginAttempt');
const { getJwtSecret } = require('../middleware/auth');
const { clientIp, clientAgent } = require('./http');
const zones = require('./zones');

const SESSION_DAYS = 7;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const CHALLENGE_MS = 5 * 60 * 1000;

// Too many wrong passwords for one email from one address pause that address for that email, not the
// account (23 Dec 2026): before, anyone who knew an email could keep its owner out. Someone guessing
// from many addresses meets a second limit over all of them; it never stops an address that has
// signed in to the account before.
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const LOCK_AFTER_FAILURES = 10;
const LOCK_AFTER_FAILURES_ALL = 50;

// The staff cookie may be shared between staff.* and cms.* (STAFF_COOKIE_DOMAIN); lax still
// blocks cross-site form posts, since both are subdomains of the same site
// zone: the place the cookie is for, when not the one the request came in on (a staff member
// signing in on the website gets the staff cookie, shared with staff.* through its domain)
function cookieOptions(req, zone) {
    const z = zone || (req ? zones.zoneOf(req) : null);
    const domain = z ? zones.cookieDomain(z) : undefined;
    return {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        ...(domain ? { domain } : {})
    };
}

// The session cookie this request reads and writes: customers and staff never share one
const authCookieName = (req) => zones.cookieName(zones.zoneOf(req));

// The phone app (8 Dec 2026) sends its session as "Authorization: Bearer <token>" instead of a
// cookie; it keeps the token in the phone's secure store. Bearer tokens are never sent by a
// browser on its own, so they need no cross-site protection.
function bearerToken(req) {
    const h = req && req.headers && req.headers.authorization;
    const m = typeof h === 'string' ? /^Bearer\s+([A-Za-z0-9._-]{20,2000})$/.exec(h.trim()) : null;
    return m ? m[1] : undefined;
}
const isMobile = (req) => !!bearerToken(req);
const readAuthToken = (req) => bearerToken(req) || (req.cookies ? req.cookies[authCookieName(req)] : undefined);

// The phone app stays signed in longer (the phone's lock and the app's own lock protect it)
const MOBILE_DAYS = 30;

// mobile: no cookie; the token is returned (session.token) for the app to keep
async function startSession(req, res, user, { twoFactor = false, zone, mobile = false } = {}) {
    const days = mobile ? MOBILE_DAYS : SESSION_DAYS;
    const session = await Session.create({
        user: user._id,
        ip: clientIp(req),
        userAgent: mobile ? `Nibras app · ${clientAgent(req)}`.slice(0, 300) : clientAgent(req),
        twoFactor,
        expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    });
    const token = jwt.sign(
        { id: String(user._id), tv: user.tokenVersion || 0, sid: String(session._id) },
        getJwtSecret(),
        { expiresIn: `${days}d` }
    );
    if (mobile) {
        session.token = token;
        return session;
    }
    res.cookie(zone ? zones.cookieName(zone) : authCookieName(req), token, { ...cookieOptions(req, zone), maxAge: SESSION_MS });
    return session;
}

async function endSession(sid, reason = 'signed_out') {
    if (!sid) return;
    await Session.updateOne({ _id: sid, revokedAt: null }, { revokedAt: new Date(), revokedReason: reason });
}

async function revokeAllSessions(userId, { except, reason = 'revoked' } = {}) {
    const filter = { user: userId, revokedAt: null };
    if (except) filter._id = { $ne: except };
    const r = await Session.updateMany(filter, { revokedAt: new Date(), revokedReason: reason });
    return r.modifiedCount || 0;
}

// A short-lived proof that the password was right, exchanged for a session with a 2FA code
function setChallenge(res, user) {
    const token = jwt.sign(
        { id: String(user._id), tv: user.tokenVersion || 0, purpose: '2fa' },
        getJwtSecret(),
        { expiresIn: Math.floor(CHALLENGE_MS / 1000) }
    );
    res.cookie('nibras_2fa', token, { ...cookieOptions(), maxAge: CHALLENGE_MS });
}

function readChallenge(req) {
    const token = req.cookies.nibras_2fa;
    if (!token) return null;
    try {
        const payload = jwt.verify(token, getJwtSecret());
        return payload.purpose === '2fa' ? payload : null;
    } catch (e) {
        return null;
    }
}

function clearChallenge(res) {
    res.clearCookie('nibras_2fa', cookieOptions());
}

function clearAuthCookie(req, res) {
    res.clearCookie(authCookieName(req), cookieOptions(req));
}

async function logAttempt(req, { email, user, success, reason }) {
    try {
        await LoginAttempt.create({
            email: email || '',
            user: user ? user._id || user : null,
            success,
            reason,
            ip: clientIp(req),
            userAgent: clientAgent(req)
        });
    } catch (err) {
        console.error('Login attempt log failed:', err.message);
    }
}

async function isLocked(req, email) {
    if (!email) return false;
    const ip = clientIp(req);
    const wrong = { email, success: false, reason: { $in: ['bad_password', '2fa_failed'] }, at: { $gt: new Date(Date.now() - LOCK_WINDOW_MS) } };
    if (await LoginAttempt.countDocuments({ ...wrong, ip }) >= LOCK_AFTER_FAILURES) return true;
    if (await LoginAttempt.countDocuments(wrong) < LOCK_AFTER_FAILURES_ALL) return false;
    return !(await LoginAttempt.exists({ email, success: true, ip }));
}

module.exports = {
    bearerToken,
    isMobile,
    MOBILE_DAYS,
    cookieOptions,
    startSession,
    endSession,
    revokeAllSessions,
    setChallenge,
    readChallenge,
    clearChallenge,
    clearAuthCookie,
    authCookieName,
    readAuthToken,
    logAttempt,
    isLocked,
    LOCK_AFTER_FAILURES,
    LOCK_AFTER_FAILURES_ALL
};
