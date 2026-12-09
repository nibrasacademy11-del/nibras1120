// Arabic first (right to left) and English. The direction is set on the root view, so switching
// the language never needs the app to restart (the native RTL switch is off in app.json).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getItem, setItem } from './storage';

export type Lang = 'ar' | 'en';

const ar = {
  appName: 'نبراس',
  academy: 'أكاديمية نبراس',
  tagline: 'نبني الكفاءات… ونصنع أثرًا يمتد إلى المستقبل',
  signInTitle: 'تسجيل الدخول',
  signInHint: 'ادخل بنفس الإيميل وكلمة السر بتوعك على موقع نبراس.',
  email: 'الإيميل',
  password: 'كلمة السر',
  signIn: 'دخول',
  signingIn: 'بندخّلك…',
  forgot: 'نسيت كلمة السر؟',
  noAccount: 'لسه ما عندكش حساب؟',
  register: 'سجّل على الموقع',
  fillBoth: 'اكتب الإيميل وكلمة السر.',
  // tabs
  home: 'الرئيسية',
  lectures: 'محاضراتي',
  certificates: 'شهاداتي',
  account: 'حسابي',
  today: 'اليوم',
  customers: 'العملاء',
  tasks: 'المتابعات',
  // customer home
  hello: 'أهلًا',
  nextLecture: 'المحاضرة الجاية',
  noLecture: 'مفيش محاضرات جاية دلوقتي.',
  startsIn: 'تبدأ بعد',
  days: 'يوم',
  hours: 'ساعة',
  minutes: 'دقيقة',
  liveNow: 'شغالة دلوقتي',
  join: 'ادخل المحاضرة',
  joining: 'بنفتح Zoom…',
  noLink: 'لينك المحاضرة هيظهر قبل ميعادها.',
  passcode: 'رمز الدخول',
  myPrograms: 'برامجي',
  progress: 'التقدّم',
  noPrograms: 'لسه مش مشترك في برامج.',
  upcoming: 'الجاية',
  past: 'اللي فاتت',
  cancelled: 'اتلغت',
  ended: 'خلصت',
  minutesShort: 'دقيقة',
  // certificates
  certNo: 'رقم الشهادة',
  issued: 'تاريخ الإصدار',
  noCerts: 'شهاداتك هتظهر هنا أول ما تصدر.',
  verify: 'تحقق',
  share: 'شارك',
  moduleCert: 'شهادة محور',
  programCert: 'شهادة إتمام البرنامج',
  cert: 'شهادة',
  shareText: 'شهادتي من أكاديمية نبراس، وتقدر تتحقق منها هنا:',
  // account
  language: 'اللغة',
  arabic: 'العربية',
  english: 'English',
  support: 'الدعم',
  whatsappUs: 'كلّمنا على واتساب',
  emailUs: 'ابعتلنا إيميل',
  website: 'موقع نبراس',
  signOut: 'تسجيل الخروج',
  role: 'نوع الحساب',
  version: 'الإصدار',
  deleteAccount: 'طلب حذف الحساب',
  deleteHint: 'هنبعت طلبك لفريق نبراس، وهيتواصلوا معاك لتأكيد الحذف.',
  // staff
  myCustomers: 'عملائي',
  overdue: 'متأخرة',
  dueToday: 'النهارده',
  noContact7: 'من غير تواصل 7 أيام',
  accessPending: 'طلبات وصول',
  academyNumbers: 'أرقام الأكاديمية',
  totalCustomers: 'كل العملاء',
  newThisMonth: 'جداد الشهر ده',
  unassigned: 'من غير موظف',
  conversion: 'نسبة التحويل',
  search: 'ابحث بالاسم أو الرقم أو التليفون',
  noCustomers: 'مفيش عملاء.',
  noTasks: 'مفيش متابعات مفتوحة. شغل حلو!',
  due: 'الميعاد',
  call: 'اتصال',
  whatsapp: 'واتساب',
  status_lead: 'عميل محتمل',
  status_interested: 'مهتم',
  status_customer: 'عميل',
  status_lost: 'خسرناه',
  status_merged: 'مدموج',
  // states
  loading: 'بنحمّل…',
  retry: 'حاول تاني',
  offline: 'مفيش اتصال بالإنترنت.',
  comingSoon: 'قريبًا في التطبيق',
};

type Dict = typeof ar;

