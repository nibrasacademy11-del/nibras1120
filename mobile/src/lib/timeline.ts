// The timeline of a customer's file in Arabic, by the CRM's own rules (portal/src/timelineText.js):
// entries are kept as they were written, many in English; what is not known is shown as it is.
import { curName, ltr, num } from './format';
import { CHANNELS, METHODS, MODULE, OUTCOMES, SECTIONS, SOURCES, STATUS } from './team';

const heads = (o: Record<string, readonly [string, ...unknown[]]>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v[0]]));
export const FIELD_NAMES: Record<string, string> = {
  nameAr: 'الاسم بالعربي', nameEn: 'الاسم بالإنجليزي', source: 'المصدر', sourceDetail: 'تفاصيل المصدر', status: 'الحالة', lostReason: 'سبب الفقد', segment: 'التصنيف', tags: 'العلامات',
  phone: 'الموبايل', phone2: 'رقم تاني', whatsapp: 'واتساب', email: 'الإيميل', address: 'العنوان', job: 'الوظيفة', city: 'المدينة', country: 'الدولة',
  nationality: 'الجنسية', birthDate: 'تاريخ الميلاد', gender: 'النوع', nationalId: 'رقم الهوية', nationalIdLast4: 'رقم الهوية', passport: 'رقم الجواز', passportLast4: 'رقم الجواز',
  owner: 'الموظف المسؤول', team: 'الفريق', cohort: 'المجموعة', notes: 'الملاحظات', enrolledAt: 'تاريخ التسجيل', reason: 'السبب', registeredAt: 'تاريخ التسجيل', wording: 'الصياغة', recipientName: 'الاسم', names: 'الاسم',
  recipient_name: 'الاسم', program_name: 'البرنامج', issue_date: 'تاريخ الإصدار', hours: 'الساعات', grade: 'التقدير'
};
const WORDS: Record<string, string> = {
  open: 'مفتوحة', in_progress: 'قيد التنفيذ', resolved: 'اتحلت', closed: 'مقفولة', done: 'تمت', cancelled: 'ملغية', approved: 'اتوافق عليه', rejected: 'اترفض', pending: 'مستني', revoked: 'اتسحبت', expired: 'انتهت',
  Valid: 'سارية', Suspended: 'موقوفة', Revoked: 'ملغية', Replaced: 'اتبدلت', printed: 'اتطبعت', ready: 'جاهزة للاستلام', shipped: 'اتشحنت', delivered: 'اتسلمت',
  discount: 'خصم', refund: 'استرداد', void_payment: 'إلغاء دفعة', void_expense: 'إلغاء مصروف', program: 'البرنامج', lecture: 'المحاضرة', service: 'الخدمة', complaint: 'الشكوى', message: 'رسالة',
  account: 'حساب جديد', enrollment_request: 'طلب تسجيل', contact_form: 'رسالة تواصل', application_form: 'استمارة تسجيل'
};

// The words of the system's own values, by group
const SAY: Record<string, Record<string, string>> = {
  section: SECTIONS,
  moduleStatus: heads(MODULE), channel: heads(CHANNELS), status: heads(STATUS), source: SOURCES, payMethod: METHODS, outcome: Object.fromEntries(OUTCOMES),
};
const say = (g: string, v: string) => SAY[g]?.[v] || v;
type Rule = [RegExp, (...m: string[]) => string | null, string?];

// Where a file came from, written by the system (application_form…); what people typed stays as it is
export const timelineSource = (v: string) => WORDS[v] || v;

// Amounts as the app writes them, and numbers of receipts and files kept whole inside an Arabic line
export const tidy = (s: string) => s.replace(/(\d+(?:\.\d+)?) (SAR|EGP|USD|AED|KWD|QAR|BHD|OMR|EUR|GBP)\b/g, (_, n, c) => `${num(+n)} ${curName(c)}`).replace(/\b[A-Z]{2,4}-\d{4,}\b/g, (x) => ltr(x.replace('-', '\u2060-\u2060')));
export const timelineText = (summary: string, type: string) => tidy(inArabic(summary, type));

