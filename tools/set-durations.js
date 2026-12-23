// Sets the study period of every program of a type (23 Dec 2026): professional master's 6 months,
// professional doctorate one year, professional diploma one month. Courses are not touched, and
// nothing but the period changes. Without --apply it only lists what would change.
//
//   node tools/set-durations.js [--apply] [--production]
//
// It uses MONGO_URI from the environment (.env.development first, like server.js; --production
// uses .env).

const path = require('path');
const fs = require('fs');
const devEnv = path.join(__dirname, '..', '.env.development');
require('dotenv').config({ path: fs.existsSync(devEnv) && !process.argv.includes('--production') ? devEnv : path.join(__dirname, '..', '.env'), quiet: true });

const mongoose = require('mongoose');
const Course = require('../models/Course');

const DURATIONS = {
    master: { duration: '6 أشهر', durationEn: '6 months' },
    phd: { duration: 'سنة واحدة', durationEn: 'One year' },
    diploma: { duration: 'شهر واحد', durationEn: 'One month' }
};

async function main() {
    const apply = process.argv.includes('--apply');
    await mongoose.connect(process.env.MONGO_URI);
    for (const [type, set] of Object.entries(DURATIONS)) {
        const filter = { type, $or: [{ duration: { $ne: set.duration } }, { durationEn: { $ne: set.durationEn } }] };
        const before = await Course.aggregate([{ $match: filter }, { $group: { _id: '$duration', n: { $sum: 1 } } }]);
        const total = before.reduce((s, b) => s + b.n, 0);
        console.log(`${type}: ${total} to change (${before.map((b) => `"${b._id}" x${b.n}`).join(', ') || 'none'}) -> "${set.duration}" / "${set.durationEn}"`);
        if (apply && total) console.log(`  changed ${(await Course.updateMany(filter, { $set: set })).modifiedCount}`);
    }
    if (!apply) console.log('Nothing was written. Add --apply to write.');
}

if (require.main === module) {
    main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
}

module.exports = { DURATIONS };
