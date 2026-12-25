// A backup without installing MongoDB tools: every collection is exported to one compressed,
// encrypted file. The server makes one by itself every night (lib/scheduler.js); use this by hand
// before a migration or any large change.
//
//   node tools/backup-now.js                 backs up the database in .env.development
//   node tools/backup-now.js --production    backs up the live database in .env
//   ... --daily                              the nightly copy: one a day, the last 7 are kept
//
// The passphrase comes from BACKUP_PASSPHRASE (in the env file or the shell).
// Restore with: node tools/restore-backup.js <file> --to-test   (see docs/BACKUP-RESTORE.md)

const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');
const useProd = process.argv.includes('--production');
const envFile = path.join(root, useProd ? '.env' : '.env.development');
if (fs.existsSync(envFile)) require('dotenv').config({ path: envFile, quiet: true });

const mongoose = require('mongoose');
const backup = require('../lib/backup');

async function main() {
    const passphrase = process.env.BACKUP_PASSPHRASE;
    if (!passphrase || passphrase.length < 16) throw new Error('Set BACKUP_PASSPHRASE (16+ characters).');
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
    const db = mongoose.connection.db;
    if (process.argv.includes('--daily')) {
        const r = await backup.daily(db, passphrase);
        console.log(JSON.stringify({ ok: true, name: path.basename(r.file), size: r.size }));
        return;
    }
    console.log(`Database: ${mongoose.connection.host}/${db.databaseName} (${useProd ? 'LIVE' : 'test'})`);
    const file = path.join(backup.backupDir(), `db-${db.databaseName}-${new Date().toISOString().replace(/[:.]/g, '-')}.nbk`);
    const { counts, size } = await backup.write(db, file, passphrase);
    console.log(counts);
    console.log(`Saved ${(size / 1024 / 1024).toFixed(2)} MB to ${file}`);
}

main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
}).finally(() => mongoose.disconnect());
