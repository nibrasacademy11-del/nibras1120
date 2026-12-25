// The programs, exactly as the website lists them. The last list is kept on the phone, so the
// app opens with the programs in place and refreshes them quietly.
import { useEffect, useMemo } from 'react';
import type { PhotoName } from '@/kit/photos';
import { norm } from './format';
import type { Lang } from './i18n';
import { useI18n } from './i18n';
import { readText, writeText } from './kv';
import { keep, peek, useQuery } from './query';

export type Level = 'course' | 'diploma' | 'master' | 'phd';
export const LEVELS: readonly Level[] = ['course', 'diploma', 'master', 'phd'];
type Two = { ar: string; en: string };
export const LV: Record<Level, { pos: string; pic: PhotoName; one: Two; many: Two; all: Two; goal: Two; tag: Two; dur: Two; cert: Two; u: readonly [string, string, string, string]; en: [string, string] }> = {
  course: { pos: '58% 40%', pic: 'office', one: { ar: 'دورة تدريبية', en: 'Course' }, many: { ar: 'الدورات', en: 'Courses' }, all: { ar: 'الدورات التدريبية', en: 'Training courses' }, goal: { ar: 'أطوّر مهارة محددة', en: 'Build one skill' }, tag: { ar: 'مهارة جديدة اليوم... فرصة أكبر غداً', en: 'A new skill today, a bigger chance tomorrow' }, dur: { ar: 'شهر واحد', en: 'One month' }, cert: { ar: 'شهادة دورة مهنية', en: 'Professional course certificate' }, u: ['دورة واحدة', 'دورتان', 'دورات', 'دورة'], en: ['course', 'courses'] },
  diploma: { pos: '78% 30%', pic: 'class', one: { ar: 'دبلوم مهني', en: 'Diploma' }, many: { ar: 'الدبلومات', en: 'Diplomas' }, all: { ar: 'الدبلومات المهنية', en: 'Professional diplomas' }, goal: { ar: 'أتخصص في مجال', en: 'Specialise in a field' }, tag: { ar: 'تخصص أعمق... وخبرة أكثر', en: 'Go deeper, gain more' }, dur: { ar: 'شهر واحد', en: 'One month' }, cert: { ar: 'شهادة دبلوم مهني', en: 'Professional diploma certificate' }, u: ['دبلوم واحد', 'دبلومان', 'دبلومات', 'دبلوماً'], en: ['diploma', 'diplomas'] },
  master: { pos: '46% 30%', pic: 'desk', one: { ar: 'ماجستير مهني', en: "Master's" }, many: { ar: 'الماجستير', en: "Master's" }, all: { ar: 'الماجستير المهني', en: "Professional master's" }, goal: { ar: 'أتقدّم في وظيفتي', en: 'Move up in my job' }, tag: { ar: 'ارتقِ بخبرتك... ووسّع آفاقك', en: 'Raise your experience, widen your horizon' }, dur: { ar: '6 أشهر', en: '6 months' }, cert: { ar: 'شهادة ماجستير مهني', en: "Professional master's certificate" }, u: ['برنامج واحد', 'برنامجان', 'برامج', 'برنامجاً'], en: ['program', 'programs'] },
  phd: { pos: '70% 30%', pic: 'board', one: { ar: 'دكتوراه مهنية', en: 'Doctorate' }, many: { ar: 'الدكتوراه', en: 'Doctorates' }, all: { ar: 'الدكتوراه المهنية', en: 'Professional doctorates' }, goal: { ar: 'أصل إلى مستوى قيادي', en: 'Reach a leading position' }, tag: { ar: 'للمهنيين والخبراء والقيادات', en: 'For experts and leaders' }, dur: { ar: 'سنة واحدة', en: 'One year' }, cert: { ar: 'شهادة دكتوراه مهنية', en: 'Professional doctorate certificate' }, u: ['برنامج واحد', 'برنامجان', 'برامج', 'برنامجاً'], en: ['program', 'programs'] },
};
export const SPEC: Record<string, Two> = {
  business: { ar: 'إدارة الأعمال', en: 'Business' }, leadership: { ar: 'القيادة والإدارة', en: 'Leadership' }, strategy: { ar: 'التخطيط الاستراتيجي', en: 'Strategy' }, projects: { ar: 'إدارة المشاريع', en: 'Projects' },
  hr: { ar: 'الموارد البشرية', en: 'Human resources' }, finance: { ar: 'المالية والمحاسبة', en: 'Finance' }, marketing: { ar: 'التسويق والمبيعات', en: 'Marketing' }, customer: { ar: 'خدمة وتجربة العملاء', en: 'Customer care' },
  risk: { ar: 'إدارة المخاطر', en: 'Risk' }, governance: { ar: 'الحوكمة المؤسسية', en: 'Governance' }, quality: { ar: 'الجودة والتحسين المستمر', en: 'Quality' }, health: { ar: 'الإدارة الصحية والمستشفيات', en: 'Healthcare' },
  safety: { ar: 'السلامة والصحة المهنية', en: 'Health and safety' }, supply: { ar: 'سلاسل الإمداد واللوجستيات', en: 'Supply chains' }, hospitality: { ar: 'الفنادق والضيافة', en: 'Hospitality' }, pr: { ar: 'العلاقات العامة والإعلام', en: 'Public relations' },
  data: { ar: 'تحليل البيانات', en: 'Data analysis' }, ai: { ar: 'الذكاء الاصطناعي', en: 'Artificial intelligence' }, cyber: { ar: 'الأمن السيبراني', en: 'Cybersecurity' }, digital: { ar: 'التحول الرقمي والتكنولوجيا', en: 'Digital transformation' }, professional: { ar: 'التطوير المهني', en: 'Professional skills' },
};

