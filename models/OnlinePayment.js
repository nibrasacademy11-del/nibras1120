const mongoose = require('mongoose');

// One try at paying online (28 Dec 2026): an invoice opened at the gateway for an order from the
// website, for an amount the customer owes, or from a link an employee sent. It is not a payment. It
// becomes one (models/finance.js) only after the gateway itself says it was paid, with the same
// amount, currency and reference. See modules/pay/onlinePayments.js.

const { ObjectId } = mongoose.Schema.Types;

const PURPOSES = ['order', 'charge', 'program'];
// open: waiting for the customer · recording: paid, being written down · paid: recorded in the
// customer's file · review: money that does not match, a person looks at it · expired · cancelled
const STATUSES = ['open', 'recording', 'paid', 'review', 'expired', 'cancelled'];

const itemSchema = new mongoose.Schema({
    course: { type: ObjectId, ref: 'Course' },
    title: { type: String, required: true, maxlength: 300 },
    amount: { type: Number, required: true, min: 0 },
    certificate: { type: String, enum: ['', 'delivery', 'pdf'], default: '' }
}, { _id: false });

const schema = new mongoose.Schema({
    // Our reference, written on the gateway's invoice too
    ref: { type: String, required: true, unique: true },
    // Opens the result page for whoever paid; cannot be guessed, and shows nothing personal
    key: { type: String, required: true, unique: true },
    provider: { type: String, enum: ['fawaterak'], required: true },
    mode: { type: String, enum: ['test', 'live'], required: true },
    purpose: { type: String, enum: PURPOSES, required: true },
    inquiry: { type: ObjectId, ref: 'Inquiry', default: null, index: true },
    customer: { type: ObjectId, ref: 'Customer', default: null, index: true },
    charge: { type: ObjectId, ref: 'Charge', default: null, index: true },
    items: [itemSchema],
    payer: { name: String, email: String, phone: String, country: String },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true },
    lang: { type: String, enum: ['ar', 'en'], default: 'ar' },
    status: { type: String, enum: STATUSES, default: 'open', index: true },
    url: { type: String, default: '' },
    invoiceId: { type: String, default: null },
    invoiceKey: { type: String, default: '' },
    dueAt: { type: Date, required: true },
    createdBy: { type: ObjectId, ref: 'User', default: null },   // the team leader (or above) who made the link
    emailed: { to: { type: String, default: '' }, at: { type: Date, default: null }, times: { type: Number, default: 0 } },   // the academy's email with the link
    collector: { type: ObjectId, ref: 'User', default: null },   // credited when the customer has no employee
    checkedAt: { type: Date, default: null },
    claimedAt: { type: Date, default: null },
    // What the gateway said once it was paid
    paidAt: { type: Date, default: null },
    paidWith: { type: String, default: '' },
    providerRef: { type: String, default: '' },
    fee: { type: Number, default: 0 },
    feeCurrency: { type: String, default: '' },
    taken: { amount: Number, currency: String },   // what the card was charged, when it is not in our currency
    payments: [{ type: ObjectId, ref: 'Payment' }],
    // A person should know: paid twice, more than was owed, recorded without a charge, money that does
    // not match the invoice, or a payment that could not be written down
    attention: { type: String, enum: ['', 'twice', 'over', 'unlinked', 'mismatch', 'failed'], default: '' },
    note: { type: String, default: '', maxlength: 500 },
    resolvedBy: { type: ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    resolution: { type: String, default: '', maxlength: 500 }
}, { timestamps: true });

// One gateway invoice is one record here, whatever is sent twice
schema.index({ provider: 1, invoiceId: 1 }, { unique: true, partialFilterExpression: { invoiceId: { $type: 'string' } } });
schema.index({ status: 1, checkedAt: 1 });

schema.statics.STATUSES = STATUSES;
schema.statics.PURPOSES = PURPOSES;

module.exports = mongoose.model('OnlinePayment', schema);
