const P = require('../../lib/permissions');
const audit = require('../../lib/audit');
const mongoose = require('mongoose');
const A = require('../../lib/academy');
const W = require('../../lib/reportWords');
const { buildReportPdf } = require('../../lib/pdfReport');
const { getSetting } = require('../crm/service');
const { HttpError } = require('../../lib/http');
const { REPORTS, available, allowed } = require('./registry');

// Lists the reports the user may run, runs them, makes them PDF files on the academy's paper, and logs prints

const resourceOf = (permission) => permission.split('.')[0];

function load(req) {
    const report = REPORTS.find((r) => r.id === req.params.id);
    if (!report || !req.user.isStaff) throw new HttpError(404, 'Not found.');
    const scope = P.scopeFor(req.user.grants, report.permission);
    if (!allowed(report, req.user.grants)) throw new HttpError(403, 'ليس لديك صلاحية لهذا التقرير. / You do not have access to this report.', 'FORBIDDEN');
    return { report, scope };
}

// Filters arrive as query strings; only the ones the report declares are passed on
function filtersOf(report, query) {
    const f = {};
    for (const def of report.filters || []) {
        const v = query[def.key];
        if (typeof v === 'string' && v.trim()) f[def.key] = v.trim().slice(0, 100);
    }
    return f;
}

// Export needs an export permission for the report's data, or the general reports export permission
function canExport(req, report) {
    const g = req.user.grants;
    return !!(g[`${resourceOf(report.permission)}.export`] || g['reports.export']);
}

exports.list = async (req, res) => {
    res.json({
        items: available(req.user.grants, req.user.role).map((r) => ({
            id: r.id, group: r.group, titleAr: r.titleAr, titleEn: r.titleEn, filters: r.filters, orientation: r.orientation || 'portrait', canExport: canExport(req, r)
        }))
    });
};

exports.run = async (req, res) => {
    const { report, scope } = load(req);
    const filters = filtersOf(report, req.query);
    const result = await report.run(req, filters, scope);
    res.json({ id: report.id, titleAr: report.titleAr, titleEn: report.titleEn, orientation: report.orientation || 'portrait', filters, scope, generatedAt: new Date(), generatedBy: req.user.name, ...result });
};

// What the filters say, in words: names instead of ids
async function filterFacts(filters, lang, reportId) {
    const out = [];
    const day = (v) => W.dateText(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00Z` : v, lang);
    if (filters.from || filters.to) {
        const label = lang === 'en' ? 'Period' : 'الفترة';
        const from = filters.from && `${W.FILTER.from[lang]} ${day(filters.from)}`;
        const to = filters.to && `${W.FILTER.to[lang]} ${day(filters.to)}`;
        out.push([label, [from, to].filter(Boolean).join(' ')]);
    }
    for (const [key, v] of Object.entries(filters)) {
        if (key === 'from' || key === 'to') continue;
        let text = W.named(reportId, key, v)?.[lang] || v;
        if (key === 'period') text = W.monthText(v, lang);
        if (key === 'currency') text = W.currencyText(v.toUpperCase(), lang);
        if (['owner', 'team', 'program'].includes(key)) {
            if (!mongoose.Types.ObjectId.isValid(v)) continue;
            const [model, field] = { owner: ['User', 'name'], team: ['Team', 'nameAr'], program: ['Course', 'titleAr'] }[key];
            const doc = await require(`../../models/${model}`).findById(v).select(field).lean();
            if (!doc) continue;
            text = doc[field];
        }
        out.push([W.FILTER[key]?.[lang] || key, text]);
    }
    return out;
}

const NEVER_BROKEN = new Set(['customerNo', 'phone', 'enrollmentNo', 'cert_num', 'receiptNo', 'chargeNo', 'complaintNo', 'employeeNo', 'currency', 'month', 'shift']);

exports.exportPdf = async (req, res) => {
    const { report, scope } = load(req);
    if (!canExport(req, report)) throw new HttpError(403, 'ليس لديك صلاحية التصدير. / You may not export this report.', 'FORBIDDEN');
    const filters = filtersOf(report, req.query);
    const result = await report.run(req, filters, scope);
    const lang = req.query.lang === 'en' ? 'en' : 'ar';
    const other = lang === 'en' ? 'ar' : 'en';
    const titles = { ar: report.titleAr, en: report.titleEn };
    const now = new Date();
    const shown = { ...filters };
    if (result.meta?.period || result.meta?.month) shown.period = result.meta.period || result.meta.month;
    const totals = result.totals || {};
    const money = Object.entries(totals.byCurrency || {});
    const buf = await buildReportPdf({
        lang,
        landscape: report.orientation === 'landscape' || result.columns.length > 7,
        title: titles[lang],
        subtitle: titles[other],
        facts: [[lang === 'en' ? 'Date' : 'التاريخ', W.dateText(now, lang)], ...(await filterFacts(shown, lang, report.id))],
        cards: [
            ...money.map(([c, v], i) => ({ label: W.MONEY_TOTAL[report.id]?.[lang] || '', value: W.figure(v), unit: W.currencyText(c, lang), main: i === 0 })),
            ...Object.entries(totals).filter(([k]) => W.TOTAL[k]).map(([k, v]) => ({ label: W.TOTAL[k][lang], value: W.figure(v) }))
        ],
        columns: result.columns.map((c) => ({ label: c[lang], num: ['money', 'number'].includes(c.type), solid: c.type !== 'text' || NEVER_BROKEN.has(c.key), strong: c.type === 'money' })),
        rows: result.rows.map((r) => result.columns.map((c) => W.cellText(report.id, c, r[c.key], lang))),
        empty: lang === 'en' ? 'Nothing was recorded in this period.' : 'لا توجد بيانات في هذه الفترة.',
        academy: { ...A.PROFILE_DEFAULT, ...(await getSetting('academy.profile')) },
        footer: lang === 'en' ? `Prepared ${W.dateText(now, lang, true)} by ${req.user.name}` : `أعدّه: ${req.user.name}، ${W.dateText(now, lang, true)}`
    });
    await audit.record(req, { action: 'report.exported', resource: 'reports', resourceId: report.id, summary: `${report.titleEn}: ${result.rows.length} rows`, meta: { filters, format: 'pdf' } });
    const day = require('../../lib/cairoDay').dayKey(now);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${report.id}-${day}.pdf"; filename*=UTF-8''${encodeURIComponent(`${titles[lang]} ${day}.pdf`)}`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buf);
};

// The portal reports when a report or record is printed or saved as PDF, for the audit log
exports.printed = async (req, res) => {
    const what = String(req.body.what || '').slice(0, 80);
    if (!what) throw new HttpError(400, 'Invalid request.');
    await audit.record(req, { action: 'report.printed', resource: 'reports', resourceId: what, summary: String(req.body.title || '').slice(0, 200), meta: req.body.filters && typeof req.body.filters === 'object' ? req.body.filters : undefined });
    res.json({ ok: true });
};