function inArabic(summary: string, type: string): string {
  const s = String(summary || '');
  if (['note', 'archived', 'restored'].includes(type)) return s;   // typed by people
  const word = (v: string, ...groups: string[]): string => {
    for (const g of groups) { const x = say(g, v); if (x && x !== v) return x; }
    return WORDS[v] || v;
  };
  const fields = (list: string) => list.split(', ').map((f) => FIELD_NAMES[f] || f).join('، ');
  const sections = (list: string) => list.split(', ').map((f) => word(f, 'section')).join('، ');
  const mod = (v: string) => word(v, 'moduleStatus');
  const note = (v?: string) => (v ? ` — ${v}` : '');
  // [pattern, how it reads in Arabic, only for this type of entry]
  const rules: Rule[] = [
    [/^تعديل .+? \/ .+ edited: .+$/s, () => s.split(' / ')[0]],
    [/^(اتبعت إيصال .+?) \/ Receipt .+$/s, (a) => a],
    [/^Access requested by (.+?): (.+)$/s, (who, list) => `${who} طلب يشوف: ${sections(list)}`],
    [/^Access (\w+) for (.+?)(?: until (.+))?$/s, (st, list, until) => `طلب الاطلاع ${word(st)}: ${sections(list)}${until ? ` لحد ${until}` : ''}`],
    [/^Access (\w+) \((.+)\)$/s, (st, list) => `صلاحية الاطلاع ${word(st)}: ${sections(list)}`],
    [/^Follow-up scheduled for (.+)$/s, (at) => `اتحددت متابعة يوم ${at}`],
    [/^Follow-up: (.+)$/s, (x) => `متابعة: ${x}`],
    [/^Task: (.+)$/s, (x) => `مهمة: ${x}`],
    [/^(.+): (open|done|cancelled)( — .+)?$/s, (x, st, n) => `${x}: ${WORDS[st]}${n || ''}`, 'task'],
    [/^(\S+): (\w+) → (\w+)$/, (no, a, b) => `${no}: من «${word(a)}» لـ «${word(b)}»`, 'complaint'],
    [/^(\w+): (\d)\/5( — .+)?$/s, (k, n, c) => `تقييم ${word(k)}: ${n} من 5${c || ''}`, 'satisfaction'],
    [/^WhatsApp: (.+)$/s, (x) => `واتساب: ${word(x)}`],
    [/^Email from (\S+): (.+)$/s, (a, x) => `إيميل من ${a}: ${x}`],
    [/^Website enrollment request: (.*)$/s, (x) => `طلب تسجيل من الموقع: ${x}`],
    [/^Website registration form: (.*)$/s, (x) => `استمارة تسجيل من الموقع: ${x}`],
    [/^Website message: (.*)$/s, (x) => `رسالة من الموقع: ${x}`],
    [/^Payment reminder \((\w+)\)$/, (c) => `تذكير بالدفع (${word(c, 'channel')})`],
    [/^(\w+)(?: · (\w+))?: (.*)$/s, (c, o, x) => (say('channel', c) === c ? null : `${say('channel', c)}${o ? ` · ${word(o, 'outcome')}` : ''}: ${x}`), 'communication'],
    [/^Website account created by (.+) \((.+)\)$/, (who, e) => `${who} عمل حساب على الموقع (${e})`],
    [/^Full identity number viewed$/, () => 'اتفتح رقم الهوية بالكامل'],
    [/^Customer number (.+) → (.+)$/, (a, b) => `رقم العميل اتغير من ${a} لـ ${b}`],
    [/^File (\S+) created from the website \((.*)\)$/s, (no, x) => `اتعمل الملف ${no} من الموقع (${word(x, 'source')})`],
    [/^File (\S+) created$/, (no) => `اتعمل الملف ${no}`],
    [/^Linked to the customer portal account$/, () => 'اتربط بحساب العميل على الموقع'],
    [/^Website account opened as (\S+) with the same phone or email\..*$/s, (no) => `اتفتح حساب على الموقع برقم ${no} بنفس الموبايل أو الإيميل. راجعه وادمجه في الملف ده عشان العميل يدخل على صفحته.`],
    [/^Same phone or email as (\S+)\..*$/s, (no) => `نفس الموبايل أو الإيميل بتاع ${no}. ما اتربطش لوحده: لازم موظف يراجع ويدمج.`],
    [/^(\w+) → customer \(enrolled\)$/, (a) => `من «${word(a, 'status')}» لـ «عميل» (سجّل في برنامج)`],
    [/^(\w+) → (\w+)$/, (a, b) => `من «${word(a, 'status')}» لـ «${word(b, 'status')}»`, 'status_changed'],
    [/^Updated: (.+)$/s, (l) => `اتعدل: ${fields(l)}`],
    [/^Contact updated: (.+)$/s, (l) => `اتعدلت بيانات التواصل: ${fields(l)}`],
    [/^Identity updated: (.+)$/s, (l) => `اتعدلت بيانات الهوية: ${fields(l)}`],
    [/^(\S+) merged into this file$/, (no) => `اتدمج الملف ${no} هنا`],
    [/^Merged into (\S+)$/, (no) => `اتدمج في الملف ${no}`],
    [/^Document added: (.+)$/s, (x) => `اتضاف مستند: ${x}`],
    [/^New version (\d+) of (.+)$/s, (n, x) => `نسخة جديدة (${n}) من ${x}`],
    [/^Payment statement (\S+) issued$/, (no) => `صدرت إفادة بالمدفوعات ${no}`],
    [/^Price quote (\S+) issued$/, (no) => `صدر عرض سعر ${no}`],
    [/^Completed by the customer on the website: (.+)$/s, (l) => `العميل كمّل بياناته من الموقع: ${fields(l)}`],
    [/^Change requested on the website: (.+?) — (.+)$/s, (l, r) => `العميل طلب تعديل بياناته: ${fields(l)} — ${r}`],
    [/^Change request cancelled by the customer$/, () => 'العميل لغى طلب التعديل'],
    [/^Change request (\w+)(?:: (.+?))?(?: — reissued (.+))?$/s, (st, n, re) => `طلب التعديل ${word(st)}${n ? `: ${n}` : ''}${re ? ` — اتعاد إصدار ${re}` : ''}`],
    [/^Transferred with the files of a departing employee$/, () => 'اتنقل مع ملفات موظف ساب الشغل'],
    [/^Transferred to (.+)$/s, (x) => `اتنقل إلى ${x}`],
    [/^Signed up through (.+)'s link: the file is with them$/, (x) => `سجّل من لينك ${x}، والملف معاه`],
    [/^(\S+) cancelled: (.+)$/s, (no, r) => `اتلغى ${no}: ${r}`, 'charge'],
    [/^(\S+): (.+) \((\w+)\)( — pending confirmation)?$/s, (no, a, m, p) => `${no}: ${a} (${word(m, 'payMethod')})${p ? ' — مستنية التأكيد' : ''}`, 'payment'],
    [/^(\S+) rejected: (.+)$/s, (no, r) => `اترفضت الدفعة ${no}: ${r}`, 'payment'],
    [/^(\S+) confirmed$/, (no) => `اتأكدت الدفعة ${no}`, 'payment'],
    [/^(\S+) requested: (.+)$/s, (no, a) => `اتطلب استرداد ${no}: ${a}`, 'refund'],
    [/^(discount|refund|void_payment|void_expense) (approved|rejected): (.+)$/s, (k, st, x) => `${WORDS[k]} ${WORDS[st]}: ${x}`, 'finance_approval'],
    [/^(\S+): paper (\w+)(?: → (.+))?$/s, (no, st, who) => `${no}: النسخة الورقية ${word(st)}${who ? ` لـ ${who}` : ''}`, 'certificate'],
    [/^(\S+): corrected \((.+)\)$/s, (no, l) => `${no}: اتصححت (${fields(l)})`, 'certificate'],
    [/^(\S+): deleted( — .+)?$/s, (no, r) => `${no}: اتمسحت${r || ''}`, 'certificate'],
    [/^(\S+): linked \(issued by hand\)$/, (no) => `${no}: اتربطت بالملف (صادرة يدوي)`, 'certificate'],
    [/^(\S+): (\w+) → (\w+) — (.+)$/s, (no, a, b, r) => `${no}: من «${word(a)}» لـ «${word(b)}» — ${r}`, 'certificate'],
    [/^(.+) \(issued by hand\)$/s, (x) => `${x} (صادرة يدوي)`, 'certificate'],
    [/^(.+) \(bundle (\S+)\)$/s, (x, no) => `${x} (مجموعة ${no})`, 'certificate'],
    [/^(.+) \(reissue of (\S+)\)$/s, (x, no) => `${x} (بدل ${no})`, 'certificate'],
    [/^(.+) \((\d+) modules\)$/s, (x, n) => `${x} (${n} محور)`, 'enrolled'],
    [/^(\S+): (\d+) modules added$/, (no, n) => `${no}: اتضاف ${n} محور`],
    [/^(\S+): all required modules approved$/, (no) => `${no}: خلّص كل المحاور المطلوبة`],
    [/^Added to group (.+)$/s, (x) => `اتضاف لمجموعة ${x.replace(/^مجموعة /, '')}`],
    [/^Removed from group (.*?): (.*)$/s, (x, r) => `خرج من مجموعة ${x.replace(/^مجموعة /, '')}${note(r)}`],
    [/^(\S+): ([\w, ]+)$/, (no, l) => `${no}: اتعدل ${fields(l)}`, 'enrollment_updated'],
    [/^(.+): completed \((?:module finished, )?all lectures entered\)$/s, (x) => `${x}: اكتمل (المحور خلص وحضر كل محاضراته)`],
    [/^(.+): (\w+) → (\w+)( \(.+\))?( — .+)?$/s, (x, a, b, g, n) => `${x}: من «${mod(a)}» لـ «${mod(b)}»${g || ''}${n || ''}`, 'module']
  ];
  for (const [re, ar, only] of rules) {
    if (only && only !== type) continue;
    const m = s.match(re);
    if (!m) continue;
    const out = ar(...m.slice(1));
    if (out) return out;
  }
  return s;
}
