const Counter = require('../models/Counter');

// Formats of the numbers the system hands out. Changing a prefix only affects new numbers.
const SERIES = {
    customer: { prefix: 'NB-', pad: 6 },
    receipt: { prefix: 'RC-', pad: 7 },
    certificate: { prefix: 'NC-', pad: 7 },
    employee: { prefix: 'EMP-', pad: 4 },
    enrollment: { prefix: 'EN-', pad: 6 },
    charge: { prefix: 'CH-', pad: 6 },
    refund: { prefix: 'RF-', pad: 6 },
    expense: { prefix: 'EX-', pad: 6 },
    transfer: { prefix: 'TR-', pad: 6 },
    payout: { prefix: 'CP-', pad: 6 },
    complaint: { prefix: 'CM-', pad: 6 },
    // a bundle of hand-written certificates (21 Nov 2026)
    certbatch: { prefix: 'CB-', pad: 5 },
    // payment statements and price quotes (8 Dec 2026)
    statement: { prefix: 'ST-', pad: 6 },
    quote: { prefix: 'QT-', pad: 6 }
};

function formatNumber(series, seq) {
    const s = SERIES[series];
    if (!s) throw new Error(`Unknown number series: ${series}`);
    return `${s.prefix}${String(seq).padStart(s.pad, '0')}`;
}

async function nextNumber(series, { session } = {}) {
    if (!SERIES[series]) throw new Error(`Unknown number series: ${series}`);
    const counter = await Counter.findOneAndUpdate(
        { _id: series },
        { $inc: { seq: 1 } },
        { upsert: true, new: true, session }
    );
    return { seq: counter.seq, number: formatNumber(series, counter.seq) };
}

module.exports = { SERIES, formatNumber, nextNumber };
