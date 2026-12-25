import { View } from 'react-native';
import { Btn, Cl, Empty, Page, Q, Row, T, useTheme } from '@/kit';
import { date, ltr } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, openFileOf } from '@/lib/team';

type Group = { kind: string; customers: { id: string; customerNo: string; nameAr: string; owner: { name: string } | null; registeredAt: string }[] };
const SAME: Record<string, string> = { national_id: 'نفس رقم الهوية', passport: 'نفس جواز السفر', phone: 'نفس رقم الموبايل', email: 'نفس الإيميل' };
export default function Duplicates() {
  const { c } = useTheme();
  const q = useQuery<{ groups: Group[] }>('/api/v2/customers/duplicates', { fresh: 20 });
  return (
    <Page t="الملفات المكررة" home="/team/admin" refresh={q}>
      <Q q={q}>{(d) => (d.groups.length ? (
        <Cl g={14}>{d.groups.map((g, i) => (
          <View key={i} style={{ padding: 16, borderRadius: 20, backgroundColor: c.fld }}>
            <T v="h3">{SAME[g.kind] || 'بيانات متشابهة'}</T>
            {g.customers.map((x) => <Row key={x.id} icon="user-round" t={x.nameAr} s={[ltr(x.customerNo), x.owner?.name || 'من غير موظف', date(x.registeredAt)].join(' · ')} onPress={() => openFileOf(x.id)} />)}
            {g.customers.length > 1 ? <Btn sm t="ادمج الملفين" onPress={() => go(`/team/merge/${g.customers[0].id}?from=${g.customers[1].id}&name=${encodeURIComponent(`${g.customers[1].nameAr} ${g.customers[1].customerNo}`)}`)} style={{ marginTop: 8 }} /> : null}
          </View>
        ))}</Cl>
      ) : <Empty icon="circle-check" t="مفيش ملفات مكررة" s="السيستم بيقارن الموبايل والإيميل ورقم الهوية." />)}</Q>
    </Page>
  );
}
