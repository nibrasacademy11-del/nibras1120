// What the visitor is looking at in the programs list; other screens set it and open the list
import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import type { Level } from './catalog';

export type Sort = '' | 'up' | 'down' | 'az';
export type Browse = { level: Level | ''; spec: string; sort: Sort; compare: string[] | null };
let at: Browse = { level: '', spec: '', sort: '', compare: null };
const ears = new Set<() => void>();
const sub = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
export const setBrowse = (p: Partial<Browse>) => { at = { ...at, ...p }; ears.forEach((f) => f()); };
export const useBrowse = () => useSyncExternalStore(sub, () => at, () => at);
export const seePrograms = (p: Partial<Browse> = {}) => { setBrowse({ level: '', spec: '', sort: '', compare: null, ...p }); router.navigate('/programs' as any); };
// "What do you want from training?" answered on the home page: the suggestion starts from question two
let goal: Level | '' = '';
export const setGoal = (l: Level | '') => { goal = l; };
export const takeGoal = () => { const g = goal; goal = ''; return g; };
// Which part of "learning" is open, and which day of the week
export type LearnTab = 'mine' | 'week' | 'certs';
let learn: { tab: LearnTab; day: string; done: boolean } = { tab: 'mine', day: '', done: false };
const eyes = new Set<() => void>();
const watch = (f: () => void) => { eyes.add(f); return () => { eyes.delete(f); }; };
export const setLearn = (p: Partial<typeof learn>) => { learn = { ...learn, ...p }; eyes.forEach((f) => f()); };
export const useLearn = () => useSyncExternalStore(watch, () => learn, () => learn);
