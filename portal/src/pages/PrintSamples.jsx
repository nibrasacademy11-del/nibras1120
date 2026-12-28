import { useSearchParams } from 'react-router-dom';
import { useMemo } from 'react';
import { useI18n } from '../i18n.jsx';
import { sitePrice } from '../sitePrice.js';
import { useLoad } from '../components/ui.jsx';
import { CertificateSheet, previewDesign } from './Certificates.jsx';
import { Paper, PaperButtons } from '../components/Paper.jsx';

// Every document a customer receives on paper, filled with made-up data, to check the design.
// ?doc=receipt|quote|cert_module|cert_program|statement shows one document only (for PDFs).

const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
const SITE = 'https://www.nibras-ac.com';

const CERT = (kind) => ({
  cert_num: kind === 'program' ? 'NC-0000146' : 'NC-0000145', trainee_name: 'محمد علي حسن', nameEn: 'Mohamed Ali Hassan', issue_date: today, hours: kind === 'program' ? 0 : 36, status: 'Valid',
  accreditations: [{ nameAr: 'المجلس الدولي للتدريب', nameEn: 'International Training Council', number: 'ITC-2291' }]
});

const DESIGN = (kind) => ({
  ...previewDesign({
    titleAr: kind === 'program' ? 'شهادة إتمام برنامج' : 'شهادة إتمام محور', titleEn: kind === 'program' ? 'Program Completion Certificate' : 'Module Completion Certificate',
    introAr: 'تشهد أكاديمية نبراس للتدريب والتأهيل المهني بأن', introEn: 'Nibras Academy for Training & Professional Qualification certifies that',
    bodyAr: kind === 'program' ? 'قد أتم بنجاح جميع متطلبات برنامج «ماجستير إدارة الأعمال التنفيذي»' : 'قد أتم بنجاح متطلبات محور «القيادة الاستراتيجية» ضمن برنامج «ماجستير إدارة الأعمال التنفيذي»',
    bodyEn: kind === 'program' ? 'has successfully completed all requirements of the “Executive MBA” program' : 'has successfully completed the module “Strategic Leadership” of the “Executive MBA” program',
    signatures: [{ nameAr: 'د. أحمد سالم', nameEn: 'Dr. Ahmed Salem', titleAr: 'المدير الأكاديمي', titleEn: 'Academic Director' }, { nameAr: 'أ. منى فاروق', nameEn: 'Mona Farouk', titleAr: 'مدير الأكاديمية', titleEn: 'Academy Director' }]
  }, kind)
});

const VERIFY = `${SITE}/pages/ar/receipt.html?no=RC-000231&k=0123456789abcdef`;
const NAME = 'محمد علي حسن';
const round = (v) => Math.round(v * 100) / 100;

