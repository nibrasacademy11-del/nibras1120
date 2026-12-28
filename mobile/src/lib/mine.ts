// The signed-in customer's own things, as the server gives them
import { useSession } from './session';
import { useAppConfig } from './config';
import { addDays, dayKey, time } from './format';
import type { Lang } from './i18n';
import { stateAt, type LectureState } from './lectures';
import type { Alert, Reminder } from './alerts';
import { useQuery } from './query';
import { allowedAlerts } from './shop';
import { useRemindCell } from './saved';

export type MyLecture = {
  _id: string; titleAr: string; titleEn?: string; startsAt: string; endsAt: string; durationMin: number; state: LectureState; cancelReason?: string; hasLink: boolean; passcode?: string;
  recordings: { _id: string; title?: string }[]; materials: { title: string; url: string }[]; entered: boolean; counts?: boolean; attended: { present: boolean; minutes: number } | null; rating?: { score: number } | null;
};
export type MyModule = { module: string; titleAr: string; titleEn?: string; status: string; order: number; finished: boolean; total: number; entered: number; lectures: MyLecture[]; quiz: { questions: number; best: number | null } | null };
export type MyGroupLectures = { _id: string; nameAr: string; nameEn?: string; instructor?: string; schedule?: string; startDate?: string; endDate?: string; program?: { titleAr: string; titleEn?: string }; lectures: MyLecture[] };
export type LecturesAnswer = { now: string; programs: { enrollment: string; program: string; titleAr: string; titleEn?: string; modules: MyModule[] }[]; groups: MyGroupLectures[] };
export type Enrollment = {
  _id: string; enrollmentNo: string; program: string; programTitleAr: string; programTitleEn?: string; cohort?: { _id?: string; nameAr: string; nameEn?: string; startDate?: string; schedule?: string } | null; status: string; enrolledAt: string; completedAt?: string | null;
  modules: { module: string; titleAr: string; titleEn?: string; status: string; order: number }[]; progress: { done: number; target: number; total: number; percent: number; complete: boolean };
  path?: { percent: number; lectures: { total: number; entered: number } };
};
export type Certificate = { _id: string; cert_num: string; trainee_name: string; nameEn?: string; program_name: string; programNameEn?: string; program_type?: string; moduleName?: string; moduleNameEn?: string; kind?: 'module' | 'program' | 'legacy'; issue_date?: string; issuedAt?: string; status: string };
export type Finance = {
  charges: { _id: string; chargeNo: string; description: string; currency: string; netAmount: number; enrollment?: { programTitleAr?: string; programTitleEn?: string }; balance: { net: number; paid: number; remaining: number }; installmentStatus: { no: number; dueDate: string; amount: number; paid: number; remaining: number; status: string }[] }[];
  payments: { _id: string; receiptNo: string; amount: number; currency: string; method: string; paidAt: string; refundedAmount?: number }[];
  byCurrency: { currency: string; charged: number; paid: number; remaining: number }[];
};
export type Group = { _id: string; nameAr: string; nameEn?: string; instructor?: string; program?: { titleAr: string; titleEn?: string }; members: number; muted: boolean; unread: number; last: { at: string; name: string; mine: boolean; text: string } | null };

const useOwn = () => { const { me } = useSession(); return !!me && !me.user.isStaff; };
export const useMyLectures = () => useQuery<LecturesAnswer>(useOwn() ? '/api/v2/my/lectures' : null, { fresh: 60, every: 120 });
export const useMyEnrollments = () => useQuery<{ items: Enrollment[] }>(useOwn() ? '/api/v2/my/enrollments' : null, { fresh: 60 });
export const useMyCertificates = () => useQuery<{ items: Certificate[] }>(useOwn() ? '/api/v2/my/certificates' : null, { fresh: 60 });
export const useMyFinance = () => useQuery<Finance>(useOwn() ? '/api/v2/my/finance' : null, { fresh: 30 });
export function useMyAlerts(every = 0) { const on = useOwn(), { features } = useAppConfig(); const q = useQuery<{ items: Alert[]; unread: number }>(on && features.alerts ? '/api/v2/me/notifications' : null, { every }); return q.data ? { ...q, data: allowedAlerts(q.data) } : q; }
export function useMyGroups(every = 0) { const { me } = useSession(), { features } = useAppConfig(); return useQuery<{ items: Group[]; unread: number }>(me && features.groups ? '/api/v2/my/groups' : null, { every }); }

export type Session = MyLecture & { module?: MyModule; program?: string; programAr: string; programEn: string; group?: MyGroupLectures };
// Every lecture once, whether it belongs to a program or to a group, soonest first
export function sessionsOf(d: LecturesAnswer | null): Session[] {
  const out = new Map<string, Session>();
  for (const p of d?.programs || []) for (const m of p.modules) for (const l of m.lectures) out.set(l._id, { ...l, module: m, program: p.program, programAr: p.titleAr, programEn: p.titleEn || p.titleAr });
  for (const g of d?.groups || []) for (const l of g.lectures) { const had = out.get(l._id); out.set(l._id, had ? { ...had, group: g } : { ...l, programAr: g.program?.titleAr || g.nameAr, programEn: g.program?.titleEn || g.program?.titleAr || g.nameEn || g.nameAr, group: g }); }
  return [...out.values()].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
}
export const nextSession = (all: Session[], now: number) => all.find((l) => stateAt(l, now) === 'open') || all.find((l) => stateAt(l, now) === 'upcoming') || null;
export const clock12 = (d: string | Date, lang: Lang) => time(d, lang, true);

export function lectureReminders(d: LecturesAnswer, t: (ar: string, en: string) => string, at: (d: string) => string): Reminder[] {
  return sessionsOf(d).filter((l) => l.state !== 'cancelled' && +new Date(l.startsAt) > Date.now()).slice(0, 25).flatMap((l) => {
    const name = t(l.titleAr, l.titleEn || l.titleAr), s = +new Date(l.startsAt);
    return [
      { id: `${l._id}:60`, at: new Date(s - 60 * 60e3), title: t('محاضرتك بعد ساعة', 'Your lecture is in an hour'), body: `${name} · ${at(l.startsAt)}`, link: '/my-lectures' },
      { id: `${l._id}:10`, at: new Date(s - 10 * 60e3), title: t('محاضرتك بعد 10 دقائق', 'Your lecture is in 10 minutes'), body: name, link: '/my-lectures' },
    ];
  });
}
// "Remind me before lectures": on until the person turns it off
export const useRemind = (): [boolean, (v: boolean) => void] => useRemindCell();
// What is still to be paid, soonest first
export function dues(f: Finance | null) {
  const today = dayKey(new Date());
  return (f?.charges || []).flatMap((c) => {
    const open = (c.installmentStatus || []).filter((i) => i.remaining > 0);
    if (open.length) return open.map((i) => ({ id: `${c._id}:${i.no}`, no: i.no, of: c.installmentStatus.length, name: c.description, amount: i.remaining, currency: c.currency, at: i.dueDate as string | null, late: !!i.dueDate && dayKey(new Date(i.dueDate)) < today }));
    return c.balance.remaining > 0 ? [{ id: c._id, no: 0, of: 0, name: c.description, amount: c.balance.remaining, currency: c.currency, at: null as string | null, late: false }] : [];
  }).sort((a, b) => (a.at || '9').localeCompare(b.at || '9'));
}
export const weekFrom = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));
