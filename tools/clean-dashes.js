// Removes the "-- --- ---" fillers from the programs' texts (23 Dec 2026).
//   node tools/clean-dashes.js                    lists what would change (local database)
//   node tools/clean-dashes.js --production       the same on the live database
//   ... --apply                                   saves it
const { connect } = require('./db');
const { cleanText, cleanList } = require('../lib/cleanText');

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function run({ apply = false, log = console.log } = {}) {
    const Course = require('../models/Course');
    let changed = 0;
    for (const c of await Course.find().lean()) {
        const set = {};
        for (const [k, v] of Object.entries(c)) {
            if (typeof v === 'string' && /(Ar|En)$|^(description|content|duration)$/.test(k)) {
                // the old joined "content" field: its parts are separated by commas
                const next = k === 'content' ? v.split(', ').map(cleanText).filter(Boolean).join(', ') : cleanText(v);
                if (!same(next, v)) set[k] = next;
            } else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) {
                const next = cleanList(v);
                if (!same(next, v)) set[k] = next;
            }
        }
        if (!Object.keys(set).length) continue;
        changed += 1;
        log(`${c.titleAr}: ${Object.keys(set).join(', ')}`);
        if (apply) await Course.updateOne({ _id: c._id }, { $set: set });
    }
    log(`${changed} program(s) ${apply ? 'cleaned' : 'to clean'}`);
    return changed;
}

module.exports = { run };
if (require.main === module) {
    (async () => {
        await connect();
        await run({ apply: process.argv.includes('--apply') });
        process.exit(0);
    })().catch((err) => { console.error(err.message); process.exit(1); });
}
