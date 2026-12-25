// Who owes what, the latest first, and a reminder in one touch
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Empty, F1, Page, Q, Row, Seg, Sheet, T, Tap } from '@/kit';
import { count, date } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { openFileOf, sums, useRun, type Sum } from '@/lib/team';
import { openUrl } from '@/screens/talk';
import { Amounts, Ini, Two } from '@/screens/team/parts';

type Owes = { customer: { _id: string; customerNo: string; nameAr: string; owner: string; canOpen: boolean }; phone: string; hasEmail: boolean; hasPortal: boolean; owed: Sum[]; overdue: Sum[]; maxDaysLate: number; nextDue: string | null; lastReminderAt: string | null };
export default function Receivables() {
  const q = useQuery<{ totals: { owed: Sum[]; overdue: Sum[]; customers: number }; items: Owes[] }>('/api/v2/finance/receivables', { fresh: 30 });
  const { busy, run } = useRun();
  const [at, setAt] = useState('late');
  const [x, setX] = useState<Owes | null>(null);
  const send = async (channel: string) => {
    const r = await run<{ link?: string }>(channel, `/api/v2/finance/receivables/${x?.customer._id}/remind`, { body: { channel }, ok: channel === 'whatsapp' ? undefined : 'اتبعت التذكير للعميل', touch: ['/api/v2/finance/receivables', `/api/v2/customers/${x?.customer._id}`] });
    if (r) { setX(null); if (r.link) openUrl(r.link); }
  };
  return (
    <Page t="المستحقات" home="/team/admin" refresh={q}>
      <Q q={q}>{(d) => {
        const late = d.items.filter((y) => y.overdue.length), l = at === 'late' ? late : d.items;
        return (
          <>
            <Two top={4} items={[{ t: 'متأخرات', n: sums(d.totals.overdue), s: count(late.length, ['عميل واحد', 'عميلين', 'عملاء', 'عميل']), hot: late.length > 0 }, { t: 'كل المتبقي', n: sums(d.totals.owed), s: count(d.totals.customers, ['عميل واحد', 'عميلين', 'عملاء', 'عميل']) }]} />
            <Seg at={at} onPick={setAt} items={[{ k: 'late', t: 'المتأخرين' }, { k: 'all', t: 'الكل' }]} style={{ marginTop: 14, marginBottom: 6 }} />
            {l.length ? l.map((y) => (
              <View key={y.customer._id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 74, paddingVertical: 8 }}>
                <Tap onPress={y.customer.canOpen ? () => openFileOf(y.customer._id, 'financial') : undefined} disabled={!y.customer.canOpen} scale={0.985} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Ini n={y.customer.nameAr} k={y.overdue.length ? 'bad' : ''} />
                  <F1><T f="b" size={15.5} lh={24} lines={1}>{y.customer.nameAr}</T><T size={13.5} lh={21} c="ink3" lines={2}>{[y.overdue.length ? `متأخر ${count(y.maxDaysLate, ['يوم', 'يومين', 'أيام', 'يوم'])}` : y.nextDue ? `القسط الجاي ${date(y.nextDue)}` : '', y.customer.owner].filter(Boolean).join(' · ')}</T></F1>
                </Tap>
                <View style={{ alignItems: 'flex-end' }}><Amounts l={y.overdue.length ? y.overdue : y.owed} /><Tap onPress={() => setX(y)} accessibilityLabel={`ذكّر ${y.customer.nameAr}`} style={{ minHeight: 44, minWidth: 56, alignItems: 'flex-end', justifyContent: 'center' }}><T f="b" size={14} c="brt">ذكّره</T></Tap></View>
              </View>
            )) : <Empty icon="circle-check" t={at === 'late' ? 'مفيش متأخرات' : 'مفيش مبالغ متبقية'} top={24} />}
          </>
        );
      }}</Q>
      <Sheet open={!!x} onClose={() => setX(null)} t="ذكّره بالسداد" s={x ? `${x.customer.nameAr}${x.lastReminderAt ? ` · آخر تذكير ${date(x.lastReminderAt)}` : ''}` : ''}>
        {x?.phone ? <Btn glyph="wa" t="رسالة واتساب جاهزة" onPress={() => send('whatsapp')} loading={busy === 'whatsapp'} style={{ marginTop: 6 }} /> : null}
        {x?.hasPortal ? <Btn k="s" icon="bell" t="تنبيه على حسابه في نبراس" onPress={() => send('portal')} loading={busy === 'portal'} style={{ marginTop: 10 }} /> : null}
        {x?.hasEmail ? <Btn k="s" icon="mail" t="إيميل" onPress={() => send('email')} loading={busy === 'email'} style={{ marginTop: 10 }} /> : null}
        {x ? <Row icon="contact" t="افتح ملفه" onPress={() => { const id = x.customer._id; setX(null); openFileOf(id, 'financial'); }} /> : null}
      </Sheet>
    </Page>
  );
}
