const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// A picture of a bank transfer that a customer sent from the website (24 Dec 2026): after an order on
// the checkout page, or from "My payments". It is not a payment: whoever receives the money looks at
// it, then records the payment (status "recorded") or says why not ("rejected").
const STATUSES = ['waiting', 'recorded', 'rejected'];

const transferReceiptSchema = new mongoose.Schema({
    customer: { type: ObjectId, ref: 'Customer', default: null, index: true },
    inquiry: { type: ObjectId, ref: 'Inquiry', default: null, index: true },
    from: { type: String, enum: ['checkout', 'profile'], required: true },
    name: { type: String, default: '', maxlength: 160 },
    phone: { type: String, default: '', maxlength: 40 },
    about: { type: String, default: '', maxlength: 300 },     // the programs of the order
    amountText: { type: String, default: '', maxlength: 60 }, // as the customer wrote it, never used as money
    file: {
        storageKey: { type: String, required: true },
        mimetype: { type: String, required: true },
        size: { type: Number, default: 0 },
        sha256: { type: String, default: '' }
    },
    status: { type: String, enum: STATUSES, default: 'waiting', index: true },
    payment: { type: ObjectId, ref: 'Payment', default: null },
    decidedBy: { type: ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    reason: { type: String, default: '', maxlength: 300 }     // why it was not accepted, shown to the customer
}, { timestamps: true });

transferReceiptSchema.index({ status: 1, createdAt: -1 });
transferReceiptSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('TransferReceipt', transferReceiptSchema);
