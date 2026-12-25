// The verification centre: a certificate by its number or its code, a partner, or a document
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, View } from 'react-native';
import { Btn, Cl, Err, F1, Field, Ib, Icon, Note, Page, Phone, Rw, Seg, Select, T, useTheme } from '@/kit';
import { API_URL, ApiError, api, errorText } from '@/lib/api';
import { date, ltr } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useInquiry, useWho } from '@/lib/inquiry';
import { openPublic } from '@/lib/web';
import { PartnersGrid } from '@/screens/partners-grid';
import { Scanner } from '@/screens/scanner';
import { Sent } from '@/screens/sent';
import { useTalk } from '@/screens/talk';

type Cert = { cert_num: string; trainee_name: string; nameEn?: string; program_name: string; programNameEn?: string; moduleName?: string; issue_date?: string; status: string; hours?: number; replacedByNumber?: string; pdf_url?: string | null };
// The code printed on a certificate is a link to the website's verification page
const codeIn = (x: string) => { const m = /[?&](?:code|cert|id)=([^&#]+)/i.exec(x) || /\/(?:verify|certificates)\/([^/?#]+)/i.exec(x); return (m ? decodeURIComponent(m[1]) : x).trim(); };
export default function Verify() {
  const { t } = useI18n();
  const talk = useTalk();
  const code = useLocalSearchParams<{ code?: string }>().code;
  const [tab, setTab] = useState<'cert' | 'body' | 'doc'>('cert');
  return (
    <Page t={t('مركز التحقق', 'Verification centre')}>
      <Seg at={tab} onPick={setTab} items={[{ k: 'cert', t: t('شهادة', 'Certificate') }, { k: 'body', t: t('جهة اعتماد', 'Body') }, { k: 'doc', t: t('مستند', 'Document') }]} style={{ marginTop: 4, marginBottom: 20 }} />
      {tab === 'cert' ? <ByNumber first={code} /> : tab === 'body' ? (
        <><T c="ink2">{t('الجهات التي تعلنها أكاديمية نبراس. اطلب المستند إذا احتجته جهة عملك.', 'The bodies Nibras Academy declares. Ask for the document if your employer needs it.')}</T><PartnersGrid /><Btn k="s" glyph="wa" t={t('اطلب مستند الاعتماد', 'Ask for the accreditation document')} onPress={() => talk(t('مرحباً نبراس، أرغب في الاطلاع على مستند الاعتماد.', 'Hello Nibras, I would like to see the accreditation document.'))} style={{ marginTop: 22 }} /></>
      ) : <ByDocument />}
    </Page>
  );
}
function ByNumber({ first }: { first?: string }) {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const [n, setN] = useState(first || '');
  const [r, setR] = useState<Cert | null>(null);
  const [err, setErr] = useState('');
  const [none, setNone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState(false);
  const check = async (x = n) => {
    const code = codeIn(x);
    if (!code) return;
    setBusy(true); setErr(''); setNone(false); setR(null);
    try { setR((await api<{ certificate: Cert }>(`/api/certificates/${encodeURIComponent(code)}`, { auth: false })).certificate); } catch (e) { if (e instanceof ApiError && e.status === 404) setNone(true); else setErr(errorText(e, lang)); }
    setBusy(false);
  };
  const asked = useRef(false);
  useEffect(() => { if (first && !asked.current) { asked.current = true; check(first); } });
  const good = r?.status === 'Valid';
  const rows: [string, string][] = r ? [[t('الحاصل عليها', 'Holder'), t(r.trainee_name, r.nameEn || r.trainee_name)], [t('البرنامج', 'Program'), r.moduleName || t(r.program_name, r.programNameEn || r.program_name)], ...(r.issue_date ? [[t('تاريخ الإصدار', 'Issued'), date(r.issue_date, lang, { year: true })] as [string, string]] : []), ...(r.hours ? [[t('عدد الساعات', 'Hours'), ltr(r.hours)] as [string, string]] : []), [t('رقم الشهادة', 'Number'), ltr(r.cert_num)]] : [];
  return (
    <>
      <Field label={t('رقم الشهادة', 'Certificate number')} ltr value={n} onChange={(x) => { setN(x); setNone(false); }} placeholder="NC-2026-0000" autoCapitalize="characters" autoCorrect={false} onSubmitEditing={() => check()} returnKeyType="search" />
      <Rw g={10} style={{ marginTop: 12 }}><Btn icon="shield-check" t={t('تحقّق', 'Check')} disabled={!n.trim()} loading={busy} onPress={() => check()} style={{ flex: 1 }} /><Ib n="grid" s={23} kind="f" box={54} label={t('امسح رمز الشهادة', 'Scan the certificate’s code')} onPress={() => setScan(true)} /></Rw>
      <Err t={err} />
      {r ? (
        <View style={{ marginTop: 18, padding: 18, borderRadius: 20, backgroundColor: good ? c.oks : c.bads }}>
          <Rw g={12}><Icon n={good ? 'badge-check' : 'info'} s={30} c={good ? 'ok' : 'bad'} /><F1><T v="h2">{good ? t('معتمدة وصالحة', 'Genuine and valid') : t('هذه الشهادة غير سارية', 'This certificate is not valid')}</T><T size={13.5} c="ink2">{t('من سجل أكاديمية نبراس', 'From the Nibras Academy register')}</T></F1></Rw>
          <View style={{ marginTop: 12 }}>{rows.map(([a, b]) => <Rw key={a} g={14} style={{ alignItems: 'flex-start', paddingVertical: 9, borderTopWidth: 1, borderColor: c.line }}><T size={14} c="ink2" style={{ width: 104 }}>{a}</T><F1><T f="b">{b}</T></F1></Rw>)}</View>
          {r.replacedByNumber ? <T v="sm" f="b">{t(`صدرت بدلاً منها الشهادة رقم ${ltr(r.replacedByNumber)}`, `Replaced by certificate ${r.replacedByNumber}`)}</T> : null}
          {r.pdf_url ? <Btn k="s" sm icon="file-text" t={t('عرض الشهادة', 'See the certificate')} onPress={() => openPublic(r.pdf_url?.startsWith('http') ? r.pdf_url! : `${API_URL}${r.pdf_url}`)} style={{ marginTop: 8 }} /> : null}
        </View>
      ) : none ? <Note style={{ marginTop: 18 }}>{t('لا توجد شهادة بهذا الرقم. راجع الرقم كما هو مطبوع، أو تواصل معنا لمراجعة البيانات.', 'No certificate has this number. Check it as printed, or contact us to go over the details.')}</Note> : (
        <><T v="h2" style={{ marginTop: 26, marginBottom: 4 }}>{t('أين أجد الرقم؟', 'Where is the number?')}</T><T c="ink2">{t('أسفل الشهادة، بجوار رمز التحقق. يمكنك مسح الرمز بالكاميرا بدلاً من كتابته.', 'At the bottom of the certificate, beside its code. You can scan the code instead of typing.')}</T></>
      )}
      <Modal visible={scan} animationType="slide" onRequestClose={() => setScan(false)}>{scan ? <Scanner t={t('ضع رمز الشهادة داخل المربع', 'Put the certificate’s code in the square')} onClose={() => setScan(false)} onCode={(x) => { setScan(false); const y = codeIn(x); setN(y); check(y); }} /> : null}</Modal>
    </>
  );
}
function ByDocument() {
  const { t } = useI18n();
  const w = useWho();
  const { busy, send } = useInquiry();
  const [kind, setKind] = useState('');
  const [no, setNo] = useState('');
  const [name, setName] = useState('');
  const [done, setDone] = useState(false);
  const KINDS = [['إيصال دفع', 'Payment receipt'], ['إفادة تسجيل', 'Registration statement'], ['خطاب رسمي', 'Official letter'], ['مستند آخر', 'Another document']] as const;
  const go = async () => { if (await send({ name: w.name, phone: w.phone, email: w.email, inquiryType: 'التحقق من مستند', subject: `التحقق من مستند: ${kind}`, message: `نوع المستند: ${kind}\nرقم المستند: ${no.trim() || 'غير مكتوب'}\nالاسم المكتوب عليه: ${name.trim()}` })) { setKind(''); setNo(''); setName(''); setDone(true); } };
  return (
    <>
      <T c="ink2" style={{ marginBottom: 16 }}>{t('وصلك إيصال أو إفادة باسم أكاديمية نبراس؟ أرسل بياناتها ويراجعها الفريق.', 'Were you given a receipt or a statement in the name of Nibras Academy? Send its details and the team checks it.')}</T>
      <Cl g={18}>
        <Select label={t('نوع المستند', 'Kind of document')} items={KINDS.map(([ar, en]) => ({ k: ar as string, t: t(ar, en) }))} value={kind} onChange={setKind} />
        <Field label={t('رقم المستند', 'Document number')} hint={t('إن وُجد', 'if any')} ltr value={no} onChange={setNo} />
        <Field label={t('الاسم المكتوب عليه', 'The name on it')} value={name} onChange={setName} />
        <Field label={t('اسمك', 'Your name')} value={w.name} onChange={w.setName} />
        <Phone label={t('رقم الجوال', 'Mobile')} value={w.phone} onChange={w.setPhone} />
        <Btn t={t('اطلب المراجعة', 'Ask for a check')} disabled={!kind || !name.trim() || !w.ok} loading={busy} onPress={go} />
      </Cl>
      <Sent open={done} onClose={() => setDone(false)} t={t('وصل طلبك', 'Your request arrived')} s={t('يراجع الفريق المستند ويتواصل معك على رقمك.', 'The team checks the document and contacts you on your number.')} />
    </>
  );
}
