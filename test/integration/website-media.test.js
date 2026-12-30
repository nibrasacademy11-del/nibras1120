// (9 Dec 2026) Website uploads are kept exactly as uploaded (no shrinking), at any size (GridFS,
// past the 16MB record limit), PDFs (brochures) included, served whole or in ranges; customer
// documents past 4MB are accepted; the clean-up never removes a file something on the site uses.
// Needs TEST_MONGO_URI.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const TEST_URI = process.env.TEST_MONGO_URI;
function liveUri() {
    try {
        const m = fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8').match(/^MONGO_URI=(.*)$/m);
        return m ? m[1].trim() : '';
    } catch {
        return '';
    }
}
const skip = !TEST_URI ? 'TEST_MONGO_URI is not set' : TEST_URI === liveUri() ? 'TEST_MONGO_URI is the live database: refusing to run' : false;

test('website media at full quality and any size; large customer documents', { skip }, async () => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    process.env.EMAIL_USER = '';
    process.env.EMAIL_PASS = '';
    process.env.ADMIN_EMAIL = '';
    process.env.ADMIN_PASSWORD = '';
    process.env.MAIL_CAPTURE = '1';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const User = require('../../models/User');
    const Media = require('../../models/Media');
    const Customer = require('../../models/Customer');
    const Article = require('../../models/Article');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const owner = await User.create({ name: 'Owner', email: `wm-owner-${tag}@test.local`, password: await bcrypt.hash(pw, 10), role: 'super_admin' });
    const cust = await Customer.create({ customerNo: `NB-4${String(Date.now()).slice(-8)}`, internalId: `wm-a-${tag}`, nameAr: 'عميل الملفات', owner: owner._id, status: 'customer' });
    const token = (await (await fetch(base + '/api/auth/app/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: owner.email, password: pw }) })).json()).token;
    const auth = { Authorization: `Bearer ${token}` };
    const made = [];

    const send = async (url, field, buf, name, type) => {
        const fd = new FormData();
        fd.append(field, new Blob([buf], { type }), name);
        const r = await fetch(base + url, { method: 'POST', headers: auth, body: fd });
        return { status: r.status, data: await r.json().catch(() => null) };
    };
    // a real PNG header followed by 20MB of noise: bigger than one database record can hold
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), crypto.randomBytes(20 * 1024 * 1024)]);
    const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), crypto.randomBytes(5 * 1024 * 1024)]);

    try {
        // a 20MB image is kept byte for byte
        const up = await send('/api/admin/media', 'image', png, 'brochure-design.png', 'image/png');
        assert.equal(up.status, 201, JSON.stringify(up.data));
        assert.equal(up.data.size, png.length);
        const id = up.data.url.split('/').pop();
        made.push(id);
        const back = Buffer.from(await (await fetch(base + up.data.url)).arrayBuffer());
        assert.equal(back.length, png.length);
        assert.ok(back.equals(png), 'the same bytes, not shrunk or recompressed');
        // a range (how big files open quickly)
        const part = await fetch(base + up.data.url, { headers: { Range: 'bytes=0-7' } });
        assert.equal(part.status, 206);
        assert.ok(Buffer.from(await part.arrayBuffer()).equals(png.subarray(0, 8)));

        // a PDF brochure
        const p = await send('/api/admin/media', 'image', pdf, 'كتيب البرنامج.pdf', 'application/pdf');
        assert.equal(p.status, 201, JSON.stringify(p.data));
        assert.equal(p.data.mimetype, 'application/pdf');
        made.push(p.data.url.split('/').pop());
        const pr = await fetch(base + p.data.url);
        assert.equal(pr.headers.get('content-type'), 'application/pdf');
        assert.equal(Number(pr.headers.get('content-length')), pdf.length);
        await pr.arrayBuffer();

        // anything that is not an image, a PDF or an MP4 is refused
        assert.equal((await send('/api/admin/media', 'image', Buffer.from('hello world, not an image'), 'x.txt', 'text/plain')).status, 400);

        // an iPhone's HEIC picture is not kept as a video
        assert.equal((await send('/api/admin/media', 'image', Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), crypto.randomBytes(500)]), 'IMG_1.HEIC', 'image/heic')).status, 400);

        // a customer document past the old 4MB limit
        const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(9 * 1024 * 1024)]);
        const doc = await send(`/api/v2/customers/${cust._id}/documents`, 'file', big, 'passport.pdf', 'application/pdf');
        assert.equal(doc.status, 201, JSON.stringify(doc.data));
        const docId = doc.data.item._id || doc.data.item.id;
        const dl = await fetch(`${base}/api/v2/documents/${docId}/versions/1`, { headers: auth });
        if (dl.status === 404) {
            const alt = await fetch(`${base}/api/v2/documents/${docId}/download`, { headers: auth });
            assert.equal(alt.status, 200);
            assert.ok(Buffer.from(await alt.arrayBuffer()).equals(big));
        } else {
            assert.equal(dl.status, 200);
            assert.ok(Buffer.from(await dl.arrayBuffer()).equals(big));
        }

        // the clean-up: a week-old file used by an article stays; an unused one goes
        const usedMedia = await Media.findById(id);
        const unused = await Media.findById(p.data.url.split('/').pop());
        await Media.collection.updateMany({ _id: { $in: [usedMedia._id, unused._id] } }, { $set: { createdAt: new Date(Date.now() - 8 * 864e5) } });
        const art = await Article.collection.insertOne({ titleAr: `مقال ${tag}`, slug: `wm-${tag}`, image: up.data.url, status: 'draft', createdAt: new Date() });
        const again = await send('/api/admin/media', 'image', Buffer.concat([png.subarray(0, 8), crypto.randomBytes(1000)]), 'small.png', 'image/png');
        made.push(again.data.url.split('/').pop());
        for (let i = 0; i < 40 && (await Media.exists({ _id: unused._id })); i += 1) await new Promise((r) => setTimeout(r, 250));
        assert.ok(await Media.exists({ _id: usedMedia._id }), 'the article\'s picture is kept');
        assert.equal(await Media.exists({ _id: unused._id }), null, 'the unused file is removed');
        await Article.collection.deleteOne({ _id: art.insertedId });
    } finally {
        const grid = require('../../lib/gridStore');
        for (const m of await Media.find({ _id: { $in: made } }).lean()) { if (m.gridId) await grid.remove(m.gridId); }
        await Media.deleteMany({ _id: { $in: made } });
        await mongoose.connection.db.collection('customerdocuments').deleteMany({ customer: cust._id });
        await Customer.deleteMany({ _id: cust._id });
        await User.deleteMany({ _id: owner._id });
        server.close();
        await mongoose.disconnect();
    }
});
