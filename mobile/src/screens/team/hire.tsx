// Bringing people in: a new employee (the management), or somebody for the leader's team
import { useDeferredValue, useState } from 'react';
import { Btn, Empty, Field, Fields, Find, Gap, Ib, Loading, Phone, Row, Seg, Select, Sheet, T, Tag } from '@/kit';
import { useQuery } from '@/lib/query';
import { copy } from '@/lib/share';
import { ROLES, useRun, useTeam } from '@/lib/team';
import type { TeamInfo } from './people-bits';

export type Team = { _id: string; nameAr: string; leader: { _id: string; name: string } | null; manager: { _id: string; name: string } | null; department: { _id: string; nameAr: string } | null; members: number; active: boolean };
export const useTeams = (on = true) => useQuery<{ items: Team[] }>(on ? '/api/v2/teams' : null, { fresh: 120 });
export const PEOPLE = ['/api/v2/employees', '/api/v2/my-team', '/api/v2/teams', '/api/v2/staff', '/api/v2/accounts', '/api/v2/attendance/today'];
const mail = (s: string) => /^\S+@\S+\.\S+$/.test(s.trim());

export function HireSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { owner } = useTeam();
  const teams = useTeams(open);
  const { busy, run } = useRun();
  const empty = { nameAr: '', email: '', phone: '', jobTitle: '', role: 'employee', team: '' };
  const [f, set] = useState(empty);
  const save = async () => {
    const t = teams.data?.items.find((x) => x._id === f.team);
    const r = await run('hire', '/api/v2/employees', { body: { ...f, nameAr: f.nameAr.trim(), email: f.email.trim(), team: f.team || undefined, department: t?.department?._id }, ok: 'اتضاف الموظف، ووصله إيميل يختار منه كلمة السر', touch: PEOPLE });
    if (r) { set(empty); onClose(); }
  };
  return (
    <Sheet open={open} onClose={onClose} t="موظف جديد" s="هيوصله إيميل يختار منه كلمة السر." full foot={<Btn t="ضيف الموظف" onPress={save} loading={busy === 'hire'} disabled={!f.nameAr.trim() || !mail(f.email)} style={{ flex: 1 }} />}>
      <Fields>
        <Field label="الاسم" need value={f.nameAr} onChange={(nameAr) => set({ ...f, nameAr })} />
        <Field label="الإيميل" need type="email" ltr value={f.email} onChange={(email) => set({ ...f, email })} />
        <Phone label="الموبايل" value={f.phone} onChange={(phone) => set({ ...f, phone })} />
        <Select label="المنصب" title="المنصب" value={f.role} onChange={(role) => set({ ...f, role })} items={ROLES.filter(([k]) => owner || k !== 'super_admin').map(([k, t]) => ({ k, t }))} />
        <Select label="الفريق" title="الفريق" value={f.team} onChange={(team) => set({ ...f, team })} items={[{ k: '', t: 'من غير فريق' }, ...(teams.data?.items || []).filter((x) => x.active).map((x) => ({ k: x._id, t: x.nameAr }))]} />
        <Field label="المسمى الوظيفي" hint="اختياري" value={f.jobTitle} onChange={(jobTitle) => set({ ...f, jobTitle })} />
      </Fields>
    </Sheet>
  );
}

type Found = { employee: string; employeeNo: string; name: string; jobTitle: string; phoneEnd: string; team: { _id: string; nameAr: string } | null; pending: { team: string } | null };
export function InviteSheet({ open, onClose, teams, at }: { open: boolean; onClose: () => void; teams: TeamInfo[]; at?: string }) {
  const [kind, setKind] = useState('in');
  const [picked, setTeam] = useState('');
  const team = picked || at || teams[0]?._id || '';
  const [s, setS] = useState('');
  const text = useDeferredValue(s.trim());
  const q = useQuery<{ items: Found[] }>(open && kind === 'in' && text.length > 1 ? `/api/v2/team-join-requests/available?q=${encodeURIComponent(text)}` : null, { fresh: 20 });
  const { busy, run } = useRun();
  const [f, set] = useState({ name: '', phone: '', email: '', jobTitle: '' });
  const [link, setLink] = useState('');
  const touch = [...PEOPLE, '/api/v2/team-join-requests', '/api/v2/team-invitations'];
  const add = (x: Found) => run(x.employee, '/api/v2/team-join-requests', { body: { team, employee: x.employee }, ok: `اتبعت الطلب لـ${x.name}، وهينضم لما يوافق`, touch });
  const invite = async () => {
    const r = await run<any>('new', '/api/v2/team-invitations', { body: { team, ...f, name: f.name.trim(), email: f.email.trim() }, ok: 'اتعملت الدعوة', touch });
    if (r) { set({ name: '', phone: '', email: '', jobTitle: '' }); if (r.link || r.url) setLink(r.link || r.url); else onClose(); }
  };
  return (
    <Sheet open={open} onClose={() => { setLink(''); onClose(); }} t="ضيف عضو للفريق" full foot={kind === 'new' && !link ? <Btn t="ابعت الدعوة" onPress={invite} loading={busy === 'new'} disabled={f.name.trim().length < 3 || f.phone.replace(/\D/g, '').length < 8} style={{ flex: 1 }} /> : undefined}>
      {link ? (
        <><Row icon="circle-check" k="ok" t="الدعوة جاهزة" s="ابعت اللينك ده للشخص، وبعد ما يملاه الإدارة بتوافق" arrow={false} /><T c="ink2" style={{ marginVertical: 10 }}>{link}</T><Btn icon="copy" t="انسخ لينك الدعوة" onPress={() => copy(link, 'اتنسخ اللينك')} /></>
      ) : (
        <>
          {teams.length > 1 ? <><Select label="الفريق" title="الفريق" value={team} onChange={setTeam} items={teams.map((x) => ({ k: x._id, t: x.nameAr }))} /><Gap h={14} /></> : null}
          <Seg at={kind} onPick={setKind} items={[{ k: 'in', t: 'موظف عندنا' }, { k: 'new', t: 'شخص جديد' }]} />
          <Gap h={16} />
          {kind === 'in' ? (
            <>
              <Find value={s} onChange={setS} placeholder="اسمه، أو رقم الموظف" />
              {text.length < 2 ? <T c="ink2" style={{ marginTop: 14 }}>اكتب أول الاسم، وهيوصل للموظف طلب ينضم لفريقك.</T> : !q.data ? <Loading h={120} /> : q.data.items.length ? q.data.items.map((x) => (
                <Row key={x.employee} icon="user-round" t={x.name} s={[x.team?.nameAr || 'من غير فريق', x.phoneEnd ? `آخر الرقم ${x.phoneEnd}` : ''].filter(Boolean).join(' · ')} arrow={false} end={x.pending ? <Tag k="go" t="مستني رده" /> : x.team?._id === team ? <Tag t="في الفريق" /> : <Ib n="user-round-plus" kind="f" label={`ضيف ${x.name}`} onPress={() => { if (!busy) add(x); }} />} />
              )) : <Empty t="مفيش موظف بالاسم ده" />}
            </>
          ) : (
            <Fields>
              <Field label="الاسم" need value={f.name} onChange={(name) => set({ ...f, name })} />
              <Phone label="الموبايل" need value={f.phone} onChange={(phone) => set({ ...f, phone })} />
              <Field label="الإيميل" hint="اختياري" type="email" ltr value={f.email} onChange={(email) => set({ ...f, email })} />

            </Fields>
          )}
        </>
      )}
    </Sheet>
  );
}
