// Send an alert (29 Dec 2026): the owner and the general manager write it, choose who gets it, see how
// many people that is, and send it.
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Empty, Field, Fields, Label, Page, Row, Select, T, ask } from '@/kit';
import { ago, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { useRun, useTeam } from '@/lib/team';
import { Lab } from '@/screens/bits';
import { Chips } from '@/screens/team/sheets';

const WHO = [['customers', 'كل العملاء'], ['studying', 'اللي بيدرسوا'], ['not_studying', 'لسه ما اشتركوش'], ['program', 'متدربين برنامج'], ['staff', 'كل الفريق'], ['team', 'فريق واحد']] as const;
type Who = (typeof WHO)[number][0];
type Sent = { _id: string; title: string; body?: string; audience: Who; targetName?: string; status: string; people: number; phones: number; createdAt: string };
const NEW = { kind: 'offer' as 'offer' | 'news', title: '', body: '', audience: 'customers' as Who, target: '' };

export default function SendAlert() {
  const { big } = useTeam();
  const [f, set] = useState(NEW);
  const inside = f.audience === 'staff' || f.audience === 'team', needs = f.audience === 'program' || f.audience === 'team';
  const kind = inside ? 'news' : f.kind;
  const past = useQuery<{ items: Sent[] }>('/api/v2/broadcasts', { fresh: 10 });
  const programs = useQuery<{ courses: { _id: string; titleAr: string }[] }>(f.audience === 'program' ? '/api/courses?limit=500' : null, { fresh: 600 });
  const teams = useQuery<{ items: { _id: string; nameAr: string; active?: boolean }[] }>(f.audience === 'team' ? '/api/v2/teams' : null, { fresh: 300 });
  const reach = useQuery<{ people: number; onPhone: number }>(!needs || f.target ? `/api/v2/broadcasts/reach?audience=${f.audience}&target=${f.target}&kind=${kind}` : null, { fresh: 20 });
  const { busy, run } = useRun();
  if (!big) return <Redirect href="/team/today" />;
  const n = reach.data;
  const send = async () => {
    if (!n || !await ask({ t: 'نبعت الإشعار؟', s: `هيوصل لـ ${num(n.people)} شخص، وما ينفعش يترجع بعد الإرسال.`, yes: 'ابعت' })) return;
    if (await run('send', '/api/v2/broadcasts', { body: { ...f, kind }, ok: 'الإشعار اتبعت', touch: ['/api/v2/broadcasts'] })) set({ ...NEW, audience: f.audience, target: f.target });
  };
  const items = f.audience === 'program' ? (programs.data?.courses || []).map((x) => ({ k: x._id, t: x.titleAr })) : (teams.data?.items || []).filter((x) => x.active !== false).map((x) => ({ k: x._id, t: x.nameAr }));
  return (
    <Page t="إرسال إشعار" home="/team/admin" refresh={past} foot={<Btn t="ابعت الإشعار" onPress={send} loading={busy === 'send'} disabled={f.title.trim().length < 3 || !n?.people} style={{ flex: 1 }} />}>
      <Fields>
        <View><Label t="هيوصل لمين" need /><Chips at={f.audience} onPick={(audience) => set({ ...f, audience, target: '' })} items={WHO} /></View>
        {needs ? <Select label={f.audience === 'program' ? 'البرنامج' : 'الفريق'} title={f.audience === 'program' ? 'أنهي برنامج؟' : 'أنهي فريق؟'} need search value={f.target} onChange={(target) => set({ ...f, target })} items={items} /> : null}
        {inside ? null : <View><Label t="نوعه" /><Chips at={f.kind} onPick={(k) => set({ ...f, kind: k })} items={[['offer', 'خصم أو عرض'], ['news', 'خبر أو تنبيه']] as const} /></View>}
        <Field label="العنوان" need value={f.title} onChange={(title) => set({ ...f, title: title.slice(0, 80) })} />
        <Field label="الكلام" hint="اختياري" lines={4} value={f.body} onChange={(body) => set({ ...f, body: body.slice(0, 400) })} />
      </Fields>
      {n ? <T v="sm" c="ink2" style={{ paddingTop: 12 }}>{`هيوصل لـ ${num(n.people)} شخص، منهم ${num(n.onPhone)} هيرن على موبايلهم دلوقتي.`}</T> : null}
      {kind === 'offer' ? <T v="sm" c="ink3" style={{ paddingTop: 6 }}>الخصومات بتوصل للي نزّلوا التطبيق من موقع نبراس بس. نسخة المتاجر ممنوع فيها أي عروض.</T> : null}
      <Lab t="اللي اتبعت قبل كده" />
      {past.data?.items.length ? past.data.items.map((x) => <Row key={x._id} icon="megaphone" t={x.title} s={[x.targetName || WHO.find(([k]) => k === x.audience)?.[1], `${num(x.people)} شخص`, x.status === 'sending' ? 'بيتبعت' : `${num(x.phones)} موبايل`, ago(x.createdAt)].filter(Boolean).join(' · ')} />) : <Empty icon="megaphone" t="لسه ما بعتش إشعارات" s="اكتب أول إشعار من فوق." />}
    </Page>
  );
}
