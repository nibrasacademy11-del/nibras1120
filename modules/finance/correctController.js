const mongoose = require('mongoose');
const F = require('../../models/finance');
const Enrollment = require('../../models/Enrollment');
const User = require('../../models/User');
const { CommissionLine } = require('../../models/commission');
const M = require('../../lib/money');
const P = require('../../lib/permissions');
const audit = require('../../lib/audit');
const { teamOf } = require('../../lib/teams');
const { HttpError, assertVersion, parseDate } = require('../../lib/http');
const { addEvent } = require('../crm/service');
const L = require('./ledger');
const commissions = require('../commission/engine');
const { customerFor, amountFor, coverOf, installmentNoFrom, PAY_POP } = require('./moneyController')._shared;

// (23 Dec 2026) A customer's money is corrected from the profile. Payments: the owner and the general
// manager only. Charges, with their discount and installments: since 24 Dec 2026 everyone who works on
// that customer (customer_financial.update within their scope). Nothing disappears: the audit log
// keeps every value before and after, the account statement shows the old entry, its reversal and the
// new entry, and commissions follow the corrected payment.

const oid = (v) => (v && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const has = (body, k) => body[k] !== undefined;
const idOf = (v) => (v ? String(v._id || v) : '');

// The line in the customer's timeline names what was corrected, in words
const FIELD_NAMES = {
    description: ['الوصف', 'description'], enrollment: ['البرنامج', 'program'], currency: ['العملة', 'currency'], listAmount: ['المبلغ قبل الخصم', 'amount'],
    discount: ['الخصم', 'discount'], netAmount: ['الصافي', 'net'], installments: ['الأقساط', 'installments'], amount: ['المبلغ', 'amount'],
    account: ['الحساب', 'account'], charge: ['المستحق', 'charge'], chargeAmount: ['المحسوب من المستحق', 'covered amount'], method: ['طريقة الدفع', 'method'],
    reference: ['المرجع', 'reference'], paidAt: ['تاريخ الدفع', 'date'], collectedBy: ['المحصّل', 'collector'], installmentNo: ['رقم الدفعة', 'payment number'], note: ['الملاحظة', 'note']
};
const editedLine = (no, changes) => {
    const names = (i) => Object.keys(changes).map((k) => (FIELD_NAMES[k] ? FIELD_NAMES[k][i] : k)).join(i ? ', ' : '، ');
    return `تعديل ${no}: ${names(0)} / ${no} edited: ${names(1)}`;
};

const requireManagement = (req) => {
    if (!P.isManagement(req.user.role)) throw new HttpError(403, 'التعديل لرئيس مجلس الإدارة والمدير التنفيذي فقط. / Only the chairman and the CEO can edit this.', 'FORBIDDEN');
};

// ---- a charge: description, program, amount, discount, installments ----

function installmentsFrom(rows, net, dec, currency) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 60) throw new HttpError(400, 'اكتب قسط واحد على الأقل، و60 بحد أقصى. / Enter 1 to 60 installments.', 'BAD_INSTALLMENTS');
    const list = rows.map((r) => {
        const dueDate = parseDate(r.dueDate);
        const amount = M.round(Number(r.amount), dec);
        if (!dueDate) throw new HttpError(400, 'اكتب تاريخ كل قسط. / Every installment needs a date.', 'BAD_INSTALLMENTS');
        if (!M.isValidAmount(amount, dec)) throw new HttpError(400, 'اكتب مبلغ كل قسط. / Every installment needs an amount.', 'BAD_INSTALLMENTS');
        return { dueDate, amount };
    }).sort((a, b) => a.dueDate - b.dueDate);
    const sum = M.round(list.reduce((a, i) => a + i.amount, 0), dec);
    if (sum !== net) throw new HttpError(400, `مجموع الأقساط ${sum} ${currency} والمطلوب ${net} ${currency}. / The installments add up to ${sum} ${currency}, but ${net} ${currency} is owed.`, 'INSTALLMENTS_SUM');
    return list.map((i, k) => ({ no: k + 1, ...i }));
}

const chargeView = (c) => ({
    description: c.description, enrollment: idOf(c.enrollment), currency: c.currency, listAmount: c.listAmount,
    discount: c.discount.status === 'approved' ? c.discount.amount : 0, netAmount: c.netAmount,
    installments: c.installments.map((i) => `${i.no}) ${new Date(i.dueDate).toISOString().slice(0, 10)}: ${i.amount}`).join(' · ')
});

