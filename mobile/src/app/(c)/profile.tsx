// The customer's own details. An empty one is filled here; a filled one changes by a request the
// academy reviews, because it is printed on certificates and receipts.
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, Field, Icon, Loading, N, Note, Page, Phone, Q, Rw, F1, Select, Sheet, T, Tag, Void, ask, toast, useTheme } from '@/kit';
import { api, errorText } from '@/lib/api';
import { COUNTRIES } from '@/lib/countries';
import { date } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useQuery } from '@/lib/query';
import { useSession } from '@/lib/session';
import { Avatar } from '@/screens/avatar';

type K = 'nameAr' | 'nameEn' | 'phone' | 'email' | 'country' | 'nationality' | 'nationalId' | 'passport' | 'birthDate';
type File = { customerNo: string; fields: { field: K; value: string; locked: boolean }[]; idGiven: boolean; pending: { _id?: string; id?: string; createdAt?: string } | null };
const NAME: Record<K, [string, string]> = { nameAr: ['الاسم بالعربية', 'Name in Arabic'], nameEn: ['الاسم بالإنجليزية', 'Name in English'], phone: ['رقم الجوال', 'Mobile'], email: ['البريد الإلكتروني', 'Email'], country: ['الدولة', 'Country'], nationality: ['الجنسية', 'Nationality'], nationalId: ['رقم الهوية', 'National ID'], passport: ['رقم جواز السفر', 'Passport number'], birthDate: ['تاريخ الميلاد', 'Date of birth'] };

