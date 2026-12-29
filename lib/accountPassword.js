// A password somebody else gives an account (a temporary one, or one the management chose). The sign-in
// only ever compares a one-way hash; next to it a copy is kept encrypted (lib/fieldCrypto), so the staff
// can read it to the person again. The copy is erased the moment the person chooses their own password
// (securityController.changePassword, authController.resetPassword), which nobody can read.

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const fieldCrypto = require('./fieldCrypto');
const sessions = require('./sessions');
const { HttpError } = require('./http');

const MIN = 8;
const MAX = 64;

// Easy to read aloud on the phone: no 0/O, 1/l/I
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function temporaryPassword(length = 10) {
    const bytes = crypto.randomBytes(length);
    let out = '';
    for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
    return out;
}

// What was typed, checked; '' when nothing was
function typedPassword(value) {
    const password = typeof value === 'string' ? value.trim() : '';
    if (password && (password.length < MIN || password.length > MAX)) throw new HttpError(400, `كلمة المرور من ${MIN} لـ ${MAX} حرف أو رقم. / The password must be ${MIN} to ${MAX} characters.`, 'WEAK_PASSWORD');
    return password;
}

// The fields a given password sets, for a new account or an existing one
async function givenPassword(password, { mustChange, by }) {
    return {
        password: await bcrypt.hash(password, 10),
        mustChangePassword: mustChange,
        tempPasswordEnc: fieldCrypto.encrypt(password),
        tempPasswordAt: new Date(),
        tempPasswordBy: by || null
    };
}

// Gives an existing account a password: the old one stops, and every device signed in with it is signed out
async function givePassword(user, password, { mustChange, by, reason }) {
    Object.assign(user, await givenPassword(password, { mustChange, by }));
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await sessions.revokeAllSessions(user._id, { reason });
}

// The copy that is kept, or '' once the person chose their own
function keptPassword(user) {
    if (!user || !user.tempPasswordEnc) return '';
    try { return fieldCrypto.decrypt(user.tempPasswordEnc) || ''; } catch { return ''; }
}

module.exports = { temporaryPassword, typedPassword, givenPassword, givePassword, keptPassword, MIN, MAX };
