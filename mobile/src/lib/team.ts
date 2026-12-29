// What the team's screens share: the CRM's own wording, who is allowed what, the answers' shapes,
// and one way to send a change (a message when it is saved, the server's words when it is not).
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { toast, type IconName, type SqKind, type TagKind } from '@/kit';
import { api, errorText } from './api';
import { date, money, monthName, near, time, todayKey } from './format';
import { touch, useQuery } from './query';
import { useSession } from './session';

export type Role = 'super_admin' | 'assistant' | 'team_manager' | 'team_leader' | 'customer_service' | 'employee';
export const ROLES: readonly (readonly [Role, string])[] = [['super_admin', 'رئيس مجلس الإدارة'], ['assistant', 'المدير التنفيذي'], ['team_manager', 'مدير الفرق'], ['team_leader', 'قائد فريق'], ['customer_service', 'مسؤول شؤون المتدربين'], ['employee', 'مسوق']];
// 'customer_support' is the older key of the executive manager
export const roleName = (r?: string | null) => ROLES.find(([k]) => k === (r === 'customer_support' ? 'assistant' : r))?.[1] || 'عميل';

export function useTeam() {
  const { me, can } = useSession();
  const role = (me?.user.role || 'employee') as Role;
  return { me, can, role, owner: role === 'super_admin', big: role === 'super_admin' || role === 'assistant', leads: role === 'team_leader' || role === 'team_manager', service: role === 'customer_service' };
}

