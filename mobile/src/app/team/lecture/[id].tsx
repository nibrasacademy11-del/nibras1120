// One lecture: its Zoom link, and who attended
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Btn, Empty, Field, Fields, Find, Ib, Note, Page, Q, Row, Switch, T, Tag, toast } from '@/kit';
import { api, errorText } from '@/lib/api';
import { ltr, norm, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { copy } from '@/lib/share';
import { useRun, useTeam, when } from '@/lib/team';
import { openUrl } from '@/screens/talk';
import { Bal, H, Ini } from '@/screens/team/parts';

type Seat = { customer: { _id: string; customerNo: string; name: string }; present: boolean; minutes: number };
type Info = { lecture: { _id: string; titleAr: string; startsAt: string; durationMin: number; managed: boolean; status?: string; __v?: number; joinUrl?: string; passcode?: string }; items: Seat[] };
export default function LecturePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useTeam();
  const q = useQuery<Info>(`/api/v2/lectures/${id}/attendance`, { fresh: 20 });
  const { busy, run } = useRun();
  const [link, setLink] = useState<string | null>(null);
  const [pass, setPass] = useState<string | null>(null);
  const [s, setS] = useState('');
  const may = can('programs.update', 'all'), marks = may || can('programs.approve', 'all');
  const touch = [`/api/v2/lectures/${id}`, '/api/v2/groups', '/api/v2/programs', '/api/v2/my-day'];
  const mark = async (x: Seat, present: boolean) => {
    const d = q.data!;
    q.set({ ...d, items: d.items.map((y) => (y.customer._id === x.customer._id ? { ...y, present } : y)) });
    try { await api(`/api/v2/lectures/${id}/attendance`, { method: 'POST', body: { customer: x.customer._id, present } }); } catch (e) { toast(errorText(e, 'ar'), true); q.reload(); }
  };
  return (
    <Page t="المحاضرة" home="/team/programs" refresh={q}>
      <Q q={q}>{(d) => { const l = d.lecture, url = link ?? l.joinUrl ?? '', code = pass ?? l.passcode ?? '', here = d.items.filter((x) => x.present).length; const list = d.items.filter((x) => norm(x.customer.name).includes(norm(s))); return (
        <>
          <T v="h1" size={22} style={{ marginTop: 2, marginBottom: 10 }}>{l.titleAr}</T>
          <Bal t="الموعد" of={when(l.startsAt)} s={`${num(l.durationMin)} دقيقة`} />
          {l.status === 'cancelled' ? <Note icon="info">المحاضرة ملغية.</Note> : l.joinUrl === undefined ? null : (
            <>
              <H t="رابط الدخول" />
              {l.joinUrl ? <Row icon="video" k="ok" t="ادخل المحاضرة" s={l.passcode ? `رمز الدخول ${ltr(l.passcode)}` : undefined} arrow={false} onPress={() => openUrl(l.joinUrl!)} end={<Ib n="copy" s={20} label="انسخ الرابط" onPress={() => copy(l.joinUrl!, 'اتنسخ الرابط')} />} /> : <T c="bad" style={{ marginBottom: 8 }}>لسه من غير رابط، والمتدربين مستنيينه.</T>}
              {may && !l.managed ? <Fields><Field label="رابط Zoom" ltr type="url" value={url} onChange={setLink} placeholder="https://zoom.us/j/..." /><Field label="رمز الدخول" hint="اختياري" ltr value={code} onChange={setPass} />{url !== l.joinUrl || code !== l.passcode ? <Btn t="احفظ الرابط" loading={busy === 'link'} onPress={async () => { if (await run('link', `/api/v2/lectures/${id}`, { method: 'PUT', body: { __v: l.__v, joinUrl: url.trim(), passcode: code.trim() }, ok: 'اتحفظ الرابط وظهر للمتدربين', touch })) { setLink(null); setPass(null); } }} /> : null}</Fields> : null}
              {l.managed ? <T size={14} c="ink3">الرابط من حساب زووم الأكاديمية، وبيتعمل لوحده.</T> : null}
            </>
          )}
          <H t="الحضور" end={<Tag t={`${num(here)} من ${num(d.items.length)}`} k={here ? 'ok' : ''} />} />
          {d.items.length > 8 ? <Find value={s} onChange={setS} placeholder="ابحث باسم المتدرب" /> : null}
          {list.map((x) => <Row key={x.customer._id} lead={<Ini n={x.customer.name} k={x.present ? 'ok' : ''} />} t={x.customer.name} s={x.minutes ? `${num(x.minutes)} دقيقة` : ltr(x.customer.customerNo)} arrow={false} end={marks ? <Switch on={x.present} onChange={(on) => mark(x, on)} label={`حضور ${x.customer.name}`} /> : <Tag t={x.present ? 'حضر' : 'ما حضرش'} k={x.present ? 'ok' : ''} />} />)}
          {!d.items.length ? <Empty icon="users-round" t="لسه مفيش متدربين" top={12} /> : null}
        </>
      ); }}</Q>
    </Page>
  );
}
