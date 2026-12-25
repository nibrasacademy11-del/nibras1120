import { Page } from '@/kit';
import { DataCards } from '@/screens/team/approvals';
import { useWaiting } from '@/screens/team/waiting';
export default function DataRequests() { const w = useWaiting(); return <Page t="طلبات تعديل البيانات" home="/team/today" refresh={w.refresh}><DataCards items={w.dataItems} /></Page>; }
