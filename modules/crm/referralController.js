// "My link": every staff member's personal sign-up link and the customers who came through it.
const Customer = require('../../models/Customer');
const referral = require('../../lib/referral');
const zones = require('../../lib/zones');

exports.mine = async (req, res) => {
    const code = await referral.codeFor(req.user.id);
    const site = zones.urls(req).site;
    const [total, month, recent] = await Promise.all([
        Customer.countDocuments({ referredBy: req.user.id }),
        Customer.countDocuments({ referredBy: req.user.id, createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } }),
        Customer.find({ referredBy: req.user.id }).select('customerNo nameAr nameEn status createdAt owner').sort({ createdAt: -1 }).limit(10).lean()
    ]);
    res.json({
        code,
        url: `${site}/r/${code}`,
        // the employee's own registration form, on the website
        formUrl: `${site}/r/${code}/form`,
        // a link that opens the sign-up page directly
        registerUrl: `${site}/r/${code}/register`,
        total,
        month,
        recent: recent.map((c) => ({ ...c, stillMine: String(c.owner || '') === String(req.user.id) }))
    });
};