// ---------------------------------------------------------------- wording, as the CRM writes it
export type Word = readonly [string, TagKind];
export const STATUS: Record<string, Word> = { lead: ['محتمل', ''], interested: ['مهتم', 'go'], customer: ['عميل', 'ok'], lost: ['مفقود', 'bad'], inactive: ['غير نشط', ''] };
export const WHY: Record<string, readonly [string, TagKind, string]> = {
  receipt: ['إيصال تحويل', 'ok', 'إيصال'], waiting: ['مستني رد', 'bad', 'مستني رد'], overdue: ['قسط متأخر', 'bad', 'متأخر'], followup: ['متابعة', 'go', 'متابعة'], fresh: ['عميل جديد', 'br', 'جديد'], soon: ['قسط قريب', '', 'قريب'],
};
export const SENT: Record<string, string> = { application: 'استمارة تسجيل', order: 'طلب شراء', message: 'رسالة' };
export const SOURCES: Record<string, string> = {
  website: 'الموقع', facebook: 'فيسبوك', instagram: 'إنستجرام', tiktok: 'تيك توك', whatsapp: 'واتساب', phone: 'مكالمة', referral: 'توصية', walk_in: 'زيارة', corporate: 'شركة', event: 'فعالية', google: 'جوجل', snapchat: 'سناب شات', other: 'أخرى',
};
export const CHANNELS: Record<string, readonly [string, IconName]> = { call: ['مكالمة', 'phone'], whatsapp: ['واتساب', 'messages-square'], email: ['إيميل', 'mail'], sms: ['رسالة SMS', 'smartphone'], meeting: ['مقابلة', 'users-round'], social: ['سوشيال ميديا', 'at-sign'], other: ['أخرى', 'dot'] };
export const OUTCOMES: readonly (readonly [string, string])[] = [['reached', 'رد'], ['interested', 'مهتم'], ['callback', 'اتصل بعدين'], ['no_answer', 'مردّش'], ['busy', 'مشغول'], ['enrolled', 'سجّل'], ['not_interested', 'مش مهتم'], ['wrong_number', 'رقم غلط']];
export const DOCS: Record<string, readonly [string, IconName]> = { identity: ['صورة الهوية', 'contact'], contract: ['عقد', 'file-text'], certificate: ['شهادة', 'award'], receipt: ['إيصال', 'receipt-text'], academic: ['مؤهل', 'graduation-cap'], other: ['مستند', 'file-text'] };
export const METHODS: Record<string, string> = { bank_transfer: 'تحويل بنكي', cash: 'نقدي', card: 'بطاقة', wallet: 'محفظة', gateway: 'دفع إلكتروني', cheque: 'شيك', other: 'أخرى' };
export const MODULE: Record<string, Word> = { not_started: ['لسه', ''], in_progress: ['شغال', 'go'], ready_for_review: ['مستني مراجعة', 'br'], approved: ['معتمد', 'ok'], completed: ['مكتمل', 'ok'], rejected: ['مرفوض', 'bad'], certificate_issued: ['صدرت شهادته', 'ok'] };
export const ACTIONS: Record<string, readonly [string, string]> = {
  start: ['ابدأ المحور', 'بدأ المحور'], submit: ['ابعته للمراجعة', 'اتبعت للمراجعة'], rework: ['رجّعه للشغل', 'رجع للشغل'], team_leader_approve: ['وافق كقائد فريق', 'اتسجلت موافقتك'], team_leader_reject: ['ارفض كقائد فريق', 'اترفض المحور'],
  approve: ['اعتمد المحور', 'اتعتمد المحور'], reject: ['ارفض المحور', 'اترفض المحور'], reopen: ['افتحه تاني', 'المحور اتفتح تاني'],
};
export const ENROLLED: Record<string, Word> = { active: ['نشط', 'ok'], on_hold: ['متوقف', 'go'], completed: ['مكتمل', 'ok'], withdrawn: ['منسحب', 'bad'], cancelled: ['ملغي', 'bad'], pending: ['مستني', 'go'] };
export const LEAVES: Record<string, string> = { annual: 'إجازة سنوية', sick: 'إجازة مرضية', unpaid: 'إجازة بدون أجر', permission: 'استئذان', other: 'إجازة' };
export const DECIDED: Record<string, Word> = { pending: ['مستني', 'go'], approved: ['اتوافق عليه', 'ok'], rejected: ['اترفض', 'bad'], cancelled: ['ملغي', ''], revoked: ['اتسحب', ''], expired: ['انتهى', ''] };
export const COMPLAINT: Record<string, Word> = { open: ['مفتوحة', 'bad'], in_progress: ['بنتابعها', 'go'], resolved: ['اتحلت', 'ok'], closed: ['مقفولة', ''] };
export const ABOUT: Record<string, string> = { service: 'الخدمة', program: 'البرنامج', trainer: 'المدرب', finance: 'المالية', certificate: 'الشهادة', technical: 'تقنية', other: 'أخرى' };
export const SECTIONS: Record<string, string> = { contact: 'التواصل', financial: 'الفلوس', documents: 'المستندات', notes: 'الملاحظات', identity: 'الهوية', enrollments: 'البرامج' };
export const APPROVAL: Record<string, readonly [string, IconName, SqKind]> = { discount: ['خصم', 'tag', 'go'], refund: ['استرداد', 'refresh-cw', 'bad'], void_payment: ['إلغاء دفعة', 'x', 'bad'], void_expense: ['إلغاء مصروف', 'x', 'bad'] };
export const PRESENCE: Record<string, Word> = { in: ['موجود', 'ok'], left: ['انصرف', ''], not_in: ['لسه', 'bad'], leave: ['إجازة', 'go'], off: ['إجازة أسبوعية', ''], holiday: ['عطلة', ''] };
export const PLATFORMS: Record<string, string> = { facebook: 'فيسبوك', instagram: 'إنستجرام', tiktok: 'تيك توك', snapchat: 'سناب شات', google: 'جوجل', whatsapp: 'واتساب', other: 'أخرى' };
export const LISTS: readonly (readonly [string, string])[] = [['waiting', 'كتبوا ومحدش رد'], ['overdue', 'أقساط متأخرة'], ['stale', 'محدش كلمهم من أسبوع'], ['low_attendance', 'حضورهم ضعيف'], ['cert_unpaid', 'شهادة مستنية السداد'], ['paper_pending', 'شهادة ورقية ما اتسلمتش'], ['finished', 'خلصوا ومش متسجلين']];

// ---------------------------------------------------------------- small readings
export type Sum = { currency: string; amount: number };
export const sums = (l?: Sum[] | null, none = '0') => (l?.length ? l.map((x) => money(x.amount, x.currency)).join(' + ') : none);
export const total = (l?: Sum[] | null) => (l || []).reduce((n, x) => n + (x.amount || 0), 0);
export const when = (d: string | Date) => `${near(d, 'ar', true)} ${time(d)}`;
export const day = (d?: string | Date | null) => (d ? date(d) : '');
export const monthNow = () => todayKey().slice(0, 7);
export const monthText = (key: string, year = false) => `${monthName(Number(key.slice(5, 7)) - 1)}${year ? ` ${key.slice(0, 4)}` : ''}`;
export const nameOf = (x: any): string => (!x ? '' : typeof x === 'string' ? x : x.nameAr || x.name || '');
export const idOf = (x: any): string => String((x && (x._id || x.id)) || x || '');
export const no2 = <T extends string>(o: Record<string, T | readonly [T, ...any[]]>) => Object.entries(o).map(([k, v]) => ({ k, t: Array.isArray(v) ? String(v[0]) : String(v) }));
export const go = (to: string) => router.push(to as any);
export const openFileOf = (id: string, tab = '') => go(`/team/customer/${id}${tab ? `?tab=${tab}` : ''}`);