exports.updateCharge = async (req, res) => {
    const b = req.body;
    const first = await F.Charge.findById(req.params.id).select('customer');
    if (!first) throw new HttpError(404, 'Not found.');
    await customerFor(req, first.customer, { edit: true });

    const { charge, before } = await L.inTransaction(async (session) => {
        const c = await F.Charge.findById(req.params.id).session(session || null);
        if (c.status !== 'active') throw new HttpError(409, 'المستحق ده ملغي. / This charge is cancelled.', 'NOT_ACTIVE');
        assertVersion(c, b.__v);
        const old = chargeView(c);
        c.$locals.correcting = true;

        const currency = has(b, 'currency') ? String(b.currency || '').toUpperCase() : c.currency;
        if (currency !== c.currency) {
            await L.assertActiveCurrency(currency);
            if (await F.Payment.exists({ charge: c._id, status: { $in: ['pending', 'confirmed'] } }).session(session || null)) {
                throw new HttpError(409, 'عليه دفعات، فعملته متتغيرش. عدّل الدفعات أو الغيها الأول. / It has payments, so its currency cannot change; edit or void them first.', 'HAS_PAYMENTS');
            }
            c.currency = currency;
            c.rate = await L.rateAt(currency, c.createdAt);
        }
        const dec = await L.decimals(currency);
        if (has(b, 'listAmount')) c.listAmount = (await amountFor(currency, b.listAmount)).amount;

        if (has(b, 'enrollment') && idOf(b.enrollment) !== idOf(c.enrollment)) {
            const e = b.enrollment ? await Enrollment.findOne({ _id: oid(b.enrollment), customer: c.customer }).select('_id').session(session || null) : null;
            if (b.enrollment && !e) throw new HttpError(400, 'التسجيل لا يخص هذا العميل. / The enrollment is not this customer’s.');
            c.enrollment = e ? e._id : null;
            // Its payments and their commissions are reported under the same program
            for (const p of await F.Payment.find({ charge: c._id }).session(session || null)) {
                p.$locals.correcting = true;
                p.enrollment = c.enrollment;
                await p.save({ session });
                for (const l of await CommissionLine.find({ $or: [{ payment: p._id }, { correctionOf: p._id }] }).session(session || null)) {
                    l.$locals.correcting = true;
                    l.enrollment = c.enrollment;
                    await l.save({ session });
                }
            }
        }
        if (has(b, 'description')) {
            const description = str(b.description, 300);
            if (!description) throw new HttpError(400, 'الوصف مطلوب. / A description is required.');
            c.description = description;
        }

        // The discount typed here is final. A request that was waiting is closed with it.
        const waiting = c.discount.status === 'pending' ? c.discount.approval : null;
        let discount = c.discount.status === 'approved' ? c.discount.amount : 0;
        if (has(b, 'discount')) {
            discount = Number(b.discount) ? (await amountFor(currency, b.discount)).amount : 0;
            const status = discount > 0 ? 'approved' : 'none';
            const reason = has(b, 'discountReason') ? str(b.discountReason) : c.discount.reason;
            if (waiting || discount !== c.discount.amount || status !== c.discount.status || reason !== c.discount.reason) {
                c.discount = { amount: discount, status, reason: discount > 0 ? reason : '', approval: discount > 0 ? c.discount.approval : null };
            }
            if (waiting) {
                await F.Approval.updateOne({ _id: waiting, status: 'pending' }, { $set: { status: discount > 0 ? 'approved' : 'rejected', decidedBy: req.user.id, decidedAt: new Date(), decisionNote: `من ملف العميل: الخصم ${discount} ${currency}` } }, { session });
            }
        }
        if (discount >= c.listAmount) throw new HttpError(400, 'الخصم أكبر من المبلغ. / The discount is larger than the amount.');

        const net = M.round(c.listAmount - discount, dec);
        const paid = (await L.chargeTotals([c._id]))[String(c._id)] || { applied: 0, refunded: 0 };
        const paidNow = M.round(paid.applied - paid.refunded, dec);
        if (net !== old.netAmount && net < paidNow) {
            throw new HttpError(409, `العميل دفع ${paidNow} ${currency}، فالمطلوب ماينفعش يبقى ${net}. عدّل الدفعة الأول أو اعمل استرداد. / The customer already paid ${paidNow} ${currency}, more than ${net}; edit the payment or refund it first.`, 'BELOW_PAID');
        }
        c.netAmount = net;
        c.baseNet = M.baseOf(net, c.rate, await L.decimals(await L.baseCurrency()));
        if (has(b, 'installments')) c.installments = installmentsFrom(b.installments, net, dec, currency);
        else if (net !== old.netAmount) c.installments = M.fitInstallments(c.installments, net, dec);
        await c.save({ session });
        return { charge: c, before: old };
    });

    const changes = audit.diff(before, chargeView(charge));
    if (Object.keys(changes).length) {
        await addEvent(req, charge.customer, 'charge', editedLine(charge.chargeNo, changes), { section: 'financial', meta: { changes } });
        await audit.record(req, { action: 'charge.corrected', resource: 'customer_financial', resourceId: charge._id, summary: charge.chargeNo, reason: str(b.reason), changes });
        // A smaller amount may mean paid in full: certificates that waited for it are issued
        await require('../learning/autoCertificates').afterPayment(charge.customer);
    }
    res.json({ item: await F.Charge.findById(charge._id) });
};

