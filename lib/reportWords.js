// How the values stored in the database are written in a report (the PDF of the reports page):
// the same names the staff portal shows (portal/src/labels.js).

const pair = (ar, en) => ({ ar, en });
const STATUS = {
    customers: { lead: pair('عميل محتمل', 'Lead'), interested: pair('مهتم', 'Interested'), customer: pair('عميل', 'Customer'), lost: pair('مفقود', 'Lost'), inactive: pair('غير نشط', 'Inactive'), merged: pair('مدمج', 'Merged') },
    enrollments: { active: pair('نشط', 'Active'), on_hold: pair('متوقف مؤقتاً', 'On hold'), completed: pair('مكتمل', 'Completed'), withdrawn: pair('منسحب', 'Withdrawn'), cancelled: pair('ملغي', 'Cancelled') },
    certificates: { Valid: pair('سارية', 'Valid'), Suspended: pair('معلقة', 'Suspended'), Cancelled: pair('ملغاة', 'Cancelled'), Expired: pair('منتهية', 'Expired'), Replaced: pair('مستبدلة', 'Replaced') },
    payments: { confirmed: pair('مؤكدة', 'Confirmed'), pending: pair('بانتظار التأكيد', 'Pending'), voided: pair('ملغاة', 'Voided'), rejected: pair('مرفوضة', 'Rejected') },
    employees: { active: pair('على رأس العمل', 'Active'), left: pair('غادر', 'Left') },
    tasks: { open: pair('مفتوحة', 'Open'), done: pair('منجزة', 'Done'), cancelled: pair('ملغاة', 'Cancelled') },
    complaints: { open: pair('مفتوحة', 'Open'), in_progress: pair('قيد المعالجة', 'In progress'), resolved: pair('محلولة', 'Resolved'), closed: pair('مغلقة', 'Closed') }
};
const KIND = {
    certificates: { legacy: pair('قديمة', 'Legacy'), manual: pair('يدوية', 'Manual'), module: pair('محور', 'Module'), program: pair('برنامج', 'Program') },
    tasks: { task: pair('مهمة', 'Task'), follow_up: pair('متابعة', 'Follow-up') },
    satisfaction: { program: pair('برنامج', 'Program'), service: pair('الخدمة', 'Service'), complaint: pair('شكوى', 'Complaint') }
};
const COMMON = {
    source: { website: pair('الموقع', 'Website'), facebook: pair('فيسبوك', 'Facebook'), instagram: pair('إنستجرام', 'Instagram'), tiktok: pair('تيك توك', 'TikTok'), whatsapp: pair('واتساب', 'WhatsApp'), phone: pair('اتصال', 'Phone'), referral: pair('ترشيح', 'Referral'), walk_in: pair('زيارة', 'Walk-in'), corporate: pair('جهة/شركة', 'Corporate'), event: pair('فعالية', 'Event'), google: pair('جوجل', 'Google'), snapchat: pair('سناب شات', 'Snapchat'), other: pair('أخرى', 'Other') },
    method: { cash: pair('نقدي', 'Cash'), bank_transfer: pair('تحويل بنكي', 'Bank transfer'), card: pair('بطاقة', 'Card'), wallet: pair('محفظة', 'Wallet'), gateway: pair('بوابة دفع', 'Gateway'), cheque: pair('شيك', 'Cheque'), other: pair('أخرى', 'Other') },
    state: { paid: pair('مدفوع', 'Paid'), partial: pair('جزئي', 'Partial'), due: pair('مستحق', 'Due'), overdue: pair('متأخر', 'Overdue') },
    category: { service: pair('الخدمة', 'Service'), program: pair('البرنامج', 'Program'), trainer: pair('المحاضر', 'Trainer'), finance: pair('مالية', 'Finance'), certificate: pair('شهادة', 'Certificate'), technical: pair('تقنية', 'Technical'), other: pair('أخرى', 'Other') },
    priority: { low: pair('منخفضة', 'Low'), normal: pair('عادية', 'Normal'), high: pair('عالية', 'High'), urgent: pair('عاجلة', 'Urgent') },
    role: { super_admin: pair('رئيس مجلس الإدارة', 'Chairman of the Board'), admin: pair('مدير', 'Admin'), hr_manager: pair('مدير الموارد البشرية', 'HR Manager'), finance_manager: pair('المدير المالي', 'Finance Manager'), team_manager: pair('مدير الفرق', 'Teams Manager'), team_leader: pair('قائد فريق', 'Team Leader'), employee: pair('مسوق', 'Marketer'), accountant: pair('محاسب', 'Accountant'), customer_support: pair('المدير التنفيذي', 'Chief Executive Officer'), assistant: pair('المدير التنفيذي', 'Chief Executive Officer'), customer_service: pair('مسؤول شؤون المتدربين', 'Trainee Affairs Officer') },
    actor: { system: pair('النظام', 'System') }
};
const CURRENCY = { EGP: 'ج.م', SAR: 'ر.س', AED: 'د.إ', QAR: 'ر.ق', KWD: 'د.ك', BHD: 'د.ب', OMR: 'ر.ع', USD: 'دولار', EUR: 'يورو' };
const TOTAL = { count: pair('عدد السجلات', 'Records'), open: pair('مفتوحة', 'Open'), late: pair('متأخرة', 'Late'), months: pair('الشهور', 'Months'), programs: pair('البرامج', 'Programs') };
// What the sum of a report's currencies is
const MONEY_TOTAL = { payments: pair('إجمالي المحصّل', 'Total collected'), installments: pair('إجمالي المتبقي', 'Total remaining'), program_profit: pair('صافي الربح', 'Net profit'), revenue_expenses: pair('الصافي', 'Net') };
const FILTER = { from: pair('من', 'From'), to: pair('إلى', 'to'), status: pair('الحالة', 'Status'), source: pair('المصدر', 'Source'), owner: pair('الموظف', 'Employee'), country: pair('الدولة', 'Country'), program: pair('البرنامج', 'Program'), kind: pair('النوع', 'Type'), currency: pair('العملة', 'Currency'), method: pair('طريقة الدفع', 'Method'), state: pair('الحالة', 'State'), period: pair('الشهر', 'Month'), team: pair('الفريق', 'Team'), category: pair('التصنيف', 'Category'), resource: pair('القسم', 'Section'), action: pair('العملية', 'Action') };

