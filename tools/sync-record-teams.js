// Puts every customer, enrollment and certificate in the team of the employee who holds it now
// (24 Nov 2026). Records given to an employee before they joined or changed team kept the old
// team (or none), so their team leader could not see them. Safe to run more than once.
//
//   node tools/sync-record-teams.js [--dry-run] [--production]
//
// It uses MONGO_URI from the environment (.env.development first, like server.js; --production
// uses .env). Try --dry-run first.

const path = require('path');
const fs = require('fs');
const devEnv = path.join(__dirname, '..', '.env.development');
require('dotenv').config({ path: fs.existsSync(devEnv) && !process.argv.includes('--production') ? devEnv : path.join(__dirname, '..', '.env'), quiet: true });

const mongoose = require('mongoose');
const Employee = require('../models/Employee');
const Customer = require('../models/Customer');
const Enrollment = require('../models/Enrollment');
const Certificate = require('../models/Certificate');

async function main() {
    const dry = process.argv.includes('--dry-run');
    await mongoose.connect(process.env.MONGO_URI);
    const staff = await Employee.find({ user: { $ne: null } }).select('user team').lean();
    const totals = { customers: 0, enrollments: 0, certificates: 0 };
    for (const e of staff) {
        const team = e.team || null;
        const wrong = { owner: e.user, team: { $ne: team } };
        for (const [name, Model] of [['customers', Customer], ['enrollments', Enrollment], ['certificates', Certificate]]) {
            if (dry) totals[name] += await Model.countDocuments(wrong);
            else totals[name] += (await Model.updateMany(wrong, { $set: { team } })).modifiedCount;
        }
    }
    console.log(dry ? 'Would move:' : 'Moved:', totals);
    await mongoose.disconnect();
}

main().catch((err) => { console.error(err.message); process.exit(1); });
