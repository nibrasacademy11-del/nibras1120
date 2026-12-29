// What only the phone app uses: its phones, and the customer's own alerts.
const DeviceToken = require('../../models/DeviceToken');
const { HttpError } = require('../../lib/http');
const home = require('../crm/homeController');

const MAX_PHONES = 10;

exports.addDevice = async (req, res) => {
    const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
    if (token.length < 20 || token.length > 500) throw new HttpError(400, 'Invalid token.');
    const off = (Array.isArray(req.body.off) ? req.body.off : []).filter((x) => typeof x === 'string' && /^[a-z_.]{2,40}$/.test(x)).slice(0, 60);
    await DeviceToken.updateOne({ token }, { $set: { user: req.user.id, platform: req.body.platform === 'ios' ? 'ios' : 'android', channel: req.body.channel === 'site' ? 'site' : 'store', lang: req.body.lang === 'en' ? 'en' : 'ar', off, quiet: req.body.quiet === true, seenAt: new Date() } }, { upsert: true });
    const extra = await DeviceToken.find({ user: req.user.id }).sort({ seenAt: -1 }).skip(MAX_PHONES).select('_id').lean();
    if (extra.length) await DeviceToken.deleteMany({ _id: { $in: extra.map((x) => x._id) } });
    res.json({ ok: true });
};
exports.removeDevice = async (req, res) => {
    await DeviceToken.deleteOne({ token: String(req.body.token || ''), user: req.user.id });
    res.json({ ok: true });
};

exports.notifications = home.notifications;
exports.markRead = home.markRead;
