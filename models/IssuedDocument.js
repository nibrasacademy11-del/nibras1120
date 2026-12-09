const mongoose = require('mongoose');

// Documents the academy issues to a customer (8 Dec 2026), each with a QR code that opens a public
// check page:
// - statement: a payment statement («إفادة مالية»): what the customer paid and what is left, per currency
// - quote: a price quote («عرض سعر»): programs and prices, for the customer's name and phone only
// The content is kept as issued (a snapshot), so the check page shows exactly what was printed.
const itemSchema = new mongoose.Schema({
    program: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null },
    titleAr: { type: String, default: '' },
    titleEn: { type: String, default: '' },
    type: { type: String, default: '' },
    hours: { type: Number, default: 0 },
    price: { type: Number, default: 0 },
    currency: { type: String, default: '' }
}, { _id: false });

const paymentSchema = new mongoose.Schema({
    receiptNo: String,
    paidAt: Date,
    amount: Number,
    refunded: { type: Number, default: 0 },
    currency: String,
    forWhat: String
}, { _id: false });

const totalSchema = new mongoose.Schema({ currency: String, amount: Number }, { _id: false });

const issuedDocumentSchema = new mongoose.Schema({
    kind: { type: String, enum: ['statement', 'quote'], required: true, index: true },
    no: { type: String, required: true, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null, index: true },
    // the person the document is for, as printed (a quote carries the name and the phone only)
    name: { type: String, required: true, trim: true, maxlength: 160 },
    nameEn: { type: String, default: '', trim: true, maxlength: 160 },
    phone: { type: String, default: '', trim: true, maxlength: 40 },
    customerNo: { type: String, default: '' },
    addressedTo: { type: String, default: '', trim: true, maxlength: 200 },
    note: { type: String, default: '', trim: true, maxlength: 1000 },
    // quote
    items: { type: [itemSchema], default: [] },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    validUntil: { type: Date, default: null },
    // statement
    payments: { type: [paymentSchema], default: [] },
    programs: { type: [String], default: [] },
    // totals per currency: a quote's price after discount; a statement's paid and remaining
    totals: { type: [totalSchema], default: [] },
    remaining: { type: [totalSchema], default: [] },
    status: { type: String, enum: ['valid', 'cancelled'], default: 'valid', index: true },
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    cancelReason: { type: String, default: '' },
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    issuedByName: { type: String, default: '' }
}, { timestamps: true });

issuedDocumentSchema.index({ createdAt: -1 });

module.exports = mongoose.model('IssuedDocument', issuedDocumentSchema);
