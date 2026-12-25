import { Empty, Ib, Page, Q, Row, Tag, toast } from '@/kit';
import { errorText } from '@/lib/api';
import { date } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { openFile } from '@/lib/share';
import { go, nameOf } from '@/lib/team';
import { Amounts } from '@/screens/team/parts';

export default function Expenses() {
  const q = useQuery<{ items: any[] }>('/api/v2/expenses?limit=60', { fresh: 20 });
  const bill = (x: any) => openFile(`/api/v2/expenses/${x._id}/receipt`, x.attachment.filename, x.attachment.mimetype).catch((e) => toast(errorText(e, 'ar'), true));
  return (
    <Page t="المصروفات" home="/team/admin" refresh={q} right={<Ib n="plus" s={24} label="مصروف جديد" onPress={() => go('/team/expense')} />}>
      <Q q={q}>{(d) => (d.items.length ? d.items.map((x) => <Row key={x._id} icon={x.attachment?.filename ? 'image' : 'receipt-text'} t={x.category} s={[x.payee || x.description, nameOf(x.account), date(x.date)].filter(Boolean).join(' · ')} arrow={false} end={x.status === 'posted' ? <Amounts l={[{ currency: x.currency, amount: x.amount }]} /> : <Tag k="bad" t="ملغي" />} onPress={x.attachment?.filename ? () => bill(x) : undefined} />) : <Empty icon="receipt-text" t="لسه مفيش مصروفات" />)}</Q>
    </Page>
  );
}