// The papers, on two programs of the website with their real prices
function papersOf(programs) {
  const priced = programs.map((p) => ({ ...p, site: sitePrice(p) })).filter((p) => p.site.full > 0);
  const one = priced.find((p) => p.type === 'master') || priced[0];
  if (!one) return null;
  const two = priced.find((p) => p.type === 'diploma' && p !== one) || priced.find((p) => p !== one) || one;
  const [price, currency, title] = [one.site.full, one.site.currency, one.titleAr];
  const part = round(price / 4);
  const last = round(price - part * 3);
  const paid = [1, 2].map((n) => ({ _id: `p${n}`, receiptNo: `RC-00023${n - 1}`, amount: part, currency, method: 'bank_transfer', paidAt: daysAgo(60 - n * 30), forWhat: title }));
  const issued = { no: 'ST-000018', status: 'valid', createdAt: daysAgo(0), name: NAME, customerNo: 'NB-000101', phone: '+966 55 000 0000', addressedTo: '', note: '' };
  const payment = {
    _id: 'sample', receiptNo: 'RC-000231', status: 'confirmed', amount: part, currency, method: 'bank_transfer', reference: 'TRX-55310', paidAt: daysAgo(0), refundedAmount: 0, installmentNo: 2,
    customer: { customerNo: 'NB-000101', nameAr: NAME }, account: { nameAr: 'الحساب البنكي' }, charge: { chargeNo: 'CH-000044', description: title },
    enrollment: { enrollmentNo: 'EN-000044', programTitleAr: title }, collectedBy: { name: 'أحمد سمير' }
  };
  const commission = round(part * 0.05);
  return {
    receipt: ['receipt', { item: payment, verifyUrl: VERIFY }],
    issued_statement: ['issued', { item: { ...issued, kind: 'statement', programs: [title], payments: paid, totals: [{ currency, amount: round(part * 2) }], remaining: [{ currency, amount: round(price - part * 2) }] }, verifyUrl: VERIFY }],
    quote: ['issued', { item: { ...issued, kind: 'quote', no: 'QT-000007', validUntil: daysAgo(-14), discountPercent: 10, totals: [{ currency, amount: round((price + (two === one ? 0 : two.site.full)) * 0.9) }],
      items: [...new Set([one, two])].map((p) => ({ titleAr: p.titleAr, titleEn: p.titleEn, type: p.type, price: p.site.full, currency: p.site.currency })) }, verifyUrl: VERIFY }],
    statement: ['account', { customer: { nameAr: NAME, customerNo: 'NB-000101' }, data: {
      byCurrency: [{ currency, charged: price, paid: round(part * 2), remaining: round(price - part * 2) }],
      charges: [{ _id: 'c1', description: title, currency, installmentStatus: [
        { no: 1, dueDate: daysAgo(30), amount: part, remaining: 0, status: 'paid' }, { no: 2, dueDate: daysAgo(0), amount: part, remaining: 0, status: 'paid' },
        { no: 3, dueDate: daysAgo(-30), amount: part, remaining: part, status: 'due' }, { no: 4, dueDate: daysAgo(-60), amount: last, remaining: last, status: 'due' }] }],
      payments: paid } }],
    payslip: ['payslip', { month: today.slice(0, 7), line: { name: 'أحمد سمير', employeeNo: 'EMP-0004', jobTitle: 'مسوق', teamName: 'فريق النور', currency, basic: 3000, commission: 850, bonus: 200, bonusNote: 'تحقيق المستهدف', advanceDeduction: 300, deduction: 50, deductionNote: 'تأخير', net: 3700, attendance: { present: 25, workingDays: 26, absent: 1, leave: 0, lateMinutes: 40 } } }],
    commission: ['commission', { data: {
      user: { name: 'أحمد سمير' }, period: today.slice(0, 7), totals: [{ currency, earned: round(commission * 3), reversed: 0, net: round(commission * 3), paid: commission }],
      lines: [1, 2, 3].map((n) => ({ date: daysAgo(n * 6), receiptNo: `RC-00020${n}`, customer: { nameAr: NAME }, enrollment: { programTitleAr: title }, commissionable: part, rate: 5, amount: commission, currency, status: n === 3 ? 'paid' : 'due', role: 'employee' }))
    } }]
  };
}
const PAPER_KEYS = ['receipt', 'issued_statement', 'quote', 'statement', 'payslip', 'commission'];
const CERTS = { cert_module: 'module', cert_program: 'program' };
const DOCS = [...PAPER_KEYS, ...Object.keys(CERTS)];

export default function PrintSamples() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const doc = DOCS.includes(params.get('doc')) ? params.get('doc') : 'receipt';
  const programs = useLoad('/api/v2/programs?limit=500');
  const papers = useMemo(() => (programs.data ? papersOf(programs.data.items || []) : null), [programs.data]);
  const paper = papers && papers[doc];
  return (
    <div className="samples samples--one">
      <div className="no-print">
        <h1 className="page-title">{t('printSamplesNav')}</h1>
        <p className="muted">{t('psHint')}</p>
        <div className="tabs">{DOCS.map((k) => <button key={k} type="button" className={`tab${doc === k ? ' active' : ''}`} onClick={() => setParams({ doc: k })}>{t(`ps_${k}`)}</button>)}</div>
        <div className="row" style={{ marginBottom: 14 }}>
          {paper && <PaperButtons key={doc} kind={paper[0]} data={paper[1]} />}
          {CERTS[doc] && <button type="button" className="btn btn--primary" onClick={() => window.print()}>{t('printPdf')}</button>}
        </div>
      </div>
      {paper && <Paper key={doc} kind={paper[0]} data={paper[1]} />}
      {CERTS[doc] && <div className="sample-doc sample-doc--cert"><CertificateSheet cert={CERT(CERTS[doc])} design={DESIGN(CERTS[doc])} verifyUrl={`${SITE}/pages/ar/verify.html?code=${CERTS[doc] === 'program' ? 'NC-0000146' : 'NC-0000145'}`} /></div>}
    </div>
  );
}
