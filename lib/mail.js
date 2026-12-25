// One place that sends the academy's emails. Without SMTP settings nothing is sent and the
// caller is told so. Outside production, messages can also be kept for checking:
//   MAIL_CAPTURE=1      keeps the last 200 in memory (tests read mail.outbox)
//   MAIL_OUTBOX_DIR=... writes each one as an .html file (the local demo opens them)

const fs = require('fs');
const path = require('path');
const { isMailConfigured, createTransporter } = require('../config/mailer');

const outbox = [];
const production = () => process.env.NODE_ENV === 'production';

// true when the message was kept for checking (never in production)
function keep(message) {
    if (production()) return false;
    let kept = false;
    if (process.env.MAIL_CAPTURE === '1') {
        kept = true;
        outbox.push(message);
        if (outbox.length > 200) outbox.shift();
    }
    const dir = process.env.MAIL_OUTBOX_DIR;
    if (dir) {
        try {
            fs.mkdirSync(dir, { recursive: true });
            const stamp = message.at.toISOString().replace(/[:.]/g, '-');
            const safe = String(message.kind || 'mail').replace(/[^a-z0-9_-]/gi, '');
            fs.writeFileSync(path.join(dir, `${stamp}-${safe}.html`), `<!-- to: ${message.to} | ${message.subject} -->\n${message.html || message.text}`);
            kept = true;
        } catch (e) {
            console.error('Could not keep the email:', e.message);
        }
    }
    return kept;
}

// Returns { sent, kept, reason }. kept: held for checking outside production (counts as delivered
// there). Never throws: an email that fails must not undo the work that triggered it.
// bcc: many people in one message (lecture reminders); each sees only their own address
const LOGO = require('path').join(__dirname, '..', 'assets', 'img', 'email-logo.png');

// sender: { address, pass, name } sends from a staff member's own mailbox (their name and address),
// replies going back to them. Without pass (9 Dec 2026) the address is an alias (forwarder) of the
// academy's mailbox: it goes out through that mailbox under the alias's name and address, and the
// mail server refuses any address the mailbox does not own. Outside production it is only kept.
async function send({ to, bcc, subject, html, text, kind = 'mail', fromName = 'أكاديمية نبراس', sender = null }) {
    if (!to && !(bcc && bcc.length)) return { sent: false, reason: 'no_address' };
    const kept = keep({ to: to || process.env.EMAIL_USER || '', bcc, subject, html, text, kind, at: new Date(), ...(sender ? { from: sender.address } : {}) });
    if (sender && !production()) return { sent: false, kept, reason: 'not_production' };
    // an alias (no password of its own) goes out through the academy's mailbox, which owns it
    if ((!sender || !sender.pass) && !isMailConfigured()) return { sent: false, kept, reason: 'not_configured' };
    try {
        // the academy's logo travels inside the email (cid), so it shows even where outside images are blocked
        const attachments = html && html.includes('cid:nibras-logo') ? [{ filename: 'nibras.png', path: LOGO, cid: 'nibras-logo' }] : undefined;
        const transporter = sender && sender.pass ? createTransporter({ user: sender.address, pass: sender.pass }) : createTransporter();
        const from = sender ? { name: String(sender.name).replace(/[\r\n]/g, ' '), address: sender.address } : `"${fromName}" <${process.env.EMAIL_USER}>`;
        await transporter.sendMail({ from, ...(sender ? { replyTo: sender.address } : {}), to: to || process.env.EMAIL_USER, bcc, subject, html, text, attachments });
        return { sent: true, kept };
    } catch (e) {
        console.error(`Email "${kind}" to ${to} failed:`, e.message);
        return { sent: false, kept, reason: 'failed' };
    }
}

// Reached the person, or was held for checking in a test or the demo
const delivered = (r) => !!(r && (r.sent || r.kept));

module.exports = { send, delivered, outbox, isMailConfigured };
