// (10 Dec 2026) A team leader controls the team's customers in full: edits the files and moves a
// customer from one member of the team to another, but never to someone outside the team, and never
// touches another team's customers. Needs TEST_MONGO_URI.

const test = require('node:test');
const assert = require('node:assert/strict');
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

test('team leaders move their team\'s customers between team members', { skip }, async () => {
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
    const Team = require('../../models/Team');
    const Employee = require('../../models/Employee');
    const Customer = require('../../models/Customer');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (n, role) => User.create({ name: n, email: `tl-${n}-${tag}@test.local`, password: hash, role });
    const leader = await mk('leader', 'team_leader');
    const a = await mk('a', 'employee');
    const b = await mk('b', 'employee');
    const x = await mk('x', 'employee');
    const otherLead = await mk('olead', 'team_leader');
    const team = await Team.create({ nameAr: `فريق ${tag}`, leader: leader._id });
    const other = await Team.create({ nameAr: `فريق آخر ${tag}`, leader: otherLead._id });
    let n = 0;
    const emp = (u, t) => Employee.create({ user: u._id, employeeNo: `TL-${tag}-${n++}`, nameAr: u.name, team: t._id });
    await emp(leader, team); await emp(a, team); await emp(b, team); await emp(x, other); await emp(otherLead, other);
    const mine = await Customer.create({ customerNo: `NB-3${String(Date.now()).slice(-8)}`, internalId: `tl-a-${tag}`, nameAr: 'عميل الفريق', owner: a._id, team: team._id, status: 'lead', contact: { phone: '01000000001' } });
    const theirs = await Customer.create({ customerNo: `NB-2${String(Date.now()).slice(-8)}`, internalId: `tl-b-${tag}`, nameAr: 'عميل فريق تاني', owner: x._id, team: other._id, status: 'lead' });

    const login = async (u) => (await (await fetch(base + '/api/auth/app/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: u.email, password: pw }) })).json()).token;
    const call = async (token, method, url, body) => {
        const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
        return { status: r.status, data: await r.json().catch(() => null) };
    };

    try {
        const tl = await login(leader);
        const ta = await login(a);

        // the file opens for editing and moving
        const file = await call(tl, 'GET', `/api/v2/customers/${mine._id}`);
        assert.equal(file.status, 200);
        const perms = (file.data.item || file.data.customer || file.data).permissions;
        assert.equal(perms.canManage, true, 'the leader may move it');
        assert.equal(perms.canEdit, true, 'the leader may edit it');

        // from one member to another, inside the team
        const moved = await call(tl, 'POST', `/api/v2/customers/${mine._id}/transfer`, { to: String(b._id), reason: 'توزيع الفريق' });
        assert.equal(moved.status, 200, JSON.stringify(moved.data));
        assert.equal(String((await Customer.findById(mine._id).lean()).owner), String(b._id));
        // and back to the leader themself
        assert.equal((await call(tl, 'POST', `/api/v2/customers/${mine._id}/transfer`, { to: String(leader._id), reason: 'متابعة بنفسي' })).status, 200);
        // never to someone outside the team
        assert.equal((await call(tl, 'POST', `/api/v2/customers/${mine._id}/transfer`, { to: String(x._id), reason: 'برا الفريق' })).status, 403);
        // never another team's customer
        assert.ok([403, 404].includes((await call(tl, 'POST', `/api/v2/customers/${theirs._id}/transfer`, { to: String(a._id), reason: 'مش بتاعي' })).status));

        // several at once, shared evenly between members
        await Customer.updateOne({ _id: mine._id }, { $set: { owner: a._id } });
        const bulk = await call(tl, 'POST', '/api/v2/customers/assign', { customerIds: [String(mine._id)], strategy: 'even', employees: [String(b._id)] });
        assert.equal(bulk.status, 200, JSON.stringify(bulk.data));
        assert.equal(String((await Customer.findById(mine._id).lean()).owner), String(b._id));

        // a plain employee still cannot move customers
        assert.equal((await call(ta, 'POST', `/api/v2/customers/${mine._id}/transfer`, { to: String(a._id), reason: 'x' })).status, 403);
    } finally {
        await Customer.deleteMany({ _id: { $in: [mine._id, theirs._id] } });
        await Employee.deleteMany({ employeeNo: new RegExp(`^TL-${tag}-`) });
        await Team.deleteMany({ _id: { $in: [team._id, other._id] } });
        await User.deleteMany({ email: new RegExp(`tl-.*-${tag}@test.local`) });
        server.close();
        await mongoose.disconnect();
    }
});
