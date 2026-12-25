// The customer's lectures, the same rules as the portal: the join button shows 15 minutes before
// the start and stays until 30 minutes after the end. The Zoom link is asked from the server at
// the moment of joining, so it is never kept in the app.
import { Linking } from 'react-native';
import { api } from './api';

export type Lecture = {
  _id: string;
  titleAr: string;
  titleEn?: string;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  state?: string;
  hasLink?: boolean;
  groupName?: string;
  programTitle?: { ar: string; en?: string };
  recordings?: { _id: string; title?: string }[];
};

export type MyLectures = {
  now: string;
  programs?: { program: string; titleAr: string; titleEn?: string; modules: { module: string; titleAr: string; titleEn?: string; quiz: { questions: number; best: number | null } | null }[] }[];
  groups: { _id: string; nameAr: string; nameEn?: string; program?: { titleAr: string; titleEn?: string }; lectures: Lecture[] }[];
};

const SHOW_BEFORE = 15 * 60e3;
const SHOW_AFTER = 30 * 60e3;

export type LectureState = 'upcoming' | 'open' | 'ended' | 'cancelled';

export function stateAt(l: Lecture, now: number): LectureState {
  if (l.state === 'cancelled') return 'cancelled';
  const start = new Date(l.startsAt).getTime();
  const end = new Date(l.endsAt || new Date(start + (l.durationMin || 60) * 60e3)).getTime();
  if (now < start - SHOW_BEFORE) return 'upcoming';
  if (now <= end + SHOW_AFTER) return 'open';
  return 'ended';
}

export function allLectures(d: MyLectures | null): Lecture[] {
  if (!d) return [];
  const out: Lecture[] = [];
  for (const g of d.groups || []) {
    for (const l of g.lectures || []) {
      out.push({ ...l, groupName: g.nameAr, programTitle: g.program ? { ar: g.program.titleAr, en: g.program.titleEn } : undefined });
    }
  }
  return out.sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
}

// The lecture to show first: one that is open now, else the next one coming
export function nextLecture(list: Lecture[], now: number): Lecture | null {
  return list.find((l) => stateAt(l, now) === 'open') || list.find((l) => stateAt(l, now) === 'upcoming') || null;
}

export function countdown(to: string, now: number) {
  let s = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.ceil(s / 60);
  return { d, h, m };
}

// A recording of a past lecture: the link comes from the server when it is opened
export async function openRecording(lectureId: string, recordingId: string): Promise<{ url: string; passcode?: string }> {
  const r = await api<{ url: string; passcode?: string }>(`/api/v2/my/lectures/${lectureId}/recordings/${recordingId}`, { method: 'POST' });
  await Linking.openURL(r.url);
  return r;
}

export async function joinLecture(id: string): Promise<{ url: string; passcode?: string }> {
  const r = await api<{ url: string; passcode?: string }>(`/api/v2/my/lectures/${id}/join`, { method: 'POST' });
  // Opens the Zoom app when it is installed, otherwise the browser
  await Linking.openURL(r.url);
  return r;
}