// ---------------------------------------------------------------- sending a change
// run('key', path, {…}) → the answer, or null when it failed. busy holds the key being sent.
type Send = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; ok?: string; touch?: string[] };
export function useRun() {
  const [busy, set] = useState('');
  const run = useCallback(async <T = any>(key: string, path: string, { method = 'POST', body = {}, ok, touch: again = [] }: Send = {}): Promise<T | null> => {
    set(key);
    try {
      const r = await api<T>(path, { method, body });
      if (ok) toast(ok);
      if (again.length) touch(...again);
      return (r ?? ({} as T));
    } catch (e) {
      toast(errorText(e, 'ar'), true);
      // somebody else changed it first: what is on the screen is asked for again
      if ((e as any)?.status === 409 && again.length) touch(...again);
      return null;
    } finally { set(''); }
  }, []);
  return { busy, run };
}

// ---------------------------------------------------------------- answers used in more than one place
export type Person = { id: string; name: string; role: string; team?: string | null };
export const useStaff = (on = true) => useQuery<{ items: Person[] }>(on ? '/api/v2/staff' : null, { fresh: 300 });
export type Reason = { kind: string; at?: string; days?: number; amounts?: Sum[]; id?: string; __v?: number; title?: string; late?: boolean; sent?: string; text?: string };
export type Job = { id: string; customerNo: string; nameAr: string; status: string; canOpen: boolean; phone: string; reasons: Reason[] };
export type Goal = { id: string; name: string; amount: number; currency: string; customers: number; collected: number; reachedCustomers: number; amountPercent: number | null; customersPercent: number | null; others?: Sum[] };
export type LectureToday = { id: string; titleAr: string; startsAt: string; endsAt: string; program?: { id: string; ar: string } | null; hasLink?: boolean; joinUrl?: string };
export type Day = { items: Job[]; tasks: { id: string; __v: number; title: string; at: string; late: boolean }[]; target: { month: string; me: Goal | null; teams: Goal[]; members: Goal[] }; lectures?: LectureToday[]; desk?: { webOrders: number; complaints: number; dataRequests: number } };
export const useDay = () => useQuery<Day>('/api/v2/my-day', { every: 90 });

export type Task = { _id: string; __v: number; title: string; description: string; kind: string; customer: { _id: string; customerNo: string; nameAr: string } | null; assignee: { _id: string; name: string } | null; createdBy: { _id: string; name: string } | null; dueAt: string | null; priority: string; status: string; result: string; completedAt: string | null };
export type Customer = {
  id: string; customerNo: string; name: string; nameAr?: string; nameEn?: string; owner: { id: string; name: string } | null; team: { id: string; name: string } | null; status: string; access: string; country?: string; source?: string; sourceDetail?: string; segment?: string; lostReason?: string;
  lastContactAt?: string | null; nextFollowUpAt?: string | null; registeredAt?: string; archived?: boolean; erasedAt?: string | null; form?: { at: string; program: string } | null; account?: { email: string; createdAt?: string } | null; hasPortalAccount?: boolean; __v: number; programs?: any[];
  permissions: { sections: Record<string, boolean>; canRevealIdentity: boolean; canEdit: boolean; canEditSection: Record<string, boolean>; canAddNote: boolean; canManage: boolean; canArchive: boolean };
  contact?: { phone?: string; phone2?: string; whatsapp?: string; email?: string; address?: string; city?: string; job?: string }; identity?: any; canRequestAccess?: boolean;
};
export type Finance = { charges: any[]; payments: any[]; refunds: any[]; byCurrency: { currency: string; charged: number; paid: number; remaining: number }[] };
// What a customer's file touches when something in it changes
export const fileTouch = (id: string) => [`/api/v2/customers/${id}`, '/api/v2/my-day', '/api/v2/customers?', '/api/v2/customers/board'];