const en: Dict = {
  appName: 'Nibras',
  academy: 'Nibras Academy',
  tagline: 'Building skills… making an impact that lasts',
  signInTitle: 'Sign in',
  signInHint: 'Use the same email and password as on the Nibras website.',
  email: 'Email',
  password: 'Password',
  signIn: 'Sign in',
  signingIn: 'Signing you in…',
  forgot: 'Forgot your password?',
  noAccount: "Don't have an account yet?",
  register: 'Sign up on the website',
  fillBoth: 'Enter your email and password.',
  home: 'Home',
  lectures: 'Lectures',
  certificates: 'Certificates',
  account: 'Account',
  today: 'Today',
  customers: 'Customers',
  tasks: 'Follow-ups',
  hello: 'Hello',
  nextLecture: 'Next lecture',
  noLecture: 'No upcoming lectures right now.',
  startsIn: 'Starts in',
  days: 'd',
  hours: 'h',
  minutes: 'min',
  liveNow: 'Live now',
  join: 'Join the lecture',
  joining: 'Opening Zoom…',
  noLink: 'The lecture link appears before it starts.',
  passcode: 'Passcode',
  myPrograms: 'My programs',
  progress: 'Progress',
  noPrograms: 'You are not enrolled in a program yet.',
  upcoming: 'Upcoming',
  past: 'Past',
  cancelled: 'Cancelled',
  ended: 'Ended',
  minutesShort: 'min',
  certNo: 'Certificate no.',
  issued: 'Issued',
  noCerts: 'Your certificates appear here when they are issued.',
  verify: 'Verify',
  share: 'Share',
  moduleCert: 'Module certificate',
  programCert: 'Program certificate',
  cert: 'Certificate',
  shareText: 'My certificate from Nibras Academy. Verify it here:',
  language: 'Language',
  arabic: 'العربية',
  english: 'English',
  support: 'Support',
  whatsappUs: 'WhatsApp us',
  emailUs: 'Email us',
  website: 'Nibras website',
  signOut: 'Sign out',
  role: 'Account type',
  version: 'Version',
  deleteAccount: 'Request account deletion',
  deleteHint: 'We will send your request to the Nibras team, who will contact you to confirm.',
  myCustomers: 'My customers',
  overdue: 'Overdue',
  dueToday: 'Today',
  noContact7: 'No contact in 7 days',
  accessPending: 'Access requests',
  academyNumbers: 'Academy numbers',
  totalCustomers: 'All customers',
  newThisMonth: 'New this month',
  unassigned: 'Unassigned',
  conversion: 'Conversion',
  search: 'Search by name, number or phone',
  noCustomers: 'No customers.',
  noTasks: 'No open follow-ups. Nice work!',
  due: 'Due',
  call: 'Call',
  whatsapp: 'WhatsApp',
  status_lead: 'Lead',
  status_interested: 'Interested',
  status_customer: 'Customer',
  status_lost: 'Lost',
  status_merged: 'Merged',
  loading: 'Loading…',
  retry: 'Try again',
  offline: 'No internet connection.',
  comingSoon: 'Coming soon in the app',
};

export type TKey = keyof Dict;

type Ctx = {
  lang: Lang;
  rtl: boolean;
  t: (k: TKey) => string;
  setLang: (l: Lang) => void;
  // text alignment for the start side, and a label picked from { ar, en } or titleAr/titleEn
  start: 'left' | 'right';
  pick: (ar?: string | null, en?: string | null) => string;
  fmtDate: (d: string | Date | null | undefined) => string;
  fmtDay: (d: string | Date | null | undefined) => string;
  fmtTime: (d: string | Date | null | undefined) => string;
};

const I18nContext = createContext<Ctx | null>(null);
const KEY = 'nibras_lang';

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('ar');
  useEffect(() => {
    getItem(KEY).then((v) => { if (v === 'en' || v === 'ar') setLangState(v); });
  }, []);
  const setLang = useCallback((l: Lang) => { setLangState(l); setItem(KEY, l); }, []);
  const value = useMemo<Ctx>(() => {
    const dict = lang === 'ar' ? ar : en;
    // Latin digits in both languages, like the website
    const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
    const fmt = (d: string | Date | null | undefined, o: Intl.DateTimeFormatOptions) => {
      if (!d) return '';
      const x = new Date(d);
      return Number.isNaN(x.getTime()) ? '' : x.toLocaleString(locale, o);
    };
    return {
      lang,
      rtl: lang === 'ar',
      t: (k) => dict[k] ?? String(k),
      setLang,
      start: lang === 'ar' ? 'right' : 'left',
      pick: (a, e) => (lang === 'en' ? e || a || '' : a || e || ''),
      fmtDate: (d) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }),
      fmtDay: (d) => fmt(d, { day: 'numeric', month: 'long', year: 'numeric' }),
      fmtTime: (d) => fmt(d, { hour: 'numeric', minute: '2-digit' }),
    };
  }, [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const c = useContext(I18nContext);
  if (!c) throw new Error('useI18n outside I18nProvider');
  return c;
}
