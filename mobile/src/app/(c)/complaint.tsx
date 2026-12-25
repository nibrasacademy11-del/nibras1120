import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, Field, List, Page, Row, Select, Sheet, T, Tag, Void, type SqKind, type TagKind } from '@/kit';
import { api, errorText } from '@/lib/api';
import { date } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useQuery } from '@/lib/query';
import { useSession } from '@/lib/session';
import { toast } from '@/kit';
import { Sent } from '@/screens/sent';

type Item = { _id: string; complaintNo: string; subject: string; description: string; status: string; resolution?: string; createdAt: string; updates?: { note?: string; text?: string; at?: string; public?: boolean }[] };
const CATS = [['service', 'الخدمة والمتابعة', 'Service'], ['program', 'البرنامج والمحاضرات', 'Program and lectures'], ['trainer', 'المحاضر', 'Lecturer'], ['finance', 'المدفوعات', 'Payments'], ['certificate', 'الشهادات', 'Certificates'], ['technical', 'التطبيق والموقع', 'App and website'], ['other', 'أخرى', 'Other']] as const;
const ST: Record<string, [string, string, TagKind, SqKind]> = { open: ['وصلت', 'Received', 'go', 'go'], in_progress: ['قيد المتابعة', 'In progress', 'go', 'go'], resolved: ['تم الحل', 'Solved', 'ok', 'ok'], closed: ['مغلقة', 'Closed', '', ''] };
export default function Complaint() {
  const { t, lang } = useI18n();
  const { me } = useSession();
  const q = useQuery<{ items: Item[] }>(me ? '/api/v2/complaints' : null);
  const [cat, setCat] = useState<string>('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState<Item | null>(null);
  if (!me) return <Page t={t('شكوى أو ملاحظة', 'Complaint or note')}><Void icon="message-circle-warning" t={t('ادخل بحسابك', 'Sign in')} s={t('لنربط الشكوى ببرنامجك، ويصلك الرد هنا.', 'So we link it to your program, and you get the answer here.')}><Btn t={t('تسجيل الدخول', 'Sign in')} onPress={() => router.push('/login')} /><Btn k="t" t={t('أو راسلنا بدون حساب', 'Or write to us without an account')} onPress={() => router.replace('/contact' as any)} /></Void></Page>;
  const send = async () => {
    const c = CATS.find(([k]) => k === cat);
    if (!c) return;
    setBusy(true);
    try { await api('/api/v2/complaints', { method: 'POST', body: { subject: c[1], description: text.trim(), category: c[0], priority: 'medium' } }); setText(''); setCat(''); setDone(true); q.reload(); } catch (e) { toast(errorText(e, lang), true); }
    setBusy(false);
  };
  const list = q.data?.items || [];
  return (
    <Page t={t('شكوى أو ملاحظة', 'Complaint or note')} refresh={{ refreshing: q.refreshing, refresh: q.refresh }}>
      <Cl g={18} style={{ paddingTop: 4 }}>
        <Select label={t('الموضوع', 'About')} items={CATS.map(([k, ar, en]) => ({ k: k as string, t: t(ar, en) }))} value={cat} onChange={setCat} />
        <Field label={t('اكتب ما حدث', 'What happened?')} lines={5} value={text} onChange={setText} placeholder={t('التفاصيل تساعدنا على الحل أسرع', 'Details help us solve it faster')} />
        <Btn t={t('إرسال', 'Send')} disabled={!cat || text.trim().length < 5} loading={busy} onPress={send} />
      </Cl>
      {list.length ? <><T v="h2" style={{ marginTop: 30, marginBottom: 4 }}>{t('طلباتك السابقة', 'What you sent before')}</T><List>{list.map((x) => { const [ar, en, tag, k] = ST[x.status] || ST.open; return <Row key={x._id} icon={x.status === 'resolved' ? 'check' : 'message-circle-warning'} k={k} t={x.subject} s={`${date(x.createdAt, lang)} · ${x.complaintNo}`} end={<Tag k={tag} t={t(ar, en)} />} onPress={() => setOpen(x)} />; })}</List></> : null}
      <Sheet open={!!open} onClose={() => setOpen(null)} t={open?.subject} s={open ? `${open.complaintNo} · ${date(open.createdAt, lang, { year: true })}` : ''}>{open ? <Cl g={16}><T lh={27}>{open.description}</T>{open.resolution ? <View><T v="h3">{t('الرد', 'The answer')}</T><T lh={27} c="ink2">{open.resolution}</T></View> : <T c="ink3">{t('يراجعها الفريق الآن، ويصلك إشعار عند الرد.', 'The team is on it; you are alerted when they answer.')}</T>}</Cl> : null}</Sheet>
      <Sent open={done} onClose={() => setDone(false)} s={t('تتابع حالتها من هذه الصفحة، ويصلك إشعار عند الرد.', 'You follow it on this page, and you are alerted when we answer.')} />
    </Page>
  );
}
