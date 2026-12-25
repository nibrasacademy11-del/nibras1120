// The database a tool works on. A database on another machine (the live one) is opened only with
// --production, so a tool tried on this computer cannot reach it by mistake. MONGO_URI may be given
// in front of the command; without it, .env.development is read, or .env with --production.
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');

const LOCAL = /^mongodb:\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:[/?]|$)/i;
const isLocal = (uri) => LOCAL.test(String(uri || ''));

async function connect(argv = process.argv) {
    const live = argv.includes('--production');
    const devEnv = path.join(__dirname, '..', '.env.development');
    if (!process.env.MONGO_URI) require('dotenv').config({ path: !live && fs.existsSync(devEnv) ? devEnv : path.join(__dirname, '..', '.env'), quiet: true });
    if (!live && !isLocal(process.env.MONGO_URI)) throw new Error('This is not a database on this computer. Add --production to work on the live one.');
    await mongoose.connect(process.env.MONGO_URI);
    return { live, apply: argv.includes('--apply') };
}

module.exports = { connect, isLocal };
