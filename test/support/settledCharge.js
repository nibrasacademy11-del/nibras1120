// A program whose amount is recorded and has nothing left to pay (here: fully discounted), so the
// system may issue its certificates by itself. Without any charge it holds them (23 Dec 2026).
let n = 0;
module.exports = async function settledCharge(customer, enrollment) {
    const F = require('../../models/finance');
    n += 1;
    return F.Charge.create({
        chargeNo: `CH-T${Date.now().toString(36)}${n}`, customer, enrollment: enrollment || null, description: 'رسوم البرنامج',
        currency: 'EGP', listAmount: 100, discount: { amount: 100, status: 'approved', reason: 'منحة' }, netAmount: 0
    });
};
