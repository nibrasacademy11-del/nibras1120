// Who is here, at the top of the first screen
import type { ReactNode } from 'react';
import { F1, Ib, Rw, T, Tap } from '@/kit';
import { firstName } from '@/lib/format';
import { go, roleName, useTeam } from '@/lib/team';
import { Ini, InkHead } from './parts';
import { useStaffAlerts } from './waiting';

export function Hello({ children }: { children?: ReactNode }) {
  const { me, role, big } = useTeam();
  const alerts = useStaffAlerts();
  return (
    <InkHead>
      <Rw g={12}>
        <Tap onPress={() => go('/team/me')} accessibilityLabel="حسابي"><Ini n={me?.user.name} k="gd" /></Tap>
        <F1><T f="d" size={19} lh={27} c="#fff" lines={1}>أهلاً {firstName(me?.user.name)}</T><T size={13.5} lh={20} c="#d9c4b8" lines={1}>{roleName(role)}</T></F1>
        <Ib n="search" kind="w" label="بحث عن عميل" onPress={() => go('/team/find')} />
        {big ? <Ib n="bell" kind="w" label="التنبيهات" badge={alerts.data?.unread || 0} onPress={() => go('/team/alerts')} /> : null}
      </Rw>
      {children}
    </InkHead>
  );
}
