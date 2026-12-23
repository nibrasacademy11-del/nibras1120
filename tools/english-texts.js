// Fills the English of the programs from tools/english-texts.json (24 Dec 2026). Only empty English
// fields are filled: what was written in the portal stays. Run after clean-dashes.
//   node tools/english-texts.js                   lists what would change (local database)
//   node tools/english-texts.js --production      the same on the live database
//   ... --apply                                   saves it
const { connect } = require('./db');
const { cleanText } = require('../lib/cleanText');
const texts = require('./english-texts.json');

const key = (s) => cleanText(String(s || '')).trim();
const empty = (v) => (Array.isArray(v) ? !v.some((x) => String(x || '').trim()) : !String(v || '').trim());

// What one program is missing: { set, unknown } (unknown: Arabic lines that have no English here)
function missing(c) {
    const set = {};
    const unknown = [];
    const own = texts.programs[key(c.titleAr)];
    if (own) {
        if (empty(c.titleEn)) set.titleEn = own.title;
        if (empty(c.descriptionEn)) set.descriptionEn = own.description;
    } else if (empty(c.titleEn)) unknown.push(c.titleAr);
    for (const f of ['objectives', 'topics', 'audience', 'outcomes']) {
        const lines = (c[`${f}Ar`] || []).map(key).filter(Boolean);
        if (!lines.length || !empty(c[`${f}En`])) continue;
        const without = lines.filter((l) => !texts.phrases[l]);
        if (without.length) unknown.push(...without);
        else set[`${f}En`] = lines.map((l) => texts.phrases[l]);
    }
    for (const f of ['certificateType', 'deliveryMethod', 'duration', 'priceNote']) {
        const ar = key(f === 'priceNote' ? c.priceNoteAr : c[f]);
        if (ar && empty(c[`${f}En`]) && texts[f][ar]) set[`${f}En`] = texts[f][ar];
    }
    return { set, unknown };
}

async function run({ apply = false, log = console.log } = {}) {
    const Course = require('../models/Course');
    let changed = 0;
    for (const c of await Course.find().lean()) {
        const { set, unknown } = missing(c);
        if (unknown.length) log(`  no English for (${c.titleAr}): ${unknown.join(' / ')}`);
        if (!Object.keys(set).length) continue;
        changed += 1;
        log(`${c.titleAr} → ${set.titleEn || c.titleEn}: ${Object.keys(set).length} field(s)`);
        if (apply) await Course.updateOne({ _id: c._id }, { $set: set });
    }
    log(`${changed} program(s) ${apply ? 'filled' : 'to fill'}`);
    return changed;
}

module.exports = { run, missing };
if (require.main === module) {
    (async () => {
        await connect();
        await run({ apply: process.argv.includes('--apply') });
        process.exit(0);
    })().catch((err) => { console.error(err.message); process.exit(1); });
}
