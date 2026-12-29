// The payment links: a leader's own customers, or everyone's for the management
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Empty, Gap, Note, Page, Q, Seg, T } from '@/kit';
import { useQuery } from '@/lib/query';
import { useTeam } from '@/lib/team';
import { LinkCard, WAITING, type PayLink } from '@/screens/team/pay-link';

export default function PayLinks() {
  const { big, leads } = useTeam();
  const [at, setAt] = useState('open');
  const [page, setPage] = useState(1);
  const q = useQuery<{ on: boolean; canMake: boolean; items: PayLink[]; total: number }>(big || leads ? `/api/v2/online-payments?state=${at}&limit=${page * 30}` : null, { fresh: 15 });
  if (!big && !leads) return <Page t="لينكات الدفع" home="/team/me"><Empty icon="lock" t="الصفحة دي لقادة الفرق والإدارة" /></Page>;
  return (
    <Page t="لينكات الدفع" home={big ? '/team/finance' : '/team/me'} refresh={q}>
      <T size={14.5} lh={24} c="ink2">بتعمل اللينك من ملف العميل: المزيد، وبعدها «لينك دفع». أول ما يدفع، الدفعة بتتسجّل لوحدها وبيوصلك تنبيه.</T><Gap h={14} />
      <Seg at={at} onPick={(k) => { setAt(k); setPage(1); }} items={[{ k: 'open', t: 'مستني الدفع' }, { k: 'paid', t: 'المدفوع' }, { k: 'all', t: 'الكل' }]} />
      <Q q={q}>{(d) => (
        <View>
          {d.on ? null : <><Gap h={14} /><Note>{WAITING}</Note></>}
          {d.items.length ? d.items.map((o) => <LinkCard key={o.id} o={o} canMake={d.canMake} named />) : <Empty icon="credit-card" t="مفيش لينكات هنا" top={24} />}
          {d.items.length < d.total && d.items.length >= page * 30 ? <Btn k="s" t="اعرض أكتر" onPress={() => setPage(page + 1)} style={{ marginTop: 14 }} /> : null}
        </View>
      )}</Q>
    </Page>
  );
}