// Sends the customer the receipt as it is now, after a correction. Asked for, never automatic.
exports.emailReceipt = async (req, res) => {
    requireManagement(req);
    const p = await F.Payment.findById(req.params.id).populate(PAY_POP);
    if (!p) throw new HttpError(404, 'Not found.');
    if (p.status !== 'confirmed') throw new HttpError(409, 'الإيصال بيتبعت للدفعات المؤكدة بس. / Only a confirmed payment has a receipt to send.', 'NOT_CONFIRMED');
    const sent = await require('./moneyController')._emailReceipt(p);
    if (!sent) throw new HttpError(400, 'مفيش إيميل متسجل للعميل. / The customer has no email address.', 'NO_EMAIL');
    if (!sent.sent && !sent.kept) throw new HttpError(502, 'الإيميل ما اتبعتش. جرّب تاني. / The email was not sent. Try again.', 'NO_MAIL');
    await addEvent(req, p.customer._id, 'payment', `اتبعت إيصال ${p.receiptNo} للعميل بالإيميل / Receipt ${p.receiptNo} emailed to the customer`, { section: 'financial' });
    await audit.record(req, { action: 'payment.receipt_emailed', resource: 'payments', resourceId: p._id, summary: `${p.receiptNo} ${p.amount} ${p.currency}` });
    res.json({ ok: true });
};

// ---- a payment: amount, date, method, account, charge, collector, number, note ----

const paymentView = (p) => ({
    amount: p.amount, currency: p.currency, account: p.account?.nameAr || idOf(p.account), paidAt: p.paidAt, method: p.method, reference: p.reference, note: p.note,
    charge: p.charge?.chargeNo || idOf(p.charge), chargeAmount: p.chargeAmount, collectedBy: p.collectedBy?.name || idOf(p.collectedBy), installmentNo: p.installmentNo ?? null
});

