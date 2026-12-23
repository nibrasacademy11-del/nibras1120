const express = require('express');
const router = express.Router();
const inquiryController = require('../controllers/inquiryController');
const { authRequired, requirePermission } = require('../middleware/auth');
const cms = [authRequired, requirePermission('website.manage', 'all')];
const rateLimit = require('../middleware/rateLimit');
const validId = require('../middleware/validId');

const inquiryLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 15,
    message: 'عدد كبير من الرسائل، يرجى المحاولة لاحقاً. / Too many messages, please try again later.'
});

router.post('/', inquiryLimiter, inquiryController.createInquiry);
router.post('/enrollment', inquiryLimiter, inquiryController.createEnrollment);
router.post('/application', inquiryLimiter, inquiryController.createApplication);

// A picture of the bank transfer, for the order just made (24 Dec 2026)
const receipts = require('../modules/finance/receiptController');
const { handle } = require('../lib/http');
const multer = require('multer');
const picture = multer({ storage: multer.memoryStorage(), limits: { fileSize: receipts.MAX_BYTES, files: 1, fields: 4 } });
const receiptLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: 'محاولات كثيرة، أرسل الإيصال عبر واتساب. / Too many attempts. Send the receipt on WhatsApp.' });
router.post('/receipt', receiptLimiter, (req, res, next) => picture.single('file')(req, res, (err) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'الملف أكبر من 10 ميجا. / The file is larger than 10 MB.', code: 'TOO_LARGE' });
    return err ? next(err) : next();
}), handle(receipts.fromOrder));

// Admin only
router.get('/', ...cms, inquiryController.getAllInquiries);
router.put('/:id', ...cms, validId(), inquiryController.updateInquiryStatus);
router.delete('/:id', ...cms, validId(), inquiryController.deleteInquiry);

module.exports = router;
