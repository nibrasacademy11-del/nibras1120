const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ObjectId, Binary } = require('bson');

const PASS = 'a-long-test-passphrase';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nibras-backup-'));
process.env.BACKUP_DIR = dir;
const backup = require('../lib/backup');

const fakeDb = (data) => ({
    databaseName: 'unit',
    listCollections: () => ({ toArray: async () => Object.keys(data).map((name) => ({ name, type: 'collection' })) }),
    collection: (n) => ({ countDocuments: async () => data[n].length, find: () => data[n] })
});
const id = new ObjectId();
const data = {
    customers: [{ _id: id, nameAr: 'عميل\nعلى سطرين', at: new Date('2026-12-01T10:00:00Z') }],
    'fs.chunks': Array.from({ length: 40 }, (_, n) => ({ _id: new ObjectId(), n, data: new Binary(Buffer.alloc(200 * 1024, n)) })),
    empty: []
};

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('a backup comes back exactly as it was, record by record', async () => {
    const file = path.join(dir, 'db-unit-1.nbk');
    const out = await backup.write(fakeDb(data), file, PASS);
    assert.deepEqual(out.counts, { customers: 1, 'fs.chunks': 40, empty: 0 });
    assert.ok(!fs.existsSync(`${file}.part`));
    assert.ok(!fs.readFileSync(file).includes('customers'), 'nothing readable in the file');
    let meta;
    const back = { customers: [], 'fs.chunks': [] };
    await backup.read(file, PASS, { onMeta: (m) => { meta = m; }, onDoc: (c, d) => { back[c].push(d); } });
    assert.equal(meta.db, 'unit');
    assert.deepEqual(meta.counts, out.counts);
    assert.equal(String(back.customers[0]._id), String(id));
    assert.equal(back.customers[0].nameAr, 'عميل\nعلى سطرين');
    assert.equal(+back.customers[0].at, +data.customers[0].at);
    assert.equal(back['fs.chunks'].length, 40);
    assert.equal(Buffer.compare(back['fs.chunks'][7].data.buffer, Buffer.alloc(200 * 1024, 7)), 0);
});

test('a wrong passphrase, a changed file and a cut file are refused', async () => {
    const file = path.join(dir, 'db-unit-2.nbk');
    await backup.write(fakeDb(data), file, PASS);
    await assert.rejects(backup.verify(file, 'another-long-passphrase'));
    const raw = fs.readFileSync(file);
    const changed = Buffer.from(raw);
    changed[changed.length - 20] ^= 1;
    fs.writeFileSync(file, changed);
    await assert.rejects(backup.read(file, PASS, { onDoc: () => assert.fail('no record is handed over from a changed file') }));
    fs.writeFileSync(file, raw.subarray(0, raw.length - 50));
    await assert.rejects(backup.verify(file, PASS));
    fs.writeFileSync(file, 'hello');
    await assert.rejects(backup.verify(file, PASS), /Not a Nibras backup/);
    await assert.rejects(backup.write(fakeDb(data), file, 'short'), /BACKUP_PASSPHRASE/);
});

test('one daily copy per day, the last 7 kept, copies made by hand never touched', async () => {
    const small = fakeDb({ customers: data.customers });
    fs.writeFileSync(path.join(dir, 'db-by-hand.nbk'), 'x');
    for (let d = 1; d <= 9; d++) await backup.daily(small, PASS, new Date(`2026-12-0${d}T05:00:00Z`));
    await backup.daily(small, PASS, new Date('2026-12-09T09:00:00Z'));
    const days = backup.listDaily().map((f) => f.day);
    assert.deepEqual(days, ['2026-12-09', '2026-12-08', '2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03']);
    assert.ok(fs.existsSync(path.join(dir, 'db-by-hand.nbk')));
});