exports.updatePayment = async (req, res) => {
    requireManagement(req);
    const b = req.body;
    const seen = await F.Payment.findById(req.params.id).populate(PAY_POP);
    if (!seen) throw new HttpError(404, 'Not found.');
    await customerFor(req, seen.customer._id, { edit: true });
    const before = paymentView(seen);
    const baseDec = await L.decimals(await L.baseCurrency());

    await L.inTransaction(async (session) => {
        const p = await F.Payment.findById(seen._id).session(session || null);
        if (!['pending', 'confirmed'].includes(p.status)) throw new HttpError(409, 'الدفعة دي ملغية أو مرفوضة، فمتتعدلش. / This payment is voided or rejected and cannot be edited.', 'NOT_ACTIVE');
        assertVersion(p, b.__v);
        const [refundWaits, voidWaits] = [
            await F.Refund.exists({ payment: p._id, status: 'pending' }).session(session || null),
            await F.Approval.exists({ 'target.id': p._id, type: 'void_payment', status: 'pending' }).session(session || null)
        ];
        if (refundWaits || voidWaits) throw new HttpError(409, 'على الدفعة طلب استرداد أو إلغاء مستني. قرّر فيه من صفحة الموافقات الأول. / A refund or void of this payment is waiting; decide it on the approvals page first.', 'REQUEST_PENDING');
        const old = { account: p.account, amount: p.amount, currency: p.currency, rate: p.rate, paidAt: p.paidAt, charge: idOf(p.charge), collectedBy: idOf(p.collectedBy), enrollment: idOf(p.enrollment) };
        p.$locals.correcting = true;

        let currency = p.currency;
        if (has(b, 'account') && idOf(b.account) !== idOf(p.account)) {
            const account = await F.FinanceAccount.findById(oid(b.account)).session(session || null);
            if (!account || !account.active) throw new HttpError(400, 'اختر الخزينة أو الحساب. / Choose the account.');
            p.account = account._id;
            currency = account.currency;
        }
        if (has(b, 'paidAt')) p.paidAt = L.checkDate(b.paidAt);
        if (has(b, 'amount') || currency !== p.currency) p.amount = (await amountFor(currency, has(b, 'amount') ? b.amount : p.amount)).amount;
        if (currency !== old.currency || +p.paidAt !== +old.paidAt) p.rate = await L.rateAt(currency, p.paidAt);
        p.currency = currency;
        p.baseAmount = M.baseOf(p.amount, p.rate, baseDec);
        p.period = M.periodKey(p.paidAt);

        if (has(b, 'method')) {
            if (!F.METHODS.includes(b.method)) throw new HttpError(400, 'اختر طريقة الدفع. / Choose the payment method.');
            p.method = b.method;
        }
        if (has(b, 'reference')) p.reference = str(b.reference, 120);
        if (has(b, 'note')) p.note = str(b.note);
        if (has(b, 'installmentNo')) p.installmentNo = installmentNoFrom(b.installmentNo);

        const chargeId = has(b, 'charge') ? idOf(b.charge) : old.charge;
        if (chargeId) {
            const charge = await F.Charge.findOne({ _id: oid(chargeId), customer: p.customer }).session(session || null);
            if (!charge || (charge.status !== 'active' && chargeId !== old.charge)) throw new HttpError(400, 'المستحق غير موجود. / The charge was not found.');
            const moneyChanged = p.amount !== old.amount || p.currency !== old.currency || chargeId !== old.charge;
            if (moneyChanged || has(b, 'chargeAmount')) p.chargeAmount = await coverOf({ charge, currency: p.currency, amount: p.amount, rate: p.rate, paidAt: p.paidAt, raw: b.chargeAmount });
            p.charge = charge._id;
            if (chargeId !== old.charge) p.enrollment = charge.enrollment;
        } else if (old.charge) {
            p.charge = null;
            p.chargeAmount = 0;
        }
        if (has(b, 'collectedBy') && idOf(b.collectedBy) !== old.collectedBy) {
            const u = b.collectedBy ? await User.findById(oid(b.collectedBy)).select('role').lean() : null;
            if (b.collectedBy && (!u || !P.isStaffRole(u.role))) throw new HttpError(400, 'اختر الموظف. / Choose the employee.');
            p.collectedBy = u ? u._id : null;
            p.team = u ? await teamOf(u._id) : null;
        }

        // Money already given back fixes where it came from and whose commission it reduced
        if (p.refundedAmount > 0) {
            if (idOf(p.account) !== idOf(old.account) || idOf(p.charge) !== old.charge || idOf(p.collectedBy) !== old.collectedBy) {
                throw new HttpError(409, 'اترد جزء من الدفعة دي، فالحساب والمستحق والمحصّل مايتغيروش. تقدر تعدّل المبلغ والتاريخ والطريقة والملاحظة. / Part of this payment was refunded, so its account, charge and collector stay; the amount, date, method and note can change.', 'HAS_REFUNDS');
            }
            if (p.amount < p.refundedAmount) throw new HttpError(409, `اترد منها ${p.refundedAmount} ${p.currency}، فالمبلغ مايقلش عن كده. / ${p.refundedAmount} ${p.currency} of it was refunded; the amount cannot be less.`, 'BELOW_REFUNDED');
        }

        const moved = idOf(p.account) !== idOf(old.account) || p.amount !== old.amount || +p.paidAt !== +old.paidAt;
        if (moved) {
            if (p.status === 'confirmed') await L.assertOpenPeriod(old.paidAt);
            await L.assertOpenPeriod(p.paidAt);
        }
        p.correctedAt = new Date();
        p.correctedBy = req.user.id;
        await p.save({ session });
        if (p.status !== 'confirmed') return;

        // The old entry is reversed on its own date and the right one is entered on its date
        if (moved) {
            const common = { by: req.user.id, session };
            await L.post({ ...common, account: old.account, date: old.paidAt, direction: 'out', amount: old.amount, currency: old.currency, rate: old.rate, source: { kind: 'correction', id: p._id, no: p.receiptNo }, description: `تصحيح ${p.receiptNo}: إلغاء القيد القديم` });
            await L.post({ ...common, account: p.account, date: p.paidAt, direction: 'in', amount: p.amount, currency: p.currency, rate: p.rate, source: { kind: 'payment', id: p._id, no: p.receiptNo }, description: `تصحيح ${p.receiptNo}: القيد الصحيح` });
        }
        const people = idOf(p.collectedBy) !== old.collectedBy || idOf(p.enrollment) !== old.enrollment;
        if (moved || people) await commissions.onPaymentCorrected(p, { session, by: req.user.id, samePeople: !people });
    });

    const saved = await F.Payment.findById(seen._id).populate(PAY_POP);
    const changes = audit.diff(before, paymentView(saved));
    if (Object.keys(changes).length) {
        await addEvent(req, saved.customer._id, 'payment', editedLine(saved.receiptNo, changes), { section: 'financial', meta: { changes } });
        await audit.record(req, { action: 'payment.corrected', resource: 'payments', resourceId: saved._id, summary: `${saved.receiptNo} ${saved.amount} ${saved.currency}`, reason: str(b.reason), changes });
        if (saved.status === 'confirmed') await require('../learning/autoCertificates').afterPayment(saved.customer._id);
    }
    res.json({ item: saved });
};
