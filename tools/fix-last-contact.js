// Until 23 Dec 2026 a message from the website was written as if staff had contacted the customer
// (lastContactAt), so people who wrote and got no reply looked recently contacted. For every file this
// puts lastContactAt back to the last contact staff really made, and fills lastInboundAt with the last
// thing the customer sent. Without --apply it only lists what would change.
//
//   node tools/fix-last-contact.js [--apply] [--production]

const mongoose = require('mongoose');
const { connect } = require('./db');
const Customer = require('../models/Customer');
const Communication = require('../models/Communication');
const Inquiry = require('../models/Inquiry');

const day = (d) => (d ? new Date(d).toISOString().slice(0, 16).replace('T', ' ') : 'never');
const ms = (d) => (d ? new Date(d).getTime() : 0);

// Pure, for the tests: the two dates a file should have, or null when they are right already
function fix(file, { staff = null, wrote = null }) {
    // only a date written by the website is moved; a contact without a record of its own stays
    const fromSite = file.lastContactAt && wrote && Math.abs(ms(file.lastContactAt) - ms(wrote)) < 5 * 60000;
    const lastContactAt = fromSite ? staff : file.lastContactAt || null;
    const lastInboundAt = wrote || file.lastInboundAt || null;
    if (ms(lastContactAt) === ms(file.lastContactAt) && ms(lastInboundAt) === ms(file.lastInboundAt)) return null;
    return { lastContactAt, lastInboundAt };
}

async function main() {
    const { apply } = await connect();
    const [contacts, sent, files] = await Promise.all([
        Communication.aggregate([{ $match: { by: { $ne: null } } }, { $group: { _id: '$customer', at: { $max: '$at' } } }]),
        Inquiry.aggregate([{ $match: { customer: { $ne: null } } }, { $group: { _id: '$customer', at: { $max: '$createdAt' } } }]),
        Customer.find({}).select('customerNo lastContactAt lastInboundAt').lean()
    ]);
    const staff = new Map(contacts.map((x) => [String(x._id), x.at]));
    const wrote = new Map(sent.map((x) => [String(x._id), x.at]));
    const ops = [];
    for (const f of files) {
        const id = String(f._id), set = fix(f, { staff: staff.get(id), wrote: wrote.get(id) });
        if (!set) continue;
        console.log(`${f.customerNo}: contacted ${day(f.lastContactAt)} -> ${day(set.lastContactAt)}, wrote ${day(set.lastInboundAt)}`);
        ops.push({ updateOne: { filter: { _id: f._id }, update: { $set: set } } });
    }
    console.log(`${ops.length} of ${files.length} files to change`);
    if (apply && ops.length) console.log(`changed ${(await Customer.bulkWrite(ops)).modifiedCount}`);
    if (!apply) console.log('Nothing was written. Add --apply to write.');
}

module.exports = { fix };
if (require.main === module) main().then(() => mongoose.disconnect()).catch((e) => { console.error(e.message); process.exit(1); });
