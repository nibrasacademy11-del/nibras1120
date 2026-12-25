// What each advertisement cost, and who came from it
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, DateField, Empty, F1, Field, Fields, Ib, Label, Page, Q, Rw, Select, Sheet, T, Tag, useTheme } from '@/kit';
import { money, num, todayKey } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { copy } from '@/lib/share';
import { PLATFORMS, no2, sums, useRun, type Sum } from '@/lib/team';
import { AmountBox } from '@/screens/team/amount';
import { amountOf, useCurrencies } from '@/screens/team/file-money';
import { JobBtn } from '@/screens/team/parts';
import { Chips } from '@/screens/team/sheets';

type Ad = { id: string; name: string; platform: string; url: string; target: string; active: boolean; visits: number; spend: Sum[]; customers: number; won: number; collected: Sum[]; perCustomer?: Sum | null };
export default function Ads() {
  const { c } = useTheme();
  const q = useQuery<{ items: Ad[]; tagged: any[] }>('/api/v2/ads', { fresh: 30 });
  const { busy, run } = useRun();
  const cur = useCurrencies();
  const [add, setAdd] = useState(false);
  const [f, set] = useState({ name: '', platform: 'facebook', target: '' });
  const [pay, setPay] = useState<Ad | null>(null);
  const [m, setM] = useState({ amount: '', currency: 'SAR', date: todayKey() });
  const touch = ['/api/v2/ads'];
  const create = async () => { const r = await run<{ item: { url: string } }>('add', '/api/v2/ads', { body: { ...f, name: f.name.trim(), target: f.target.trim() }, touch }); if (r) { setAdd(false); set({ ...f, name: '', target: '' }); copy(r.item.url, 'اتعمل الإعلان واتنسخ لينكه'); } };
  const spend = async () => { if (await run('pay', `/api/v2/ads/${pay?.id}/spend`, { body: { amount: amountOf(m.amount), currency: m.currency, date: m.date }, ok: 'اتسجّل الصرف', touch })) { setPay(null); setM({ ...m, amount: '' }); } };
  return (
    <Page t="الإعلانات" home="/team/admin" refresh={q} right={<Ib n="plus" s={24} label="إعلان جديد" onPress={() => setAdd(true)} />}>
      <Q q={q}>{(d) => (d.items.length ? (
        <Cl g={14}>{d.items.map((x) => (
          <View key={x.id} style={{ padding: 16, borderRadius: 20, backgroundColor: c.fld, opacity: x.active ? 1 : 0.65 }}>
            <Rw g={10}><F1><T v="h3" lines={2}>{x.name}</T><T size={13.5} c="ink3">{PLATFORMS[x.platform] || ''} · {num(x.visits)} زيارة</T></F1>{x.active ? null : <Tag t="واقف" />}<Ib n="copy" s={20} label={`انسخ لينك ${x.name}`} onPress={() => copy(x.url, 'اتنسخ لينك الإعلان')} /></Rw>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, marginTop: 12 }}>
              {([['اتصرف', sums(x.spend, 'لسه')], ['عملاء', num(x.customers)], ['سجّلوا', num(x.won)], ['تكلفة العميل', x.perCustomer ? money(x.perCustomer.amount, x.perCustomer.currency) : '—'], ['محصّل منهم', sums(x.collected)]] as const).map(([k, v]) => <View key={k} style={{ width: '50%' }}><T size={13.5} lh={20} c="ink3">{k}</T><T f="d" size={16.5} lh={26}>{v}</T></View>)}
            </View>
            <Rw g={8} style={{ marginTop: 12 }}><JobBtn icon="plus" t="سجّل صرف" onPress={() => setPay(x)} /><JobBtn t={x.active ? 'وقّفه' : 'شغّله تاني'} loading={busy === x.id} onPress={() => run(x.id, `/api/v2/ads/${x.id}`, { method: 'PUT', body: { name: x.name, platform: x.platform, target: x.target, active: !x.active }, ok: x.active ? 'الإعلان اتوقف' : 'الإعلان شغّال', touch })} /></Rw>
          </View>
        ))}</Cl>
      ) : <Empty icon="megaphone" t="لسه مفيش إعلانات" s="اعمل لينك لكل إعلان، وهتعرف جاب كام عميل وكام سجّلوا." btn="إعلان جديد" onPress={() => setAdd(true)} />)}</Q>
      <Sheet open={add} onClose={() => setAdd(false)} t="إعلان جديد" s="هيطلع له لينك تحطه في الإعلان." full foot={<Btn t="اعمل اللينك" onPress={create} loading={busy === 'add'} disabled={!f.name.trim()} style={{ flex: 1 }} />}>
        <Fields><Field label="اسم الإعلان" need value={f.name} onChange={(name) => set({ ...f, name })} placeholder="حملة الماجستير، ديسمبر" /><View><Label t="المنصة" /><Chips at={f.platform} onPick={(platform) => set({ ...f, platform })} items={no2(PLATFORMS).map((x) => [x.k, x.t] as const)} /></View><Field label="بيفتح أنهي صفحة" hint="سيبها فاضية للرئيسية" ltr value={f.target} onChange={(target) => set({ ...f, target })} placeholder="https://www.nibras-ac.com/..." /></Fields>
      </Sheet>
      <Sheet open={!!pay} onClose={() => setPay(null)} t="سجّل صرف" s={pay?.name} full foot={<Btn t="حفظ" onPress={spend} loading={busy === 'pay'} disabled={!amountOf(m.amount)} style={{ flex: 1 }} />}>
        <Fields><AmountBox value={m.amount} onChange={(amount) => setM({ ...m, amount })} cur={m.currency} /><Select label="العملة" title="العملة" value={m.currency} onChange={(currency) => setM({ ...m, currency })} items={cur} /><DateField label="التاريخ" value={m.date} max={todayKey()} onChange={(date) => setM({ ...m, date })} /></Fields>
      </Sheet>
    </Page>
  );
}
