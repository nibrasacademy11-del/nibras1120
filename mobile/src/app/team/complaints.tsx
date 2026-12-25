import { Page } from '@/kit';
import { touch } from '@/lib/query';
import { Complaints } from '@/screens/team/desk';
export default function ComplaintsPage() { return <Page t="الشكاوى" home="/team/today" refresh={{ refreshing: false, refresh: () => touch('/api/v2/complaints') }}><Complaints /></Page>; }
