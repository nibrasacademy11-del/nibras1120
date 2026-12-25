import { useState } from 'react';
import { Btn, Empty, Fail, Find, Ib, Loading, Rw, type IconName } from '@/kit';
import { api } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { fileTouch, useRun, useTeam, when, type Customer } from '@/lib/team';
import { timelineText } from '@/lib/timeline';
import { Log } from './parts';
import { View } from 'react-native';

type Ev = { _id: string; type: string; summary: string; at: string; actorName?: string };
const ICON: Record<string, IconName> = {
  note: 'pencil', communication: 'phone', task: 'list-checks', payment: 'credit-card', charge: 'receipt-text', refund: 'refresh-cw', finance_approval: 'badge-check', certificate: 'award', complaint: 'message-circle-warning', satisfaction: 'star', enrolled: 'graduation-cap', module: 'layers', enrollment_updated: 'graduation-cap',
  document: 'file-text', transferred: 'users-round', status_changed: 'list', created: 'user-round-plus', updated: 'pencil', access: 'lock', profile_request: 'user-round-check', merged: 'copy', archived: 'trash-2',
};
const who = (n?: string) => (!n ? '' : n === 'website' ? 'من الموقع' : n === 'system' ? 'النظام' : n);
// Everything that happened, newest first, and a line to write a note for the team
export function FileLog({ x }: { x: Customer }) {
  const { can } = useTeam();
  const q = useQuery<{ items: Ev[] }>(`/api/v2/customers/${x.id}/timeline?limit=40`, { fresh: 20 });
  const { busy, run } = useRun();
  const [note, setNote] = useState('');
  const [old, setOld] = useState<Ev[]>([]);
  const [end, setEnd] = useState(false);
  const [wait, setWait] = useState(false);
  const save = async () => { if (note.trim() && await run('note', `/api/v2/customers/${x.id}/notes`, { body: { body: note.trim() }, ok: 'اتضافت الملاحظة', touch: fileTouch(x.id) })) setNote(''); };
  const all = [...(q.data?.items || []), ...old];
  const more = async () => {
    setWait(true);
    try { const r = await api<{ items: Ev[] }>(`/api/v2/customers/${x.id}/timeline?limit=40&page=${Math.floor(all.length / 40) + 1}`); const add = r.items.filter((y) => !all.some((z) => z._id === y._id)); setOld([...old, ...add]); if (add.length < 30) setEnd(true); } catch { setEnd(true); } finally { setWait(false); }
  };
  return (
    <View>
      {can('customer_notes.create') && x.permissions.canAddNote ? <Rw g={8} style={{ marginBottom: 20 }}><Find icon="pencil" value={note} onChange={setNote} placeholder="اكتب ملاحظة للفريق" onSubmit={save} style={{ flex: 1 }} /><Ib n="send" kind="f" label="حفظ الملاحظة" onPress={busy ? undefined : save} s={21} box={52} /></Rw> : null}
      {!q.data ? (q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading h={240} />) : all.length ? <Log items={all.map((e) => ({ key: e._id, icon: ICON[e.type] || 'dot', t: timelineText(e.summary, e.type).split('\n')[0].slice(0, 220), s: [who(e.actorName), when(e.at)].filter(Boolean).join(' · ') }))} /> : <Empty icon="list" t="السجل لسه فاضي" top={20} />}
      {all.length >= 40 && !end ? <Btn k="s" sm t="اعرض الأقدم" onPress={more} loading={wait} /> : null}
    </View>
  );
}