export type Program = {
  id: string; slug: string; level: Level; key: string;
  title: string; name: string;               // the full title, and the short one without "الماجستير المهني في"
  about: string; topics: string[]; who: string[]; outcomes: string[]; goals: string[];
  duration: string; delivery: string; cert: string; image: string;
  price: number; full: number; pdf: number; pdfFull: number; off: number; currency: string; priceNote: string; modules: number; featured: boolean;
  find: string;
};

const shortAr = (t: string) => t.replace(/^(الماجستير المهني|ماجستير مهني|الدكتوراه المهنية|دكتوراه مهنية|الدبلوم المهني|دبلوم مهني|دبلومة|دبلوم|دورة)\s+(في\s+)?/, '').trim();
const shortEn = (t: string) => t.replace(/^Professional (Master's|Doctorate|Diploma) in\s+/i, '').replace(/^(\S+(?: \S+)?) Course:\s*/i, '$1 – ').replace(/\s+Diploma$/i, '').trim();
const list = (ar: unknown, en: unknown, lang: Lang): string[] => { const a = Array.isArray(ar) ? ar : [], e = Array.isArray(en) ? en : []; return (lang === 'en' && e.length ? e : a).map((x) => String(x || '').trim()).filter(Boolean); };

// "6 أسابيع" in English, when the program was entered in Arabic only
const enTime = (v: any) => { const m = /^(\d+)\s*(يوم|أيام|أسبوع|أسابيع|شهر|شهور|أشهر|سنة|سنين|سنوات|ساعة|ساعات)$/.exec(String(v || '').trim()); if (!m) return ''; const w = /^(يوم|أيام)/.test(m[2]) ? 'day' : m[2].startsWith('أس') ? 'week' : /^(شه|أشه)/.test(m[2]) ? 'month' : m[2].startsWith('س') && !m[2].startsWith('سا') ? 'year' : 'hour'; return `${m[1]} ${w}${m[1] === '1' ? '' : 's'}`; };

export function toProgram(c: any, lang: Lang): Program {
  const level: Level = (LEVELS as readonly string[]).includes(c.type) ? c.type : 'course';
  const two = (ar: any, en: any) => String((lang === 'en' ? en || ar : ar || en) || '').trim();
  const title = two(c.titleAr || c.title, c.titleEn);
  const own = String(c.titleAr || c.title || '');
  return {
    id: String(c._id || c.id), slug: c.slug || String(c._id || c.id), level, key: c.specialtyKey && SPEC[c.specialtyKey] ? c.specialtyKey : 'professional',
    title, name: (lang === 'en' && c.titleEn ? shortEn(c.titleEn) : shortAr(own)) || title,
    about: two(c.descriptionAr || c.description, c.descriptionEn), topics: list(c.topicsAr, c.topicsEn, lang), who: list(c.audienceAr, c.audienceEn, lang), outcomes: list(c.outcomesAr, c.outcomesEn, lang), goals: list(c.objectivesAr, c.objectivesEn, lang),
    duration: two(c.duration, c.durationEn || enTime(c.duration)) || LV[level].dur[lang], delivery: two(c.deliveryMethod, c.deliveryMethodEn) || (lang === 'ar' ? 'عن بُعد (محاضرات مباشرة ومسجلة)' : 'Online (live and recorded)'), cert: two(c.certificateType, c.certificateTypeEn) || LV[level].cert[lang], image: c.image || '',
    price: Number(c.finalPrice ?? c.price ?? 0), full: Number(c.price ?? c.finalPrice ?? 0), pdf: level === 'course' ? Number(c.finalPdfPrice ?? c.pdfPrice ?? 0) : 0, pdfFull: Number(c.pdfPrice ?? 0), off: Number(c.discountPercent || 0), currency: c.currency || 'SAR', priceNote: two(c.priceNoteAr, c.priceNoteEn),
    modules: Number(c.modulesRequired || 0), featured: !!c.featured,
    find: norm([own, c.titleEn, c.specialty, SPEC[c.specialtyKey]?.ar, SPEC[c.specialtyKey]?.en, LV[level].one.ar, LV[level].all.ar, LV[level].one.en].filter(Boolean).join(' ')),
  };
}

const PATH = '/api/courses?limit=200';
let restored = false;
function restore() {
  if (restored) return;
  restored = true;
  if (peek(PATH)) return;
  const text = readText('programs');
  if (!text) return;
  try { const d = JSON.parse(text); if (Array.isArray(d?.courses) && d.courses.length) { keep(PATH, d); } } catch { /* asked from the server instead */ }
}

export function useCatalog() {
  restore();
  const { lang } = useI18n();
  const q = useQuery<{ courses: any[] }>(PATH, { fresh: 300 });
  const raw = q.data;
  useEffect(() => { if (raw?.courses?.length) writeText('programs', JSON.stringify({ courses: raw.courses })); }, [raw]);
  const all = useMemo(() => {
    const order = (p: Program) => LEVELS.indexOf(p.level);
    return (raw?.courses || []).filter((c) => c.status !== 'hidden' && c.status !== 'unavailable').map((c) => toProgram(c, lang)).sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name, lang));
  }, [raw, lang]);
  const byId = useMemo(() => { const m = new Map<string, Program>(); for (const p of all) { m.set(p.id, p); m.set(p.slug, p); } return m; }, [all]);
  return { ...q, all, byId, get: (id?: string | null) => (id ? byId.get(id) || null : null) };
}
export const specsOf = (all: Program[]) => { const n: Record<string, number> = {}; for (const p of all) n[p.key] = (n[p.key] || 0) + 1; return Object.keys(SPEC).filter((k) => n[k]).map((k) => ({ k, n: n[k] })).sort((a, b) => b.n - a.n); };
