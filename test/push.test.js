// Alerts to iPhones through Apple's service, against a stand-in for it on this computer
const test = require('node:test');
const assert = require('node:assert/strict');
const http2 = require('http2');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const jwt = require('jsonwebtoken');

test('an alert reaches an iPhone, and a phone without the app is forgotten', async (t) => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nibras-push-')), 'key.p8');
    fs.writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    const got = [];
    const server = http2.createServer();
    server.on('stream', (s, h) => {
        let text = '';
        s.on('data', (d) => { text += d; });
        s.on('end', () => {
            got.push({ h, body: JSON.parse(text) });
            const gone = h[':path'].endsWith('old');
            s.respond({ ':status': gone ? 410 : 200 });
            s.end(gone ? '{"reason":"Unregistered"}' : '');
        });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const DeviceToken = require('../models/DeviceToken');
    const push = require('../lib/push');
    const was = { find: DeviceToken.find, del: DeviceToken.deleteOne, env: { ...process.env } };
    const removed = [];
    t.after(() => { DeviceToken.find = was.find; DeviceToken.deleteOne = was.del; process.env = was.env; push._reset(); server.close(); });

    delete process.env.FCM_KEY_FILE;
    push._reset();
    assert.deepEqual([push.ready(), push.readyIos()], [false, false]);
    assert.equal(await push.send({ _id: 'x', user: 'u' }), 0, 'nothing without a key');

    Object.assign(process.env, { APNS_KEY_FILE: file, APNS_KEY_ID: 'KEY1234567', APNS_TEAM_ID: 'TEAM123456', APNS_HOST: `http://127.0.0.1:${server.address().port}` });
    push._reset();
    assert.deepEqual([push.ready(), push.readyIos()], [false, true]);
    DeviceToken.deleteOne = async (q) => { removed.push(q._id); };
    DeviceToken.find = () => ({ lean: async () => [
        { _id: 1, platform: 'ios', token: 'aaa', lang: 'ar' }, { _id: 2, platform: 'ios', token: 'bbb', lang: 'en' }, { _id: 3, platform: 'ios', token: 'old', lang: 'ar' }, { _id: 4, platform: 'android', token: 'ccc', lang: 'ar' }
    ] });
    const sent = await push.send({ _id: 'n1', user: 'u', type: 'lecture_reminder', titleAr: 'محاضرتك بعد ساعة', titleEn: 'Your lecture is in an hour', bodyAr: 'القيادة', link: '/my-lectures' });
    assert.equal(sent, 2);
    for (const type of ['payment_reminder', 'quote_issued']) assert.equal(await push.send({ _id: 'n2', user: 'u', type, titleAr: 'x' }), 0, 'what is owed and price quotes stay off the phone');
    assert.deepEqual(removed, [3]);
    const by = Object.fromEntries(got.map((g) => [g.h[':path'].split('/').pop(), g]));
    assert.deepEqual(Object.keys(by).sort(), ['aaa', 'bbb', 'old']);
    assert.deepEqual(by.aaa.body, { aps: { alert: { title: 'محاضرتك بعد ساعة', body: 'القيادة' }, sound: 'default' }, body: { link: '/my-lectures', id: 'n1' } });
    assert.equal(by.bbb.body.aps.alert.title, 'Your lecture is in an hour');
    assert.equal(by.aaa.h['apns-topic'], 'com.nibrasac.app');
    const token = by.aaa.h.authorization.replace('bearer ', '');
    assert.equal(jwt.verify(token, publicKey, { algorithms: ['ES256'] }).iss, 'TEAM123456');
    assert.equal(jwt.decode(token, { complete: true }).header.kid, 'KEY1234567');
});
