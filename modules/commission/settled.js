const { PayrollRun } = require('../../models/payroll');

// Approving a payroll sheet marks the commissions it counted as paid (23 Dec 2026). Sheets approved
// before that left them "approved", so the same money could be paid again from the payouts page.
// Returns the ids of the given lines that such an old sheet already counted.
async function countedInOldSheets(lines, session) {
    const approved = lines.filter((l) => l.status === 'approved' && l.approvedAt);
    if (!approved.length) return new Set();
    const runs = await PayrollRun.find({ status: 'approved', settlesCommissions: { $ne: true }, month: { $in: [...new Set(approved.map((l) => l.period))] } })
        .select('month approvedAt lines.user lines.currency').session(session || null).lean();
    const byMonth = Object.fromEntries(runs.map((r) => [r.month, r]));
    return new Set(approved.filter((l) => {
        const run = byMonth[l.period];
        return run && l.approvedAt <= run.approvedAt && run.lines.some((x) => String(x.user) === String(l.beneficiary) && x.currency === l.currency);
    }).map((l) => String(l._id)));
}

module.exports = { countedInOldSheets };
