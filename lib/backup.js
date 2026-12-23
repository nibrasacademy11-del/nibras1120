// The encrypted backup of the whole database (the uploaded files live in it too). Written and read
// piece by piece, so its size never matters to the server's memory (23 Dec 2026).
//
// Format: "NIBRASBK1" | salt(16) | iv(12) | tag(16) | AES-256-GCM(gzip(EJSON lines))
// The first line says which database, when, and how many records of each kind.

const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const readline = require('readline');
const { Readable, Writable } = require('stream');
const { pipeline } = require('stream/promises');
const { EJSON } = require('bson');

const MAGIC = 'NIBRASBK1';
const TAG_AT = 37;
const HEAD = 53;
const DAILY = /^daily-[\w-]+-(\d{4}-\d{2}-\d{2})\.nbk$/;
const KEEP = 7;

const keyOf = (passphrase, salt) => crypto.scryptSync(passphrase, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

// BACKUP_DIR, or "Nibras-backups" beside the project, or in the home folder when that one is not writable
function backupDir() {
    const choices = process.env.BACKUP_DIR ? [process.env.BACKUP_DIR] : [path.join(__dirname, '..', '..', 'Nibras-backups'), path.join(os.homedir(), 'nibras-backups')];
    for (const dir of choices) {
        try {
            fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
            fs.accessSync(dir, fs.constants.W_OK);
            return dir;
        } catch { /* the next one */ }
    }
    throw new Error(`No folder to keep backups in: ${choices.join(', ')}`);
}

async function write(db, file, passphrase) {
    if (!passphrase || passphrase.length < 16) throw new Error('Set BACKUP_PASSPHRASE (16+ characters).');
    const names = (await db.listCollections().toArray()).filter((c) => c.type !== 'view' && !c.name.startsWith('system.')).map((c) => c.name);
    const counts = {};
    for (const n of names) counts[n] = await db.collection(n).countDocuments();
    async function* lines() {
        yield JSON.stringify({ meta: { db: db.databaseName, at: new Date().toISOString(), counts } });
        for (const c of names) {
            for await (const d of db.collection(c).find()) yield `\n${EJSON.stringify({ c, d }, { relaxed: false })}`;
        }
    }
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', keyOf(passphrase, salt), iv);
    // Under another name until it is whole: a half-written file is never taken for a backup
    const part = `${file}.part`;
    try {
        fs.writeFileSync(part, Buffer.concat([Buffer.from(MAGIC), salt, iv, Buffer.alloc(16)]), { mode: 0o600 });
        await pipeline(Readable.from(lines()), zlib.createGzip(), cipher, fs.createWriteStream(part, { flags: 'a' }));
        const fd = fs.openSync(part, 'r+');
        fs.writeSync(fd, cipher.getAuthTag(), 0, 16, TAG_AT);
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        fs.renameSync(part, file);
    } catch (err) {
        fs.rmSync(part, { force: true });
        throw err;
    }
    return { counts, size: fs.statSync(file).size };
}

function opened(file, passphrase) {
    const head = Buffer.alloc(HEAD);
    const fd = fs.openSync(file, 'r');
    fs.readSync(fd, head, 0, HEAD, 0);
    fs.closeSync(fd);
    if (head.subarray(0, 9).toString() !== MAGIC) throw new Error('Not a Nibras backup file.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyOf(passphrase, head.subarray(9, 25)), head.subarray(25, TAG_AT));
    decipher.setAuthTag(head.subarray(TAG_AT, HEAD));
    return decipher;
}

// Reads the whole file and proves it is complete and unchanged (and that the passphrase is right)
async function verify(file, passphrase) {
    await pipeline(fs.createReadStream(file, { start: HEAD }), opened(file, passphrase), new Writable({ write: (c, e, done) => done() }));
}

// Calls onMeta(meta) once, then onDoc(collection, document) for each record, in order
async function read(file, passphrase, { onMeta, onDoc }) {
    await verify(file, passphrase);
    const src = fs.createReadStream(file, { start: HEAD });
    const gunzip = zlib.createGunzip();
    const done = pipeline(src, opened(file, passphrase), gunzip);
    done.catch(() => {});
    let first = true;
    for await (const line of readline.createInterface({ input: gunzip, crlfDelay: Infinity })) {
        if (first) {
            first = false;
            if (onMeta) await onMeta(JSON.parse(line).meta);
            if (!onDoc) { src.destroy(); gunzip.destroy(); return; }
        } else if (line) {
            const { c, d } = EJSON.parse(line, { relaxed: false });
            await onDoc(c, d);
        }
    }
    await done;
}

// ---- the daily copies ----

const dayIn = (tz, now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

function listDaily(dir = backupDir()) {
    return fs.readdirSync(dir).filter((f) => DAILY.test(f)).sort().reverse().map((name) => {
        const s = fs.statSync(path.join(dir, name));
        return { name, day: name.match(DAILY)[1], size: s.size, at: s.mtime };
    });
}

// Today's copy, then only the newest ones are kept. Copies made by hand are never touched.
async function daily(db, passphrase, now = new Date()) {
    const dir = backupDir();
    const before = listDaily(dir);
    const day = dayIn('Africa/Cairo', now);
    const file = path.join(dir, `daily-${db.databaseName.replace(/[^\w-]/g, '_')}-${day}.nbk`);
    const free = fs.statfsSync(dir);
    const room = free.bavail * free.bsize;
    if (before[0] && room < before[0].size * 2 + 1024 ** 3) throw new Error(`Not enough free space for a backup (${Math.round(room / 1024 ** 2)} MB left).`);
    const out = await write(db, file, passphrase);
    await verify(file, passphrase);
    for (const old of listDaily(dir).slice(KEEP)) fs.rmSync(path.join(dir, old.name), { force: true });
    return { file, ...out };
}

module.exports = { write, read, verify, daily, listDaily, backupDir, dayIn, DAILY, KEEP };
