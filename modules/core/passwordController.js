// (29 Dec 2026, the owner's request) The owner and the general manager give any account the password they
// choose, and read again the one that was given. A password the person chose alone cannot be read by
// anyone: only its one-way hash is stored. Every change and every look is written in the audit log.

const User = require('../../models/User');
const Customer = require('../../models/Customer');
const audit = require('../../lib/audit');
const P = require('../../lib/permissions');
const accountPassword = require('../../lib/accountPassword');
const { HttpError } = require('../../lib/http');
const { assertNotPrimaryOwner } = require('../../lib/owner');
const { addEvent } = require('../crm/service');

// The general manager never reaches a chairman's account, and nobody changes their own from here (their
// security page asks for the current password first)
async function target(req) {
    const user = await User.findById(req.params.id);
    if (!user || user.deletedAt) throw new HttpError(404, 'الحساب غير موجود. / Account not found.', 'NOT_FOUND');
    if (String(user._id) === String(req.user.id)) throw new HttpError(400, 'كلمة مرورك انت بتتغير من صفحة «الأمان». / Change your own password from the Security page.', 'SELF');
    if (P.isAdminRole(user.role)) {
        if (req.user.role !== 'super_admin') throw new HttpError(403, 'حساب رئيس مجلس الإدارة محدش يغيّره غيره. / Only a chairman changes a chairman’s account.', 'OWNER_ONLY');
        assertNotPrimaryOwner(user);
    }
    return user;
}

// POST /users/:id/password { password, mustChange }
exports.set = async (req, res) => {
    const user = await target(req);
    if (user.status === 'disabled') throw new HttpError(409, 'الحساب موقوف. / The account is disabled.', 'DISABLED');
    const password = accountPassword.typedPassword(req.body.password);
    if (!password) throw new HttpError(400, 'اكتب كلمة المرور الجديدة. / Type the new password.', 'PASSWORD_REQUIRED');
    const mustChange = req.body.mustChange === true;
    await accountPassword.givePassword(user, password, { mustChange, by: req.user.id, reason: 'password_set_by_management' });

    const file = await Customer.findOne({ user: user._id, status: { $ne: 'merged' } }).select('_id').lean();
    if (file) await addEvent(req, file._id, 'updated', `Website account password changed by ${req.user.name}`);
    await audit.record(req, { action: 'users.password_set', resource: 'users', resourceId: user._id, summary: `Password of ${user.email} changed by the management${mustChange ? ' (temporary)' : ''}` });
    // The person hears about it, without the password in the email
    await require('../../controllers/authController')._tellPasswordSet(req, user, { mustChange });
    res.json({ email: user.email, mustChange });
};

// GET /password-idea: a word that is easy to read out, for the phone app (nothing is saved)
exports.idea = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ password: accountPassword.temporaryPassword() });
};

// POST /users/:id/password/show: the password that was given, while it is still the one in use
exports.show = async (req, res) => {
    const user = await target(req);
    const password = accountPassword.keptPassword(user);
    await audit.record(req, { action: password ? 'users.password_shown' : 'users.password_not_kept', resource: 'users', resourceId: user._id, summary: `Password of ${user.email} ${password ? 'was shown' : 'asked for: chosen by its owner, cannot be shown'}` });
    if (!password) return res.json({ kept: false });
    const by = user.tempPasswordBy ? await User.findById(user.tempPasswordBy).select('name').lean() : null;
    res.json({ kept: true, password, mustChange: !!user.mustChangePassword, at: user.tempPasswordAt || null, by: by ? by.name : '' });
};
