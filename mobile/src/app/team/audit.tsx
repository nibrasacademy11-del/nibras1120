// Who did what, and when: the newest first
import { useState } from 'react';
import { Btn, Empty, Page, Q, type IconName } from '@/kit';
import { api } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { roleName, when } from '@/lib/team';
import { auditText } from '@/lib/audit-text';
import { Log } from '@/screens/team/parts';

type Entry = { _id: string; actor: { name: string; role: string } | null; action: string; summary: string; reason: string; at: string };
const ICONS: [RegExp, IconName][] = [[/^payment|^finance|^charge|^expense|^payroll|^commission|^approval|^refund/, 'credit-card'], [/transfer|assign|moved/, 'users-round'], [/reveal|lookup|viewed/, 'eye'], [/role|grant|login|session|password|user|account/, 'shield-check'], [/certificate/, 'award'], [/lecture|enrollment|module|program|group/, 'book-open'], [/export|print|report/, 'download'], [/delete|archive|cancel|void/, 'trash-2'], [/customer|note|communication/, 'contact']];
const PATH = '/api/v2/audit?limit=50';
export default function Audit() {
  const q = useQuery<{ items: Entry[]; total: number }>(PATH, { fresh: 10 });
  const [more, setMore] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const items = [...(q.data?.items || []), ...more.filter((x) => !q.data?.items.some((y) => y._id === x._id))];
  const next = async () => { setBusy(true); try { const r = await api<{ items: Entry[] }>(`${PATH}&page=${Math.floor(items.length / 50) + 1}`); setMore([...more, ...r.items]); } catch { /* the button stays for another try */ } setBusy(false); };
  return (
    <Page t="سجل العمليات" home="/team/admin" refresh={q}>
      <Q q={q}>{(d) => (items.length ? <><Log items={items.map((x) => ({ key: x._id, icon: ICONS.find(([re]) => re.test(x.action))?.[1] || 'dot', t: auditText(x), s: [x.actor ? `${x.actor.name} (${roleName(x.actor.role)})` : 'السيستم', when(x.at), x.reason].filter(Boolean).join(' · ') }))} />{items.length < d.total ? <Btn k="s" t="اعرض أقدم" onPress={next} loading={busy} style={{ marginTop: 14 }} /> : null}</> : <Empty icon="list" t="لسه مفيش عمليات" />)}</Q>
    </Page>
  );
}
