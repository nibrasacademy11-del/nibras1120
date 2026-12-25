// Restores a backup made by tools/backup-now.js.
//
//   node tools/restore-backup.js <file.nbk> --check        decrypts and lists what is inside, writes nothing
//   node tools/restore-backup.js <file.nbk> --to-test      restores into the database in .env.development
//   node tools/restore-backup.js <file.nbk> --to-server    the move to the Hostinger server: restores into
//                                                         the server's own database (MONGO_URI in its .env,
//                                                         127.0.0.1 only), and only while that database is empty
//
// Restoring over a database that has data is deliberately not offered here.

const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');
const toServer = process.argv.includes('--to-server');
const devEnv = path.join(root, '.env.development');
if (toServer) require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
else if (fs.existsSync(devEnv)) require('dotenv').config({ path: devEnv, quiet: true });

const backup = require('../lib/backup');

async function main() {
    const file = process.argv[2];
    const mode = process.argv.includes('--to-test') || toServer ? 'restore' : 'check';
    if (!file || !fs.existsSync(file)) throw new Error('Usage: node tools/restore-backup.js <file.nbk> --check | --to-test | --to-server');
    const passphrase = process.env.BACKUP_PASSPHRASE;
    if (!passphrase) throw new Error('Set BACKUP_PASSPHRASE.');
    let meta;
    await backup.read(file, passphrase, { onMeta: (m) => { meta = m; } });
    console.log(`Backup of ${meta.db} taken ${meta.at}`);
    console.log(meta.counts);
    if (mode === 'check') return;

    const live = (() => {
        try {
            return (fs.readFileSync(path.join(root, '.env'), 'utf8').match(/^MONGO_URI=(.*)$/m) || [])[1]?.trim();
        } catch {
            return '';
        }
    })();
    if (toServer) {
        // the server's own database: on this machine, never a cloud address
        if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(process.env.MONGO_URI || '')) throw new Error('--to-server restores only into a database on this server (mongodb://127.0.0.1/...).');
    } else if (!process.env.MONGO_URI || process.env.MONGO_URI === live) throw new Error('.env.development must point at a TEST database.');
    const mongoose = require('mongoose');
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
    const db = mongoose.connection.db;
    if (toServer) {
        const existing = [];
        for (const { name } of await db.listCollections().toArray()) {
            if (!name.startsWith('system.') && await db.collection(name).estimatedDocumentCount()) existing.push(name);
        }
        if (existing.length) throw new Error(`The server database already has data (${existing.slice(0, 5).join(', ')}). Nothing was written.`);
    }
    // Read and written in small groups, so a large backup does not fill the memory
    let name = null;
    let group = [];
    const flush = async () => {
        if (group.length) await db.collection(name).insertMany(group, { ordered: false });
        group = [];
    };
    await backup.read(file, passphrase, {
        onDoc: async (c, d) => {
            if (c !== name) {
                await flush();
                name = c;
                await db.collection(c).deleteMany({});
            }
            group.push(d);
            if (group.length >= 200) await flush();
        }
    });
    await flush();
    for (const [c, expected] of Object.entries(meta.counts)) {
        const n = await db.collection(c).countDocuments();
        console.log(`${c}: ${n}${n === expected ? '' : `  (expected ${expected})`}`);
    }
    await mongoose.disconnect();
    console.log(toServer ? 'Restored into the server database. Start the app: it builds the indexes on its first start.' : 'Restored into the test database.');
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
