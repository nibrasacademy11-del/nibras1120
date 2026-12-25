// What waits for this person's decision, and their bell. Each list is asked for only by whoever may decide it.
import { useQuery } from '@/lib/query';
import { useTeam } from '@/lib/team';
import type { Alert } from '@/lib/alerts';

export const useStaffAlerts = (every = 0) => useQuery<{ items: Alert[]; unread: number }>('/api/v2/notifications', { every });
export const RECEIPTS = '/api/v2/transfer-receipts?state=waiting';
export const PENDING = '/api/v2/payments?status=pending';
export const APPROVALS = '/api/v2/approvals?status=pending';
export const LEAVES = '/api/v2/leaves?box=approvals';
export const ACCESS = '/api/v2/access-requests?status=pending';
export const DATA = '/api/v2/profile-requests';

export function useWaiting() {
  const { can, big, leads, me } = useTeam();
  const money = can('payments.approve', 'all');
  const receipts = useQuery<{ items: any[]; waiting: number }>(can('payments.create') ? RECEIPTS : null, { fresh: 45 });
  const pending = useQuery<{ items: any[]; total: number }>(money ? PENDING : null, { fresh: 45 });
  const approvals = useQuery<{ items: any[] }>(money ? APPROVALS : null, { fresh: 45 });
  const leaves = useQuery<{ items: any[] }>(can('leaves.approve', 'team') ? LEAVES : null, { fresh: 45 });
  const access = useQuery<{ items: any[] }>(can('access_requests.approve') ? ACCESS : null, { fresh: 45 });
  const data = useQuery<{ items: any[]; pending: number }>(can('profile_requests.approve', 'all') ? DATA : null, { fresh: 45 });
  const mine = me?.user.id;
  const leaveItems = (leaves.data?.items || []).filter((x) => x.status === 'pending' && (big || String(x.user?._id || x.user) !== mine));
  const accessItems = access.data?.items || [];
  const dataItems = (data.data?.items || []).filter((x) => x.status === 'pending');
  const n = { receipts: receipts.data?.waiting || 0, pending: pending.data?.total || 0, approvals: approvals.data?.items.length || 0, leaves: leaveItems.length, access: accessItems.length, data: data.data?.pending || 0 };
  return {
    big, leads, money, receipts, pending, approvals, leaves, access, data, leaveItems, accessItems, dataItems, n,
    cash: n.receipts + n.pending + n.approvals, all: n.receipts + n.pending + n.approvals + n.leaves + n.access + n.data,
    refresh: { refreshing: [receipts, pending, approvals, leaves, access, data].some((q) => q.refreshing), refresh: () => { [receipts, pending, approvals, leaves, access, data].forEach((q) => { if (q.data || q.error) q.refresh(); }); } },
  };
}
