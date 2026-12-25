// Finding a customer. A customer of somebody else is only found by their exact phone, e-mail or number,
// and their file can be asked for.
import { useDeferredValue, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Cl, Empty, Fail, Find, Ib, Icon, Loading, Rw, Body, T, F1, goBack, useTheme } from '@/kit';
import { useQuery } from '@/lib/query';
import { useTeam, type Customer } from '@/lib/team';
import { CustomerRow, Ini } from '@/screens/team/parts';
import { AskSheet } from '@/screens/team/sheets';

export default function FindCustomer() {
  const { c } = useTheme();
  const { can, role } = useTeam();
  const { top } = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [ask, setAsk] = useState<Customer | null>(null);
  const s = useDeferredValue(text.trim());
  const exact = s.length >= 5 && /[\d@-]/.test(s);
  const mine = useQuery<{ items: Customer[] }>(s.length >= 2 ? `/api/v2/customers?limit=20&q=${encodeURIComponent(s)}` : null, { fresh: 20 });
  const other = useQuery<{ items: Customer[] }>(exact && can('customer_lookup.view') ? `/api/v2/customers/lookup?q=${encodeURIComponent(s)}` : null, { fresh: 60 });
  const have = mine.data?.items || [];
  const locked = (other.data?.items || []).filter((x) => !have.some((y) => y.id === x.id));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Rw g={6} style={{ paddingTop: top + 8, paddingStart: 8, paddingEnd: 20 }}>
        <Ib n="chevron-right" s={26} label="رجوع" onPress={() => goBack('/team/customers')} />
        <Find value={text} onChange={setText} placeholder="اسم، موبايل، أو رقم العميل" autoFocus style={{ flex: 1 }} />
      </Rw>
      <Body px={20}>
        {s.length < 2 ? <Empty icon="search" t="دوّر على العميل" s={role === 'employee' ? 'بالاسم في عملائك، أو بالموبايل أو الإيميل أو رقم العميل بالكامل في كل العملاء.' : 'بالاسم، أو الموبايل، أو الإيميل، أو رقم العميل.'} top={40} />
          : mine.error ? <Fail e={mine.error} retry={mine.reload} />
          : !mine.data ? <Loading h={200} />
          : (
            <>
              {have.map((x) => <CustomerRow key={x.id} x={x} />)}
              {locked.map((x) => (
                <View key={x.id} style={{ marginTop: 10, padding: 16, borderRadius: 20, backgroundColor: c.gs }}>
                  <Rw g={12}><Ini n={x.name} k="bg" /><F1><T v="h3" lines={1}>{x.name}</T><T size={14} c="ink2">{[x.owner ? `مع ${x.owner.name}` : 'من غير موظف', x.team?.name].filter(Boolean).join(' · ')}</T></F1><Icon n="lock" s={20} c="gk" /></Rw>
                  <Cl g={12} style={{ marginTop: 10 }}><T size={14.5} lh={23.5} c="ink2">الملف مع موظف تاني. تقدر تطلب فتح جزء منه، والطلب يروح للموظف وقائد فريقه.</T>
                    {x.canRequestAccess ? <Btn sm t="اطلب فتح الملف" onPress={() => setAsk(x)} style={{ alignSelf: 'flex-start' }} /> : null}</Cl>
                </View>
              ))}
              {!have.length && !locked.length ? (other.loading ? <Loading h={120} /> : <Empty icon="search" t="مفيش عميل بالبيانات دي" s={exact ? 'راجع الرقم أو الإيميل، أو ضيفه كعميل جديد.' : 'لو العميل مع موظف تاني، اكتب موبايله أو إيميله بالكامل.'} top={30} />) : null}
            </>
          )}
      </Body>
      {ask ? <AskSheet open onClose={() => setAsk(null)} who={{ id: ask.id, name: ask.name }} owner={ask.owner?.name} /> : null}
    </View>
  );
}
