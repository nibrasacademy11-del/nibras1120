import { useDeferredValue, useState } from 'react';
import { Empty, Find, Gap, Icon, Page, Q, Row, Sheet, Tag, toast } from '@/kit';
import { useQuery } from '@/lib/query';
import { roleName, useTeam } from '@/lib/team';
import { DeleteSheet, PasswordSheet } from '@/screens/team/account-sheets';
import { Ini } from '@/screens/team/parts';
import { RoleSheet } from '@/screens/team/role-sheet';

export default function Users() {
  const { me, owner } = useTeam();
  const [s, setS] = useState('');
  const text = useDeferredValue(s.trim());
  const q = useQuery<{ items: { _id: string; name: string; email: string; role: string; status: string }[] }>(`/api/v2/accounts?limit=100${text ? `&q=${encodeURIComponent(text)}` : '&kind=staff'}`, { fresh: 30 });
  const [who, setWho] = useState<{ id: string; name: string; email: string; role: string } | null>(null);
  const [open, setOpen] = useState<'' | 'pick' | 'role' | 'pass' | 'del'>('');
  const next = (o: typeof open) => { setOpen(''); setTimeout(() => setOpen(o), 260); };
  return (
    <Page t="حسابات الدخول" home="/team/admin" refresh={q}>
      <Find value={s} onChange={setS} placeholder="ابحث بالاسم أو الإيميل" /><Gap h={8} />
      <Q q={q}>{(d) => (d.items.length ? d.items.map((x) => { const self = x._id === me?.user.id, lock = x.role === 'super_admin' && !owner; return (
        <Row key={x._id} lead={<Ini n={x.name} k={x.role === 'super_admin' ? 'gd' : x.status === 'active' ? '' : 'bad'} />} t={x.name} s={`${roleName(x.role)}${x.status === 'active' ? '' : ' · مقفول'}`} arrow={false} end={self ? <Tag t="أنت" /> : lock ? <Icon n="lock" s={18} c="ink3" /> : <Tag t="إدارة" />}
          onPress={() => (self ? toast('حسابك انت بيتعدّل من «الإعدادات والأمان»', true) : lock ? toast('حساب رئيس مجلس الإدارة هو بس اللي يغيّره', true) : (setWho({ id: x._id, name: x.name, email: x.email, role: x.role }), setOpen('pick')))} />
      ); }) : <Empty t="مفيش حساب بالبيانات دي" />)}</Q>
      <Sheet open={open === 'pick'} onClose={() => setOpen('')} t={who?.name} s={who?.email}>
        <Row icon="shield-check" t="المنصب والصلاحيات" s={roleName(who?.role)} onPress={() => next('role')} />
        <Row icon="lock-keyhole" t="كلمة المرور" s="تشوف اللي اتعملت من البوابة، أو تعمل واحدة جديدة" onPress={() => next('pass')} />
        {who && roleName(who.role) === 'عميل' ? <Row icon="trash-2" k="bad" badT t="حذف حساب الموقع نهائياً" s="ملفه في الـ CRM يفضل زي ما هو" onPress={() => next('del')} /> : null}
      </Sheet>
      <RoleSheet open={open === 'role'} onClose={() => setOpen('')} who={who} />
      <PasswordSheet who={open === 'pass' ? who : null} onClose={() => setOpen('')} />
      {open === 'del' && who ? <DeleteSheet account={who} onClose={() => setOpen('')} onDone={() => setOpen('')} /> : null}
    </Page>
  );
}
