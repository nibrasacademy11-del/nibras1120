// Puts a lecture in the phone's own calendar: the calendar's page opens with everything written,
// and the person saves it there, so the app never reads their calendar
import { createEventInCalendarAsync } from 'expo-calendar/legacy';
export const canCalendar = true;
export async function toCalendar(e: { title: string; notes?: string; start: string | Date; end: string | Date }) {
  await createEventInCalendarAsync({ title: e.title, notes: e.notes, startDate: new Date(e.start), endDate: new Date(e.end), alarms: [{ relativeOffset: -60 }] } as any);
}
