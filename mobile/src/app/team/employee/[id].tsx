// An employee's file for the management: position, team, goal, moving their customers, leaving
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, F1, Field, Fields, Note, Page, Q, Row, Rw, Select, Sheet, T, Tag } from '@/kit';
import { count, date, ltr, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, idOf, roleName, sums, useRun, useTeam, type Person } from '@/lib/team';
import { PEOPLE, useTeams } from '@/screens/team/hire';
import { Ini, Reach } from '@/screens/team/parts';
import { PasswordSheet } from '@/screens/team/account-sheets';
import { RoleSheet } from '@/screens/team/role-sheet';
import { PersonSheet, WhySheet } from '@/screens/team/sheets';
import type { Employee } from '../(tabs)/people';

type File = { item: Employee; open: { customers: number; tasks: number; enrollments: number; complaints: number; any: boolean }; owed: { commissions: any[]; advances: any[] } };
export default function EmployeePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, owner, big, can } = useTeam();
  const q = useQuery<File>(`/api/v2/employees/${id}`, { fresh: 20 });
  const { busy, run } = useRun();
  const [open, setOpen] = useState<'' | 'role' | 'pass' | 'edit' | 'move' | 'leave' | 'why'>('');
  const [to, setTo] = useState<Person | null>(null);
  const x = q.data?.item, uid = x?.user?._id || '';
  const self = uid === me?.user.id;
  const top = x?.user?.role === 'super_admin' && !owner;
  const may = !!x && x.status === 'active' && !self && !top && can('employees.manage', 'all');
  const touch = [...PEOPLE, '/api/v2/customers', '/api/v2/my-day', '/api/v2/targets'];
  const move = async (p: Person) => { const r = await run<{ moved: { customers: number } }>(p.id, `/api/v2/employees/${id}/transfer`, { body: { transferTo: p.id }, ok: `شغله كله بقى مع ${p.name}`, touch }); if (r) setOpen(''); };
  const work = q.data?.open;
  const holds = work?.any ? [work.customers ? count(work.customers, ['عميل واحد', 'عميلين', 'عملاء', 'عميل']) : '', work.tasks ? count(work.tasks, ['مهمة', 'مهمتين', 'مهام', 'مهمة']) : '', work.complaints ? count(work.complaints, ['شكوى', 'شكوتين', 'شكاوى', 'شكوى']) : ''].filter(Boolean).join('، ') : 'مفيش شغل مفتوح معاه';
  return (
    <Page t="ملف الموظف" home="/team/people" refresh={q}>
      <Q q={q}>{() => (
        <>
          <Rw g={14} style={{ paddingTop: 4, paddingBottom: 12 }}><Ini n={x?.nameAr} k={x?.status === 'active' ? 'ok' : ''} s={64} /><F1><T v="h2" size={20}>{x?.nameAr}</T><T c="ink2" lh={24}>{[x?.jobTitle, ltr(x?.employeeNo)].filter(Boolean).join(' · ')}</T></F1><Reach phone={x?.phone} bg={false} /></Rw>
          {x?.status !== 'active' ? <Note icon="log-out">ساب الشغل{x?.leftAt ? ` يوم ${date(x?.leftAt)}` : ''}. حسابه مقفول وبياناته محفوظة.</Note> : null}
          <Row icon="shield-check" t="المنصب والصلاحيات" s={roleName(x?.user?.role)} onPress={may ? () => setOpen('role') : undefined} arrow={may} end={top ? <Tag t="للرئيس بس" icon="lock" /> : null} />
          {may && big && uid ? <Row icon="lock-keyhole" t="كلمة المرور" s="تشوفها أو تغيّرها" onPress={() => setOpen('pass')} /> : null}
          <Row icon="users-round" t="الفريق والبيانات" s={x?.team?.nameAr || 'من غير فريق'} onPress={may || self ? () => setOpen('edit') : undefined} arrow={may || self} />
          <Row icon="mail" t={ltr(x?.user?.email || '')} s={`معانا من ${date(x?.hireDate || '')}`} arrow={false} />
          <Row icon="target" t="الهدف الشهري" onPress={() => go('/team/goals')} />
          <Row icon="contact" t="عملاؤه" s={holds} onPress={() => go(`/team/customers?owner=${uid}&ownerName=${encodeURIComponent(x?.nameAr || '')}`)} />
          {q.data?.owed?.commissions?.length ? <Row icon="credit-card" t="عمولات لسه ما اتصرفتش" s={sums(q.data?.owed.commissions)} arrow={false} /> : null}
          {may ? (
            <View style={{ marginTop: 8 }}>
              {work?.any ? <Row icon="refresh-cw" t="انقل شغله لموظف تاني" s="العملاء والمهام والشكاوى المفتوحة" onPress={() => setOpen('move')} /> : null}
              <Row icon="log-out" k="bad" badT t="إنهاء الخدمة" s="الحساب يتقفل، والبيانات تفضل محفوظة" onPress={() => setOpen(work?.any ? 'leave' : 'why')} />
            </View>
          ) : null}
          <RoleSheet open={open === 'role'} onClose={() => setOpen('')} who={x?.user ? { id: uid, name: x?.nameAr, role: x?.user.role } : null} />
          <PasswordSheet who={open === 'pass' ? { id: uid, name: x?.nameAr || '' } : null} onClose={() => setOpen('')} />
          <PersonSheet open={open === 'move'} onClose={() => setOpen('')} t="انقل شغله لمين؟" s={holds} skip={uid} busy={busy} onPick={move} />
          <PersonSheet open={open === 'leave'} onClose={() => setOpen('')} t="مين يستلم شغله؟" s={holds} skip={uid} onPick={(p) => { setTo(p); setOpen('why'); }} />
          <WhySheet open={open === 'why'} onClose={() => { setOpen(''); setTo(null); }} t={`إنهاء خدمة ${x?.nameAr}`} s={to ? `حسابه هيتقفل فوراً، وشغله هيروح لـ${to.name}.` : 'حسابه هيتقفل فوراً، وبياناته تفضل محفوظة.'} yes="إنهاء الخدمة" quick={['استقالة', 'انتهاء العقد']} busy={busy === 'leave'} onYes={async (reason) => { const r = await run('leave', `/api/v2/employees/${id}/offboard`, { body: { reason, transferTo: to?.id }, ok: 'اتقفل حساب الموظف', touch }); if (r) { setOpen(''); router.back(); } return r; }} />
          {open === 'edit' ? <Edit x={x!} onClose={() => setOpen('')} team={!self} touch={touch} /> : null}
        </>
      )}</Q>
    </Page>
  );
}
function Edit({ x, onClose, team, touch }: { x: Employee; onClose: () => void; team: boolean; touch: string[] }) {
  const teams = useTeams();
  const { busy, run } = useRun();
  const [f, set] = useState({ nameAr: x.nameAr, phone: x.phone || '', jobTitle: x.jobTitle || '', team: idOf(x.team) });
  const save = async () => {
    const body: any = { __v: x.__v, nameAr: f.nameAr.trim(), phone: f.phone, jobTitle: f.jobTitle.trim() };
    if (f.team !== idOf(x.team)) body.team = f.team || null;
    if (await run('save', `/api/v2/employees/${x._id}`, { method: 'PUT', body, ok: 'اتحفظت البيانات', touch })) onClose();
  };
  return (
    <Sheet open onClose={onClose} t="بيانات الموظف" full foot={<Btn t="حفظ" onPress={save} loading={busy === 'save'} disabled={!f.nameAr.trim()} style={{ flex: 1 }} />}>
      <Fields>
        <Field label="الاسم" need value={f.nameAr} onChange={(nameAr) => set({ ...f, nameAr })} />
        <Field label="الموبايل" type="phone" ltr value={f.phone} onChange={(phone) => set({ ...f, phone })} />
        <Field label="المسمى الوظيفي" value={f.jobTitle} onChange={(jobTitle) => set({ ...f, jobTitle })} />
        {team ? <Select label="الفريق" title="الفريق" value={f.team} onChange={(t) => set({ ...f, team: t })} items={[{ k: '', t: 'من غير فريق' }, ...(teams.data?.items || []).filter((y) => y.active).map((y) => ({ k: y._id, t: y.nameAr, s: `${num(y.members)} في الفريق` }))]} /> : null}
      </Fields>
    </Sheet>
  );
}
