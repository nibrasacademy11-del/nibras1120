const express = require('express');
const router = express.Router();
const pay = require('../modules/pay/payController');
const rateLimit = require('../middleware/rateLimit');
const { handle } = require('../lib/http');

// Online payment, the part open to everyone (28 Dec 2026). The rest is in routes/v2.js.
const tooMany = 'محاولات كثيرة، يرجى المحاولة بعد قليل. / Too many attempts, please try again shortly.';

router.get('/options', handle(pay.options));
router.post('/order', rateLimit({ windowMs: 60 * 60 * 1000, max: 30, message: tooMany }), handle(pay.order));
router.get('/status/:key', rateLimit({ windowMs: 15 * 60 * 1000, max: 200, message: tooMany }), handle(pay.status));
router.post('/fawaterak/notice_json', rateLimit({ windowMs: 60 * 1000, max: 300, message: tooMany }), handle(pay.fawaterakNotice));

module.exports = router;
