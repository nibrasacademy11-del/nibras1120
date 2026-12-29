const mongoose = require('mongoose');
const { ROLES, LEGACY_ROLES } = require('../lib/permissions');

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    password: { type: String, required: true },
    // student and user are the roles of accounts created before the management system; both are customers
    role: { type: String, enum: [...ROLES, ...Object.keys(LEGACY_ROLES)], default: 'student' },
    // A disabled account cannot sign in, and its records stay for transfer to another employee
    status: { type: String, enum: ['active', 'disabled'], default: 'active', index: true },
    // Set when an employee was deleted for good (24 Dec 2026): only the name is left, for old receipts and
    // salary sheets. Never signs in and never appears in a list of accounts.
    deletedAt: { type: Date, default: null },
    // The customer asked to delete their account (28 Dec 2026): it is erased on dueAt, 30 days later,
    // unless they cancel (modules/core/accountDeletion.js)
    deletion: { requestedAt: { type: Date, default: null }, dueAt: { type: Date, default: null }, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null } },   // by: the management, not the customer
    // The academy's primary owner (info@nibras-ac.com). Set only by tools/promote-super-admin.js
    // --primary on the server, never from the portal; nobody can demote, disable or delete it there.
    // The role decides permissions; this flag only adds protection (the email alone proves nothing).
    isPrimaryOwner: { type: Boolean, default: false, index: true },
    // Extra permissions the owner gave this person on top of their role ({ key, scope } pairs).
    // Only the owner changes them (roles.manage); they add access, never remove it.
    extraGrants: { type: [{ key: String, scope: { type: String, enum: ['own', 'team', 'department', 'all'] }, _id: false }], default: [] },
    enrolledCourses: [{ type: String }],
    // Bumped to sign the user out everywhere: issued tokens carry the value they were signed with
    tokenVersion: { type: Number, default: 0 },
    resetPasswordToken: String,
    resetPasswordExpire: Date,
    // Set when the person opens the link emailed after signing up (or resets the password by email,
    // which proves the same). Accounts from before this field simply have it empty.
    emailVerifiedAt: { type: Date, default: null },
    emailVerifyToken: String,            // sha256 of the emailed token
    emailVerifyExpire: Date,
    twoFactor: {
        enabled: { type: Boolean, default: false },
        secretEnc: { type: String, default: '' },        // encrypted with lib/fieldCrypto
        pendingSecretEnc: { type: String, default: '' }, // set during enrollment, until the first code is confirmed
        lastStep: { type: Number, default: -1 },         // last accepted time step, blocks code replay
        recoveryCodes: [{ type: String }],               // sha256 hashes, each usable once
        enabledAt: Date
    },
    // Set for accounts created with a temporary password; the portal asks for a new one first
    mustChangePassword: { type: Boolean, default: false },
    // The password somebody gave this account (1 Dec 2026), encrypted so it can be read to the person
    // until they choose their own. A temporary one (mustChangePassword) is shown to the staff of the
    // customer's file; one the management chose, to the owner and the general manager only (29 Dec 2026).
    // Cleared when the person changes it; a password they chose themselves is never readable by anyone.
    tempPasswordEnc: { type: String, default: '' },
    tempPasswordAt: { type: Date, default: null },
    tempPasswordBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // A staff member's personal sign-up link (/r/<code>): customers who sign up through it are theirs
    refCode: { type: String, default: undefined, index: { unique: true, sparse: true } },
    // A staff member's own WhatsApp number (digits with the country code, 9 Dec 2026). Visitors who came
    // through their link reach this number from the website's WhatsApp buttons.
    whatsapp: { type: String, default: '' },
    // A team leader's (or higher) own mailbox on the academy's domain, for emailing customers from the
    // portal under their own name (9 Dec 2026). The password is encrypted (lib/fieldCrypto) and never read.
    mailbox: {
        address: { type: String, default: '' },
        // mailbox: their own mailbox and password; alias: a forwarder of the academy's mailbox (9 Dec 2026)
        mode: { type: String, enum: ['mailbox', 'alias'], default: 'mailbox' },
        passEnc: { type: String, default: '', select: false },
        connectedAt: { type: Date, default: null }
    },
    // when they agreed to the rules of the groups' conversations, in the phone app
    chatRulesAt: { type: Date, default: null },
    lastLoginAt: Date
}, { timestamps: true });

// Fields never sent to the browser
userSchema.statics.PRIVATE_FIELDS = '-password -mailbox.passEnc -tempPasswordEnc -resetPasswordToken -resetPasswordExpire -emailVerifyToken -emailVerifyExpire -tokenVersion -twoFactor';

module.exports = mongoose.model('User', userSchema);
