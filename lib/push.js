// Alerts sent to the phone the moment they happen, through Google's Firebase (FCM HTTP v1).
// It works once the academy's Firebase key file is on the server and FCM_KEY_FILE in .env names it.
// Without it nothing is sent from here, and the app asks for its alerts by itself.
const fs = require('fs');
const jwt = require('jsonwebtoken');
const DeviceToken = require('../models/DeviceToken');

let key;   // undefined: not read yet, null: there is none
function account() {
    if (key !== undefined) return key;
    key = null;
    if (process.env.FCM_KEY_FILE) {
        try {
            const k = JSON.parse(fs.readFileSync(process.env.FCM_KEY_FILE, 'utf8'));
            if (k.project_id && k.client_email && k.private_key) key = k;
        } catch (e) { console.error('The Firebase key file could not be read:', e.message); }
    }
    return key;
}
const ready = () => !!account();

let access = { token: '', until: 0 };
async function accessToken() {
    if (access.until > Date.now() + 60000) return access.token;
    const k = account();
    const now = Math.floor(Date.now() / 1000);
    const assertion = jwt.sign({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, k.private_key, { algorithm: 'RS256' });
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(10000) });
    const d = await r.json();
    if (!r.ok) throw new Error(`Google refused the key: ${d.error || r.status}`);
    access = { token: d.access_token, until: Date.now() + d.expires_in * 1000 };
    return access.token;
}

// One saved notification, to every phone of its owner that wants this kind
async function send(n) {
    if (!ready()) return 0;
    const phones = await DeviceToken.find({ user: n.user, platform: 'android', off: { $ne: n.type } }).lean();
    if (!phones.length) return 0;
    const token = await accessToken();
    let sent = 0;
    await Promise.all(phones.map(async (p) => {
        const en = p.lang === 'en';
        const r = await fetch(`https://fcm.googleapis.com/v1/projects/${account().project_id}/messages:send`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: {
                token: p.token,
                notification: { title: (en && n.titleEn) || n.titleAr, body: (en && n.bodyEn) || n.bodyAr || '' },
                data: { link: n.link || '', id: String(n._id) },
                android: { priority: 'HIGH', notification: { channel_id: 'work', tag: String(n._id) } }
            } }),
            signal: AbortSignal.timeout(10000)
        });
        if (r.ok) { sent += 1; return; }
        // the app was removed from that phone
        if (r.status === 404 || r.status === 400) {
            const d = await r.json().catch(() => ({}));
            const code = JSON.stringify(d.error || {});
            if (r.status === 404 || /UNREGISTERED|registration token/i.test(code)) await DeviceToken.deleteOne({ _id: p._id });
        }
    }));
    return sent;
}

module.exports = { ready, send, _reset: () => { key = undefined; access = { token: '', until: 0 }; } };
