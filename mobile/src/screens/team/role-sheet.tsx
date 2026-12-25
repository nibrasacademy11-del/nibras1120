// Changing somebody's position. Only the chairman gives, or touches, the chairman's own position.
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, Label, Note, Option, Row, Sheet, Radio } from '@/kit';
import { ROLES, useRun, useTeam, type Role } from '@/lib/team';
import { PEOPLE, useTeams } from './hire';

const CAN: Record<Role, string> = {
  super_admin: 'كل حاجة، ومعاها الإجماليات والرسوم', assistant: 'كل حاجة ما عدا إجماليات الرئيسية', team_manager: 'أكتر من فريق، بقادتهم وعملائهم',
  team_leader: 'فريقه وعملاؤه وتقييمه', customer_service: 'طلبات الموقع والشكاوى والشهادات', employee: 'عملاؤه ومهامه بس',
};
export function RoleSheet({ open, onClose, who }: { open: boolean; onClose: () => void; who: { id: string; name: string; role: string } | null }) {
  const { owner } = useTeam();
  const { busy, run } = useRun();
  const [picked, set] = useState('');
  const [chosen, choose] = useState<string[] | null>(null);
  const at = picked || who?.role || '';
  const manages = at === 'team_manager';
  const teams = useTeams(open && manages);
  const now = (teams.data?.items || []).filter((x) => x.manager?._id === who?.id).map((x) => x._id);
  const mine = chosen || now;
  const same = at === who?.role && (!manages || !chosen || (chosen.length === now.length && chosen.every((x) => now.includes(x))));
  const close = () => { set(''); choose(null); onClose(); };
  const save = async () => {
    if (at !== who?.role && !await run('role', `/api/v2/users/${who?.id}/role`, { body: { role: at }, ok: 'اتغيّر المنصب، وهيدخل من جديد', touch: PEOPLE })) return;
    if (manages && chosen && !await run('role', `/api/v2/team-managers/${who?.id}`, { method: 'PUT', body: { teams: chosen }, ok: 'اتحددت الفرق', touch: PEOPLE })) return;
    close();
  };
  return (
    <Sheet open={open && !!who} onClose={close} t="المنصب والصلاحيات" s={who?.name} full foot={<Btn t="حفظ" onPress={save} loading={busy === 'role'} disabled={same} style={{ flex: 1 }} />}>
      <Cl g={9}>{ROLES.filter(([k]) => owner || k !== 'super_admin').map(([k, t]) => <Option key={k} on={at === k} t={t} s={CAN[k]} onPress={() => set(k)} />)}</Cl>
      {manages ? (
        <View style={{ marginTop: 14 }}>
          <Label t="الفرق اللي هيديرها" />
          {(teams.data?.items || []).filter((x) => x.active).map((x) => { const on = mine.includes(x._id); return <Row key={x._id} icon="users-round" k={on ? 'br' : ''} t={x.nameAr} s={x.manager && x.manager._id !== who?.id ? `مديره دلوقتي: ${x.manager.name}` : x.leader ? `القائد: ${x.leader.name}` : 'من غير قائد'} arrow={false} end={<Radio on={on} />} onPress={() => choose(on ? mine.filter((y) => y !== x._id) : [...mine, x._id])} />; })}
          {who?.role === 'team_leader' ? <Note icon="info">فريقه هيبقى من غير قائد بعد الترقية، فاختار له قائد جديد.</Note> : null}
        </View>
      ) : null}
    </Sheet>
  );
}
