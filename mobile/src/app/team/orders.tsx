import { Page } from '@/kit';
import { touch } from '@/lib/query';
import { WebOrders } from '@/screens/team/desk';
export default function Orders() { return <Page t="طلبات الموقع" home="/team/today" refresh={{ refreshing: false, refresh: () => touch('/api/v2/web-orders') }}><WebOrders /></Page>; }
