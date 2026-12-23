// Sets the price of every program of a type, in Saudi riyals (23 Dec 2026): professional master's
// 4,000 with everything included, professional doctorate 6,500, diploma 2,500, and a course 1,200 with
// the certificate delivered to the door or 800 with the PDF certificate only. Nothing but the prices
// changes, and what customers already owe in the CRM stays as it was agreed.
// Without --apply it only lists what would change.
//
//   node tools/set-prices.js [--apply] [--production]
//
// It uses MONGO_URI from the environment (.env.development first, like server.js; --production
// uses .env).

const path = require('path');
const fs = require('fs');
const devEnv = path.join(__dirname, '..', '.env.development');
require('dotenv').config({ path: fs.existsSync(devEnv) && !process.argv.includes('--production') ? devEnv : path.join(__dirname, '..', '.env'), quiet: true });

const mongoose = require('mongoose');
const Course = require('../models/Course');

const NOTHING = { pdfPrice: 0, priceNoteAr: '', priceNoteEn: '' };
const PRICES = {
    master: { ...NOTHING, currency: 'SAR', price: 4000, priceNoteAr: 'السعر شامل كل شيء', priceNoteEn: 'Everything included' },
    phd: { ...NOTHING, currency: 'SAR', price: 6500 },
    diploma: { ...NOTHING, currency: 'SAR', price: 2500 },
    course: { ...NOTHING, currency: 'SAR', price: 1200, pdfPrice: 800 }
};

async function main() {
    const apply = process.argv.includes('--apply');
    await mongoose.connect(process.env.MONGO_URI);
    for (const [type, set] of Object.entries(PRICES)) {
        const filter = { type, $or: Object.entries(set).map(([k, v]) => ({ [k]: { $ne: v } })) };
        const before = await Course.aggregate([{ $match: filter }, { $group: { _id: { p: '$price', c: '$currency', d: '$discountPercent' }, n: { $sum: 1 } } }]);
        const total = before.reduce((s, b) => s + b.n, 0);
        const was = before.map((b) => `${b._id.p} ${b._id.c}${b._id.d ? ` -${b._id.d}%` : ''} x${b.n}`).join(', ') || 'none';
        console.log(`${type}: ${total} to change (${was}) -> ${set.price} ${set.currency}${set.pdfPrice ? ` / PDF ${set.pdfPrice}` : ''}`);
        if (apply && total) console.log(`  changed ${(await Course.updateMany(filter, { $set: set })).modifiedCount}`);
    }
    if (!apply) console.log('Nothing was written. Add --apply to write.');
}

if (require.main === module) {
    main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
}

module.exports = { PRICES };
