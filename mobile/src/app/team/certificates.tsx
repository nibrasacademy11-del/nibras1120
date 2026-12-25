import { Page } from '@/kit';
import { touch } from '@/lib/query';
import { useTeam } from '@/lib/team';
import { CertsReady } from '@/screens/team/desk';
import { Issued } from '@/screens/team/issued';
export default function Certificates() { const { can } = useTeam(); return <Page t="الشهادات" home="/team/today" refresh={{ refreshing: false, refresh: () => touch('/api/v2/certificates') }}>{can('certificates.create') ? <CertsReady /> : <Issued />}</Page>; }