const ZONE = 'Africa/Cairo';
const locale = (lang) => (lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn');
const invalid = (d) => Number.isNaN(d.getTime());
const plain = (s) => s.replace(/[\u200e\u200f\u061c]/g, '');
function dateText(v, lang, withTime = false) {
    if (!v) return '';
    const d = new Date(v);
    if (invalid(d)) return String(v);
    const day = plain(d.toLocaleDateString(locale(lang), { day: 'numeric', month: lang === 'en' ? 'short' : 'long', year: 'numeric', timeZone: ZONE }));
    return withTime ? `${day} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: ZONE })}` : day;
}
function monthText(v, lang) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(v || ''));
    return m ? plain(new Date(Date.UTC(+m[1], +m[2] - 1, 15)).toLocaleDateString(locale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' })) : String(v || '');
}
const currencyText = (c, lang) => (lang === 'en' ? c : CURRENCY[c] || c);
const figure = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 });

const named = (reportId, key, v) => (key === 'status' ? STATUS[reportId] : key === 'kind' ? KIND[reportId] : COMMON[key])?.[v];

// One value of a report's row, as it is written on the paper
function cellText(reportId, column, value, lang) {
    if (value === null || value === undefined || value === '') return '';
    if (column.type === 'date') return dateText(value, lang, column.key === 'at');
    if (column.type === 'money' || column.type === 'number') return Number.isFinite(Number(value)) ? figure(value) : String(value);
    if (value instanceof Date) return dateText(value, lang);
    const s = String(value);
    if (s === '✓') return lang === 'en' ? 'Yes' : 'نعم';
    const name = named(reportId, column.key, s);
    if (name) return name[lang];
    if (column.key === 'currency') return currencyText(s, lang);
    if (column.key === 'month') return monthText(s, lang);
    if (column.key === 'collected' && lang !== 'en') return s.replace(/\b([A-Z]{3})\b/g, (c) => currencyText(c, lang));
    if (s === 'بدون برنامج / No program') return s.split(' / ')[lang === 'en' ? 1 : 0];
    return s.replace(/\s+/g, ' ').trim();
}

module.exports = { STATUS, KIND, COMMON, TOTAL, MONEY_TOTAL, FILTER, cellText, named, dateText, monthText, currencyText, figure };
