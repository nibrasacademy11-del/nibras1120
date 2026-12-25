import { useDeferredValue, useState } from 'react';
import { Empty, Find, Gap, Icon, Page, Q, Row, Tag, toast } from '@/kit';
import { useQuery } from '@/lib/query';
import { roleName, useTeam } from '@/lib/team';
import { Ini } from '@/screens/team/parts';
import { RoleSheet } from '@/screens/team/role-sheet';

export default function Users() {
  const { me, owner } = useTeam();
  const [s, setS] = useState('');
  const text = useDeferredValue(s.trim());
  const q = useQuery<{ items: { _id: string; name: string; email: string; role: string; status: string }[] }>(`/api/v2/accounts?limit=100${text ? `&q=${encodeURIComponent(text)}` : '&kind=staff'}`, { fresh: 30 });
  const [who, setWho] = useState<{ id: string; name: string; role: string } | null>(null);
  return (
    <Page t="حسابات الدخول" home="/team/admin" refresh={q}>
      <Find value={s} onChange={setS} placeholder="ابحث بالاسم أو الإيميل" /><Gap h={8} />
      <Q q={q}>{(d) => (d.items.length ? d.items.map((x) => { const self = x._id === me?.user.id, lock = x.role === 'super_admin' && !owner; return (
        <Row key={x._id} lead={<Ini n={x.name} k={x.role === 'super_admin' ? 'gd' : x.status === 'active' ? '' : 'bad'} />} t={x.name} s={`${roleName(x.role)}${x.status === 'active' ? '' : ' · مقفول'}`} arrow={false} end={self ? <Tag t="أنت" /> : lock ? <Icon n="lock" s={18} c="ink3" /> : <Tag t="تغيير" />}
          onPress={() => (self ? toast('منصبك أنت ما بيتغيّرش من حسابك', true) : lock ? toast('حساب رئيس مجلس الإدارة هو بس اللي يغيّره', true) : setWho({ id: x._id, name: x.name, role: x.role }))} />
      ); }) : <Empty t="مفيش حساب بالبيانات دي" />)}</Q>
      <RoleSheet open={!!who} onClose={() => setWho(null)} who={who} />
    </Page>
  );
}
