const mongoose = require('mongoose');

const inquirySchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, default: '' },
    phone: { type: String, required: true },
    inquiryType: { 
        type: String, 
        default: 'استفسار عام' 
    },
    programOrService: { type: String, default: '' },
    subject: { type: String, default: '' },
    message: { type: String, required: true },
    country: { type: String, default: '' },
    // Enrollment requests only: the programs and prices as the server priced them
    items: [{
        _id: false,
        course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course' },
        title: String,
        price: Number,
        finalPrice: Number,
        // a course with two prices: the certificate the customer chose
        certificate: { type: String, enum: ['', 'delivery', 'pdf'], default: '' },
        currency: { type: String, default: 'USD' }
    }],
    // The sum when every program has the same currency (0 otherwise); totals has one per currency
    total: { type: Number, default: 0 },
    totals: [{ _id: false, currency: String, amount: Number }],
    // The registration form (23 Dec 2026): the trainee's details as they wrote them
    application: {
        nameEn: { type: String, default: '' },
        nationality: { type: String, default: '' },
        job: { type: String, default: '' },
        address: { type: String, default: '' },
        course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null }
    },
    // How the customer chose to pay at checkout; the online gateways are added here later
    paymentMethod: { type: String, enum: ['', 'service', 'bank', 'online'], default: '' },
    // Paid online from the website: written by modules/pay when the gateway confirms it (28 Dec 2026)
    paidOnline: { at: Date, amount: Number, currency: String },
    // the advertisement they came from (lib/adSource.js)
    ad: {
        link: { type: mongoose.Schema.Types.ObjectId, ref: 'AdLink', default: null },
        name: { type: String, default: '', maxlength: 120 },
        platform: { type: String, default: '' },
        at: { type: Date, default: null }
    },
    // Who answered it, and when: by hand, or by contacting the customer from their file
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    handledAt: { type: Date, default: null },
    // The customer file this message was filed under (set by the CRM)
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null, index: true },
    status: { 
        type: String, 
        enum: ['New', 'In Progress', 'Replied', 'Closed'], 
        default: 'New',
        index: true
    }
}, { timestamps: true });

module.exports = mongoose.model('Inquiry', inquirySchema);
