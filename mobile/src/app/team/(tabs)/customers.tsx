// The customers this person may see: by status, by the lists that need someone, or as a board
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Body, Btn, Chip, Empty, Fail, Gap, Hs, Ib, Icon, Loading, Rw, Seg, T, Tabs, Tap, surf, useTheme } from '@/kit';
import { api } from '@/lib/api';
import { ago, date, ltr, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { LISTS, STATUS, go, openFileOf, useTeam, type Customer } from '@/lib/team';
import { Fab } from '@/screens/team/jobs';
import { CustomerRow, TabHead } from '@/screens/team/parts';
import { PersonSheet } from '@/screens/team/sheets';
import { useTabBack } from '@/screens/team/tabs';

type Page = { items: Customer[]; total: number; counts?: { all: number; forms: number; accounts: number } };
type From = '' | 'forms' | 'accounts';
const LIMIT = 30;
export default function Customers() {
  const { role, big } = useTeam();
  const p = useLocalSearchParams<{ list?: string; owner?: string; ownerName?: string }>();
  const back = useTabBack('customers');
  const [board, setBoard] = useState(false);
  const [st, setSt] = useState('');
  const [from, setFrom] = useState<From>('');
  const [picked, setList] = useState<string | null>(null);
  const [own, setOwn] = useState<{ id: string; name: string } | null | undefined>(undefined);
  const [who, setWho] = useState(false);
  const list = picked ?? (p.list || '');
  const owner = own === undefined ? (p.owner ? { id: p.owner, name: p.ownerName || '' } : null) : own;
  const mine = role === 'employee';
  const path = `/api/v2/customers?limit=${LIMIT}${from ? `&tab=${from}` : ''}${st ? `&status=${st}` : ''}${list === 'unassigned' ? '&unassigned=1' : list ? `&list=${list}` : ''}${owner ? `&owner=${owner.id}` : ''}`;
  const q = useQuery<Page>(board ? null : path, { fresh: 30 });
  const counts = useQuery<{ columns: Record<string, { total: number; items: Card[] }> }>('/api/v2/customers/board', { fresh: 60 });
  const tally = useQuery<Page>('/api/v2/customers?limit=1&counts=1', { fresh: 60 }).data?.counts;
  // further pages, kept with the filter they belong to
  const [more, setMore] = useState<{ path: string; items: Customer[]; busy: boolean }>({ path: '', items: [], busy: false });
  const extra = more.path === path ? more.items : [];
  const items = [...(q.data?.items || []), ...extra.filter((x) => !q.data?.items.some((y) => y.id === x.id))];
  const next = async () => {
    setMore({ path, items: extra, busy: true });
    try { const r = await api<Page>(`${path}&page=${Math.floor(items.length / LIMIT) + 1}`); setMore({ path, items: [...extra, ...r.items], busy: false }); } catch { setMore({ path, items: extra, busy: false }); }
  };
  const col = counts.data?.columns || {};
  const all = Object.values(col).reduce((n, x) => n + x.total, 0);
  const plain = !list && !owner && !from;
  return (
    <View style={{ flex: 1 }}>
      <Body bottom={96} refresh={board ? counts : q}>
        <TabHead t={mine ? 'عملائي' : 'العملاء'} back={back}>
          {big ? <Ib n="copy" s={21} label="الملفات المكررة" onPress={() => go('/team/duplicates')} /> : null}
          <Ib n={board ? 'list' : 'layout'} s={21} kind="f" label={board ? 'قائمة' : 'لوحة المتابعة'} onPress={() => setBoard(!board)} />
        </TabHead>
        <FindBar />
        {board ? (counts.data ? <Board col={col} /> : counts.error ? <Fail e={counts.error} retry={counts.reload} /> : <Loading h={300} />) : (
          <>
            <Seg at={from} onPick={setFrom} style={{ marginTop: 14, marginHorizontal: 20 }} items={[{ k: '', t: 'الكل', n: tally?.all }, { k: 'forms', t: 'بالاستمارة', n: tally?.forms }, { k: 'accounts', t: 'عندهم حساب', n: tally?.accounts }]} />
            <Gap h={6} />
            <Tabs at={st} onPick={setSt} items={[{ k: '', t: 'الكل', n: plain ? all : undefined }, ...['lead', 'interested', 'customer', 'lost'].map((k) => ({ k, t: STATUS[k][0], n: plain ? col[k]?.total : undefined }))]} />
            <Hs g={8} style={{ paddingTop: 14, paddingBottom: 8 }}>
              {mine ? null : <Chip icon="users-round" t={owner ? owner.name : 'الموظف'} on={!!owner} onPress={() => (owner ? setOwn(null) : setWho(true))} />}
              {mine ? null : <Chip t="من غير موظف" on={list === 'unassigned'} onPress={() => setList(list === 'unassigned' ? '' : 'unassigned')} />}
              {LISTS.map(([k, t]) => <Chip key={k} t={t} on={list === k} onPress={() => setList(list === k ? '' : k)} />)}
            </Hs>
            <View style={{ paddingHorizontal: 20 }}>
              {!q.data ? (q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading h={300} />) : items.length ? (
                <>
                  {!plain ? <T size={14} c="ink3" style={{ marginBottom: 2 }}>{num(q.data.total)} في القايمة</T> : null}
                  {items.map((x) => <CustomerRow key={x.id} x={x} s={[from === 'forms' && x.form ? `${date(x.form.at)}${x.form.program ? ` · ${x.form.program}` : ''}` : from === 'accounts' && x.account ? ltr(x.account.email) : x.programs?.[0]?.title || ltr(x.customerNo), !mine ? x.owner?.name || 'من غير موظف' : ''].filter(Boolean).join(' · ')} />)}
                  {items.length < q.data.total ? <Btn k="s" t="اعرض أكتر" loading={more.busy && more.path === path} onPress={next} style={{ marginTop: 12 }} /> : null}
                </>
              ) : <Empty icon="contact" t="مفيش عملاء هنا" s={plain && !st ? 'أول عميل تضيفه أو يسجّل من لينكك هيظهر هنا.' : 'جرّب اختيار تاني من فوق.'} top={30} />}
            </View>
          </>
        )}
      </Body>
      <Fab />
      <PersonSheet open={who} onClose={() => setWho(false)} t="عملاء مين؟" onPick={(x) => { setOwn({ id: x.id, name: x.name }); setWho(false); }} />
    </View>
  );
}
function FindBar() {
  const { c } = useTheme();
  return (
    <Tap onPress={() => go('/team/find')} scale={0.99} accessibilityLabel="بحث عن عميل" style={{ marginTop: 10, marginHorizontal: 20, height: 52, borderRadius: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, ...surf(c) }}>
      <Icon n="search" s={21} c="ink3" /><T c="ink3">اسم، موبايل، أو رقم العميل</T>
    </Tap>
  );
}
type Card = { id: string; customerNo: string; name: string; owner: string; lastContactAt: string | null; nextFollowUpAt: string | null; registeredAt: string };
function Board({ col }: { col: Record<string, { total: number; items: Card[] }> }) {
  const { c } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, gap: 12, alignItems: 'flex-start' }}>
      {['lead', 'interested', 'customer', 'lost'].map((k) => (
        <View key={k} style={{ width: 258, padding: 12, borderRadius: 20, gap: 8, ...surf(c) }}>
          <Rw style={{ justifyContent: 'space-between', paddingHorizontal: 4 }}><T v="h3">{STATUS[k][0]}</T><T f="d" c="ink2">{num(col[k]?.total || 0)}</T></Rw>
          {(col[k]?.items || []).map((x) => (
            <Tap key={x.id} onPress={() => openFileOf(x.id)} style={{ padding: 13, borderRadius: 14, backgroundColor: c.fld }}>
              <T f="b" lines={1}>{x.name}</T><T size={13.5} lh={20} c="ink3" lines={1}>{x.owner || 'من غير موظف'}</T>
              <T size={13} lh={20} f="s" c={x.lastContactAt ? 'ink3' : 'bad'}>{x.lastContactAt ? `آخر تواصل ${ago(x.lastContactAt, 'ar', true)}` : 'لسه محدش كلمه'}</T>
            </Tap>
          ))}
          {!col[k]?.items.length ? <T size={14} c="ink3" style={{ padding: 6 }}>مفيش حد هنا.</T> : (col[k]?.total || 0) > col[k].items.length ? <T size={13.5} c="ink3" center>و{num(col[k].total - col[k].items.length)} غيرهم في القايمة</T> : null}
        </View>
      ))}
    </ScrollView>
  );
}
