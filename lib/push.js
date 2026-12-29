// Alerts sent to the phone the moment they happen. Android goes through Google's Firebase (FCM HTTP
// v1) and works once FCM_KEY_FILE in .env names the academy's Firebase key file on the server; iPhone
// goes to Apple directly (APNs) and works once APNS_KEY_FILE, APNS_KEY_ID and APNS_TEAM_ID are set.
// Without a key nothing is sent for that kind of phone, and the app asks for its alerts by itself.
const fs = require('fs');
const http2 = require('http2');
const jwt = require('jsonwebtoken');
const DeviceToken = require('../models/DeviceToken');
const { ZONE } = require('./cairoDay');

const APP_ID = 'com.nibrasac.app';
const WAIT = 10000;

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
let apple;
function appleKey() {
    if (apple !== undefined) return apple;
    apple = null;
    const { APNS_KEY_FILE: file, APNS_KEY_ID: id, APNS_TEAM_ID: team } = process.env;
    if (file && id && team) {
        try { apple = { pem: fs.readFileSync(file, 'utf8'), id, team }; } catch (e) { console.error('The Apple alerts key file could not be read:', e.message); }
    }
    return apple;
}
const ready = () => !!account();
const readyIos = () => !!appleKey();

let access = { token: '', until: 0 };
async function accessToken() {
    if (access.until > Date.now() + 60000) return access.token;
    const k = account();
    const now = Math.floor(Date.now() / 1000);
    const assertion = jwt.sign({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, k.private_key, { algorithm: 'RS256' });
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(WAIT) });
    const d = await r.json();
    if (!r.ok) throw new Error(`Google refused the key: ${d.error || r.status}`);
    access = { token: d.access_token, until: Date.now() + d.expires_in * 1000 };
    return access.token;
}
// Apple wants its token renewed at least every hour, and not more often than every 20 minutes
let bearer = { token: '', until: 0 };
function appleToken() {
    if (bearer.until > Date.now()) return bearer.token;
    const k = appleKey();
    bearer = { token: jwt.sign({ iss: k.team, iat: Math.floor(Date.now() / 1000) }, k.pem, { algorithm: 'ES256', keyid: k.id }), until: Date.now() + 45 * 60 * 1000 };
    return bearer.token;
}

const words = (n, p) => { const en = p.lang === 'en'; return { title: (en && n.titleEn) || n.titleAr, body: (en && n.bodyEn) || n.bodyAr || '' }; };
const hour = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', hourCycle: 'h23' });
// "No sound after work", 6 pm to 9 am, for a phone that asked for it
const silent = (p) => { if (!p.quiet) return false; const h = Number(hour.format(new Date())); return h >= 18 || h < 9; };
const forget = (p) => DeviceToken.deleteOne({ _id: p._id });   // the app was removed from that phone

async function toAndroid(n, phones) {
    const token = await accessToken();
    const done = await Promise.all(phones.map(async (p) => {
        const r = await fetch(`https://fcm.googleapis.com/v1/projects/${account().project_id}/messages:send`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: {
                token: p.token,
                notification: words(n, p),
                // the app's alerts library reads what goes with an alert from "body", open or closed
                data: { body: JSON.stringify({ link: n.link || '', id: String(n._id) }) },
                android: { priority: 'HIGH', notification: { channel_id: silent(p) ? 'quiet' : 'work', tag: String(n._id) } }
            } }),
            signal: AbortSignal.timeout(WAIT)
        });
        if (r.ok) return 1;
        if (r.status === 404 || r.status === 400) {
            const d = await r.json().catch(() => ({}));
            if (r.status === 404 || /UNREGISTERED|registration token/i.test(JSON.stringify(d.error || {}))) await forget(p);
        }
        return 0;
    }));
    return done.reduce((a, b) => a + b, 0);
}

function toIphone(n, phones) {
    return new Promise((resolve, reject) => {
        const line = http2.connect(process.env.APNS_HOST || 'https://api.push.apple.com');
        const timer = setTimeout(() => line.destroy(new Error('Apple did not answer in time')), WAIT);
        line.on('error', (e) => { clearTimeout(timer); reject(e); });
        const one = (p) => new Promise((done) => {
            const req = line.request({
                ':method': 'POST', ':path': `/3/device/${encodeURIComponent(p.token)}`, authorization: `bearer ${appleToken()}`,
                'apns-topic': APP_ID, 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-collapse-id': String(n._id)
            });
            let status = 0, text = '';
            req.setEncoding('utf8');
            req.on('response', (h) => { status = h[':status']; });
            req.on('data', (d) => { text += d; });
            req.on('error', () => done(0));
            req.on('end', async () => {
                if (status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(text)) await forget(p);
                else if (status !== 200) console.error('Apple refused an alert:', status, text.slice(0, 120));
                done(status === 200 ? 1 : 0);
            });
            // the app reads the link and the id from "body", as it does from its own alerts
            req.end(JSON.stringify({ aps: { alert: words(n, p), ...(silent(p) ? {} : { sound: 'default' }) }, body: { link: n.link || '', id: String(n._id) } }));
        });
        Promise.all(phones.map(one)).then((r) => { clearTimeout(timer); line.close(); resolve(r.reduce((a, b) => a + b, 0)); });
    });
}

// One saved notification, to every phone of its owner that wants this kind
// The phone app sells nothing (the stores do not allow it), so what is owed and price quotes stay on
// the website and in the email. Only customers get these two.
const WEB_ONLY = ['payment_reminder', 'quote_issued'];

// Which phones want this kind of alert. An offer goes only to the version downloaded from the academy's
// website: the one in the stores sells nothing and says nothing of prices.
const wants = (type) => ({ off: { $ne: type }, ...(type === 'offer' ? { channel: 'site' } : {}) });

async function send(n) {
    if ((!ready() && !readyIos()) || WEB_ONLY.includes(n.type)) return 0;
    const phones = await DeviceToken.find({ user: n.user, ...wants(n.type) }).lean();
    const of = (kind) => phones.filter((p) => p.platform === kind);
    const work = [];
    if (ready() && of('android').length) work.push(toAndroid(n, of('android')));
    if (readyIos() && of('ios').length) work.push(toIphone(n, of('ios')));
    const done = await Promise.allSettled(work);
    const failed = done.find((x) => x.status === 'rejected');
    if (failed) throw failed.reason;
    return done.reduce((a, x) => a + x.value, 0);
}

module.exports = { wants, ready, readyIos, send, _reset: () => { key = undefined; apple = undefined; access = { token: '', until: 0 }; bearer = { token: '', until: 0 }; } };
