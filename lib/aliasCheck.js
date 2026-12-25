// Whether the academy's mailbox (EMAIL_USER) may send as an address (9 Dec 2026): signs in to the mail
// server and starts a message from that address, then cancels before anything is sent. Hostinger
// accepts an alias (forwarder) the mailbox owns and refuses any other address ("not owned by user").
const tls = require('tls');
const net = require('net');

function check(address, { timeoutMs = 20000 } = {}) {
    const host = process.env.EMAIL_HOST || 'smtp.hostinger.com';
    const user = process.env.EMAIL_USER || '';
    const pass = process.env.EMAIL_PASS || '';
    if (!user || !pass) return Promise.resolve({ ok: false, reason: 'not_configured' });
    return new Promise((resolve) => {
        let done = false;
        let buf = '';
        const steps = [];
        const finish = (r) => { if (done) return; done = true; try { sock.end('QUIT\r\n'); } catch (e) { /* closed */ } resolve(r); };
        const sock = tls.connect({ host, port: 465, servername: host, rejectUnauthorized: process.env.NODE_ENV === 'production' });
        sock.setTimeout(timeoutMs, () => finish({ ok: false, reason: 'timeout' }));
        sock.on('error', () => finish({ ok: false, reason: 'unreachable' }));
        const send = (line, expect, next) => steps.push({ line, expect, next });
        // the conversation, one reply per step
        send(null, 220, () => sock.write('EHLO nibras-ac.com\r\n'));
        send(null, 250, () => sock.write('AUTH LOGIN\r\n'));
        send(null, 334, () => sock.write(Buffer.from(user).toString('base64') + '\r\n'));
        send(null, 334, () => sock.write(Buffer.from(pass).toString('base64') + '\r\n'));
        send(null, 235, () => sock.write(`MAIL FROM:<${address}>\r\n`));
        send(null, 250, () => { sock.write('RSET\r\n'); finish({ ok: true }); });
        sock.on('data', (d) => {
            buf += d.toString('utf8');
            // a complete reply ends with a line "NNN text" (no dash after the code)
            const lines = buf.split('\r\n');
            const last = lines.slice(0, -1).reverse().find((l) => /^\d{3}[ ]/.test(l));
            if (!last) return;
            buf = '';
            const code = parseInt(last.slice(0, 3), 10);
            const step = steps.shift();
            if (!step) return;
            if (code !== step.expect) {
                const stage = steps.length;
                return finish({ ok: false, reason: stage <= 1 ? 'not_owned' : stage <= 2 ? 'system_login_failed' : 'smtp_error', code, message: last.slice(0, 160) });
            }
            step.next();
        });
    });
}

module.exports = { check, _net: net };