function Input({ k, value, onChange }: { k: K; value: string; onChange: (v: string) => void }) {
  const { t, lang } = useI18n();
  const label = t(...NAME[k]);
  if (k === 'phone') return <Phone label={label} value={value} onChange={onChange} />;
  if (k === 'country') return <Select label={label} search items={COUNTRIES.map((x) => ({ k: x.ar, t: lang === 'en' ? x.en : x.ar }))} value={value} onChange={onChange} />;
  if (k === 'birthDate') return <Field label={label} ltr value={value} onChange={onChange} placeholder="1990-05-28" keyboardType="numbers-and-punctuation" />;
  const ltr = k !== 'nameAr' && k !== 'nationality';
  return <Field label={label} ltr={ltr} value={value} onChange={onChange} type={k === 'email' ? 'email' : undefined} keyboardType={k === 'nationalId' ? 'number-pad' : undefined} autoCapitalize={k === 'passport' ? 'characters' : k === 'nameEn' ? 'words' : undefined} />;
}
export default function Profile() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { me, refresh } = useSession();
  const q = useQuery<File>(me ? '/api/v2/my/profile' : null);
  const [v, setV] = useState<Partial<Record<K, string>>>({});
  const [edit, setEdit] = useState<K | null>(null);
  const [to, setTo] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  if (!me) return <Page t={t('بياناتي', 'My details')}><Void icon="circle-user-round" t={t('ادخل بحسابك', 'Sign in')} s=""><Btn t={t('تسجيل الدخول', 'Sign in')} onPress={() => router.push('/login')} /></Void></Page>;
  const typed = Object.fromEntries(Object.entries(v).filter(([, x]) => x?.trim()));
  const save = async () => {
    if (!await ask({ t: t('حفظ البيانات؟', 'Save the details?'), s: t('راجعها جيداً. بعد الحفظ تتغيّر بطلب يراجعه الفريق فقط.', 'Check them well. After saving, they change only by a request the team reviews.'), yes: t('حفظ', 'Save') })) return;
    setBusy(true);
    try { await api('/api/v2/my/profile', { method: 'POST', body: { values: typed, confirm: true } }); setV({}); await q.reload(); await refresh(); toast(t('حُفظت بياناتك', 'Your details are saved')); } catch (e) { toast(errorText(e, lang), true); }
    setBusy(false);
  };
  const request = async () => {
    if (!edit) return;
    setBusy(true);
    try { await api('/api/v2/my/profile/requests', { method: 'POST', body: { changes: { [edit]: to.trim() }, reason: why.trim() } }); setEdit(null); setTo(''); setWhy(''); await q.reload(); toast(t('أُرسل طلب التعديل', 'Your request is sent')); } catch (e) { toast(errorText(e, lang), true); }
    setBusy(false);
  };
  const cancel = async (id: string) => { try { await api(`/api/v2/my/profile/requests/${id}/cancel`, { method: 'POST', body: {} }); await q.reload(); toast(t('أُلغي الطلب', 'Request cancelled')); } catch (e) { toast(errorText(e, lang), true); } };
  return (
    <Page t={t('بياناتي', 'My details')} refresh={{ refreshing: q.refreshing, refresh: q.refresh }} foot={Object.keys(typed).length ? <Btn t={t('حفظ', 'Save')} loading={busy} onPress={save} style={{ flex: 1 }} /> : null}>
      <Q q={q} load={<Loading />}>
        {(f) => (
          <>
            <View style={{ alignItems: 'center', gap: 6, paddingTop: 6, paddingBottom: 20 }}><Avatar name={me.user.name} s={92} /><T v="h2" center>{me.user.name}</T><N size={15} c="ink3">{f.customerNo}</N></View>
            {f.pending ? <Rw g={12} style={{ padding: 14, borderRadius: 16, marginBottom: 18, backgroundColor: c.gs }}><Icon n="clock" s={21} c="gk" /><F1><T f="b" size={15}>{t('طلب تعديل قيد المراجعة', 'A change request is in review')}</T>{f.pending.createdAt ? <T v="xs" c="ink2">{date(f.pending.createdAt, lang)}</T> : null}</F1>{f.pending._id || f.pending.id ? <Btn sm k="t" t={t('إلغاء', 'Cancel')} onPress={() => cancel(String(f.pending!._id || f.pending!.id))} /> : null}</Rw> : null}
            <Cl g={18}>
              {f.fields.filter((x) => x.locked || (x.field !== 'email' && !(f.idGiven && (x.field === 'nationalId' || x.field === 'passport')))).map((x) => (x.locked ? (
                <View key={x.field}>
                  <T f="b" size={14.5} lh={23} style={{ marginBottom: 7 }}>{t(...NAME[x.field])}</T>
                  <Rw g={10} style={{ minHeight: 54, paddingStart: 16, paddingEnd: 8, borderRadius: 16, backgroundColor: c.fld }}>
                    <F1>{x.field === 'nameAr' || x.field === 'nationality' || x.field === 'country' ? <T f="s">{x.value}</T> : <T f="s" style={{ writingDirection: 'ltr' }}>{x.field === 'birthDate' ? date(x.value, lang, { year: true }) : `\u2066${x.value}\u2069`}</T>}</F1>
                    {f.pending ? <Icon n="lock" s={18} c="ink3" /> : <Btn sm k="t" t={t('اطلب التعديل', 'Ask to change')} onPress={() => { setEdit(x.field); setTo(''); }} />}
                  </Rw>
                </View>
              ) : <Input key={x.field} k={x.field} value={v[x.field] || ''} onChange={(y) => setV((o) => ({ ...o, [x.field]: y }))} />))}
            </Cl>
            {f.fields.some((x) => !x.locked) ? <Tag icon="info" t={t('أكمل الخانات الفارغة', 'Fill in the empty ones')} style={{ alignSelf: 'center', marginTop: 18 }} /> : <Note style={{ marginTop: 18 }}>{t('تُطبع هذه البيانات على شهاداتك وإيصالاتك، لذلك تتغيّر بطلب يراجعه الفريق.', 'These are printed on your certificates and receipts, so the team reviews any change.')}</Note>}
          </>
        )}
      </Q>
      <Sheet open={!!edit} onClose={() => setEdit(null)} t={edit ? t(`تعديل ${NAME[edit][0]}`, `Change: ${NAME[edit][1]}`) : ''} s={t('يراجعه فريق نبراس، ويصلك الرد في إشعار.', 'The Nibras team reviews it, and you are told the answer.')} foot={<Btn t={t('أرسل الطلب', 'Send the request')} disabled={!to.trim() || why.trim().length < 5} loading={busy} onPress={request} />}>
        <Cl g={16}>{edit ? <Input k={edit} value={to} onChange={setTo} /> : null}<Field label={t('سبب التعديل', 'Why')} lines={2} value={why} onChange={setWhy} placeholder={t('مثال: يوجد خطأ في كتابة الاسم', 'For example: the name is misspelled')} /></Cl>
      </Sheet>
    </Page>
  );
}
