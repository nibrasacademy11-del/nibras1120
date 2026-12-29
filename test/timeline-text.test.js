const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

test('timeline entries written in English read in Arabic; what people wrote stays as it is', async () => {
    const src = (f) => import(pathToFileURL(path.join(__dirname, '..', 'portal', 'src', f)).href);
    const { timelineText } = await src('timelineText.js');
    const { enumText } = await src('labels.js');
    const say = (g, v) => (enumText[g] && enumText[g][v] ? enumText[g][v].ar : v);
    const ar = (s, type) => timelineText(s, type, say);
    const cases = [
        ['File NB-000004 created', 'created', 'اتعمل الملف NB-000004'],
        ['lead → customer (enrolled)', 'status_changed', 'من «عميل محتمل» لـ «عميل» (سجّل في برنامج)'],
        ['File NB-000014 created from the website (account)', 'created', 'اتعمل الملف NB-000014 من الموقع (حساب جديد)'],
        ['محور أول: completed (all lectures entered)', 'module', 'محور أول: اكتمل (المحور خلص وحضر كل محاضراته)'],
        ['lead → interested', 'status_changed', 'من «عميل محتمل» لـ «مهتم»'],
        ['Contact updated: phone, email', 'updated', 'اتعدلت بيانات التواصل: الموبايل، الإيميل'],
        ['RC-0000011: 500 SAR (bank_transfer) — pending confirmation', 'payment', 'RC-0000011: 500 SAR (تحويل بنكي) — مستنية التأكيد'],
        ['RC-0000011 confirmed', 'payment', 'اتأكدت الدفعة RC-0000011'],
        ['CH-000004 cancelled: غلط', 'charge', 'اتلغى CH-000004: غلط'],
        ['discount approved: CH-1: 100 SAR — تمام', 'finance_approval', 'خصم اتوافق عليه: CH-1: 100 SAR — تمام'],
        ['محور أول: in_progress → approved', 'module', 'محور أول: من «قيد التنفيذ» لـ «معتمد»'],
        ['محور أول: approved → approved (مجموعة 1)', 'module', 'محور أول: من «معتمد» لـ «معتمد» (مجموعة 1)'],
        ['NC-0000001: paper delivered → أحمد', 'certificate', 'NC-0000001: النسخة الورقية اتسلمت لـ أحمد'],
        ['call · no_answer: كلمته', 'communication', 'مكالمة · لم يرد: كلمته'],
        ['WhatsApp: ترحيب', 'communication', 'واتساب: ترحيب'],
        ['EN-000001: status, cohort', 'enrollment_updated', 'EN-000001: اتعدل الحالة، المجموعة'],
        ['Removed from group جروب 1: انسحب', 'enrollment_updated', 'خرج من مجموعة جروب 1 — انسحب'],
        ['Access approved for identity, financial until 2026-12-24 10:00', 'access', 'طلب الاطلاع اتوافق عليه: بيانات الهوية، البيانات المالية لحد 2026-12-24 10:00'],
        ['CP-000001: open → resolved', 'complaint', 'CP-000001: من «مفتوحة» لـ «اتحلت»'],
        ['تعديل RC-1: المبلغ / RC-1 edited: amount', 'payment', 'تعديل RC-1: المبلغ'],
        ['Website account password changed by منى', 'updated', 'منى غيّر كلمة مرور حسابه على الموقع'],
        ["Signed up through Ahmed's link: the file is with them", 'transferred', 'سجّل من لينك Ahmed، والملف معاه']
    ];
    for (const [from, type, to] of cases) assert.equal(ar(from, type), to);
    for (const free of ['Client asked to call: tomorrow', 'ملاحظة عادية', 'VIP → call first']) assert.equal(ar(free, 'note'), free);
});
