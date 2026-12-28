// The trainee's home: the next lecture, the week, where they stopped, and what is asked of them
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SELLS } from '@/lib/shop';
import { Avatar } from './avatar';
import { Btn, Body, Clock, Cover, F1, Ib, N, ProgramRow, Row, Rw, Sec, Sq, Sqi, T, Tag, Tap, Toggle, useTheme } from '@/kit';
import { setLearn } from '@/lib/browse';
import { LEVELS, useCatalog } from '@/lib/catalog';
import { ago, date, dayKey, dayShort, firstName, money, near, parts, todayKey, moment, weekStart } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { stateAt } from '@/lib/lectures';
import { clock12, dues, nextSession, sessionsOf, useMyAlerts, useMyCertificates, useMyEnrollments, useMyFinance, useMyGroups, useMyLectures, useRemind, weekFrom, type Session } from '@/lib/mine';
import { useNow } from '@/lib/now';
import { useSession } from '@/lib/session';
import { PhotoCard } from './bits';

export function untilText(l: { startsAt: string; endsAt: string; durationMin: number; state?: string }, now: number, t: (a: string, b: string) => string, lang: 'ar' | 'en') {
  if (stateAt(l as any, now) === 'open') return t('الدخول مفتوح الآن', 'Open now');
  const m = Math.max(1, Math.ceil((+new Date(l.startsAt) - now) / 60e3));
  if (m < 60) return t(`بعد ${m} دقيقة`, `In ${m} min`);
  if (m < 24 * 60) return t(`بعد ${Math.floor(m / 60)} س ${m % 60 ? `${m % 60} د` : ''}`.trim(), `In ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
  return near(l.startsAt, lang);
}

function NextCard({ l, now }: { l: Session; now: number }) {
  const { t, lang } = useI18n();
  const [remind, setRemind] = useRemind();
  const open = stateAt(l, now) === 'open';
  return (
    <PhotoCard photo="board" pos="72% 26%" h={172}>
      <Tag k="gb" icon="radio" t={untilText(l, now, t, lang)} style={{ position: 'absolute', top: -38, start: 16 }} />
      <T v="h1" size={22} lh={33} c="#fff" lines={2}>{t(l.titleAr, l.titleEn || l.titleAr)}</T>
      <T v="sm" c="#ecd9cf" lines={2}>{[t(l.programAr, l.programEn), l.module ? t(l.module.titleAr, l.module.titleEn || l.module.titleAr) : ''].filter(Boolean).join(' · ')}</T>
      <T v="sm" f="b" c="#fff" style={{ marginTop: 12, marginBottom: 16 }}>{[near(l.startsAt, lang), clock12(l.startsAt, lang), t(`${l.durationMin} دقيقة`, `${l.durationMin} min`)].join(' · ')}</T>
      <Rw g={10}>
        <Btn k="g" icon="video" t={open ? t('ادخل المحاضرة', 'Join the lecture') : t('تفاصيل المحاضرة', 'Lecture details')} onPress={() => router.push(`/lecture/${l._id}` as any)} style={{ flex: 1 }} />
        <Ib n={remind ? 'bell-ring' : 'bell'} s={23} kind="w" box={54} on={remind} label={t('ذكّرني قبل المحاضرة', 'Remind me before lectures')} onPress={() => setRemind(!remind)} />
      </Rw>
    </PhotoCard>
  );
}

export function WeekStrip({ at, busy, onPick, start }: { at: string; busy: Set<string>; onPick: (day: string) => void; start: string }) {
  const { lang } = useI18n();
  const { c } = useTheme();
  return (
    <Rw px={20} style={{ marginTop: 22 }}>
      {weekFrom(start).map((k) => {
        const on = k === at, d = moment(k);
        return (
          <Tap key={k} onPress={() => onPick(k)} accessibilityLabel={date(d, lang, { day: true })} accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: 'center', gap: 3, paddingTop: 9, paddingBottom: 10, borderRadius: 14, backgroundColor: on ? c.br : 'transparent' }}>
            <T f="s" size={12} lh={17.5} c={on ? '#ecd9cf' : 'ink3'} lines={1}>{dayShort(d, lang)}</T>
            <N size={17} c={on ? '#fff' : 'ink'}>{parts(d).d}</N>
            <View style={{ width: 7, height: 7, backgroundColor: busy.has(k) ? c.gold : 'transparent' }} />
          </Tap>
        );
      })}
    </Rw>
  );
}

export function HomeTrainee() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const { me } = useSession();
  const now = useNow();
  const lectures = useMyLectures(), enr = useMyEnrollments(), fin = useMyFinance(), groups = useMyGroups(), alerts = useMyAlerts(), certs = useMyCertificates();
  const { all, get } = useCatalog();
  const sessions = useMemo(() => sessionsOf(lectures.data), [lectures.data]);
  const next = nextSession(sessions, now);
  const busy = useMemo(() => new Set(sessions.filter((x) => x.state !== 'cancelled').map((x) => dayKey(x.startsAt))), [sessions]);
  const items = enr.data?.items || [];
  const at = items.find((e) => !e.progress?.complete && !['cancelled', 'withdrawn', 'completed'].includes(e.status)) || items[0];
  const prog = at ? get(at.program) : null;
  const quizzes = (lectures.data?.programs || []).flatMap((p) => p.modules.filter((m) => m.quiz && m.quiz.questions > 0 && m.quiz.best === null && m.entered > 0).map((m) => ({ p, m }))).slice(0, 2);
  const owed = dues(fin.data).filter((x) => x.at).slice(0, 2);
  const group = groups.data?.items.find((g) => g.unread) || groups.data?.items[0];
  const own = new Set(items.map((e) => e.program));
  const step = prog ? all.find((p) => p.key === prog.key && !own.has(p.id) && LEVELS.indexOf(p.level) > LEVELS.indexOf(prog.level)) || all.find((p) => p.key === prog.key && !own.has(p.id)) : null;
  const h = new Date(now).getHours();
  const total = at?.path?.lectures.total || at?.progress.target || 0, done = at?.path?.lectures.total ? at.path.lectures.entered : at?.progress.done || 0;
  const refresh = () => { lectures.refresh(); enr.refresh(); fin.refresh(); groups.refresh(); alerts.refresh(); certs.refresh(); };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock />
      <Body refresh={{ refreshing: lectures.refreshing, refresh }}>
        <Rw g={12} px={20} style={{ paddingTop: top + 4 }}>
          <Tap onPress={() => router.navigate('/me' as any)} accessibilityLabel={t('حسابي', 'My account')}><Avatar name={me?.user.name} s={48} /></Tap>
          <F1><T v="xs" f="s" c="ink3">{h < 12 ? t('صباح الخير', 'Good morning') : t('مساء الخير', 'Good evening')}</T><T v="h2" lh={29} lines={1}>{firstName(me?.user.name)}</T></F1>
          <Ib n="search" kind="f" label={t('بحث', 'Search')} onPress={() => router.push('/search' as any)} />
          <Ib n="bell" kind="f" badge={alerts.data?.unread} label={t('الإشعارات', 'Alerts')} onPress={() => router.push('/notes' as any)} />
        </Rw>
        <View style={{ paddingHorizontal: 20, marginTop: 20 }}>
          {next ? <NextCard l={next} now={now} /> : (
            <PhotoCard photo="board" pos="72% 26%" h={150}>
              <T v="h2" c="#fff">{t('لا توجد محاضرة قادمة الآن', 'No lecture is coming up')}</T>
              <T v="sm" c="#ecd9cf" style={{ marginTop: 2 }}>{t('عند إضافة موعد جديد يظهر هنا، ويصلك تذكير قبله.', 'When a new time is added it shows here, and you are reminded before it.')}</T>
            </PhotoCard>
          )}
        </View>
        <WeekStrip start={weekStart(todayKey())} at={todayKey()} busy={busy} onPick={(d) => { setLearn({ tab: 'week', day: d }); router.navigate('/learn' as any); }} />

        {at ? (
          <>
            <Sec t={t('أكمل من حيث توقفت', 'Continue where you stopped')} />
            <View style={{ paddingHorizontal: 20 }}>
              <Tap onPress={() => router.push(`/course/${at._id}` as any)} style={{ padding: 16, borderRadius: 18, backgroundColor: c.fld }}>
                <Rw g={14}>
                  <Cover p={prog || { level: 'course', key: 'professional', image: '' }} size={64} />
                  <F1><T v="h3" lines={2}>{prog?.name || t(at.programTitleAr, at.programTitleEn || at.programTitleAr)}</T><T v="sm" c="ink3" lines={1}>{at.cohort ? t(at.cohort.nameAr, at.cohort.nameEn || at.cohort.nameAr) : at.enrollmentNo}</T></F1>
                  <Sqi n="play" k="br" s={20} />
                </Rw>
                {total ? <Rw g={12} style={{ marginTop: 14 }}><F1><Sq n={total} done={done} big /></F1><N size={13}>{`${done}/${total}`}</N></Rw> : null}
              </Tap>
            </View>
          </>
        ) : null}

        {quizzes.length || (SELLS && owed.length) ? (
          <>
            <Sec t={t('مطلوب منك', 'Asked of you')} />
            <View style={{ paddingHorizontal: 20 }}>
              {quizzes.map(({ p, m }) => <Row key={m.module} icon="clipboard-check" k="go" t={t(`اختبار: ${m.titleAr}`, `Quiz: ${m.titleEn || m.titleAr}`)} s={t(p.titleAr, p.titleEn || p.titleAr)} onPress={() => router.push(`/quiz/${m.module}` as any)} />)}
              {(SELLS ? owed : []).map((x) => <Row key={x.id} icon="credit-card" k={x.late ? 'bad' : ''} t={`${x.no ? t(`القسط ${x.no}`, `Instalment ${x.no}`) : t('المتبقي', 'Remaining')} ${money(x.amount, x.currency, lang)}`} s={x.at ? (x.late ? t(`كان مستحقاً ${date(x.at, lang)}`, `Was due ${date(x.at, lang)}`) : t(`مستحق ${date(x.at, lang)}`, `Due ${date(x.at, lang)}`)) : x.name} onPress={() => router.push('/orders' as any)} />)}
            </View>
          </>
        ) : null}

        {group ? (
          <>
            <Sec t={t('مجموعتك', 'Your group')} more={t('المحادثات', 'Chats')} onMore={() => router.navigate('/groups' as any)} />
            <View style={{ paddingHorizontal: 20 }}>
              <Row icon="messages-square" t={t(group.nameAr, group.nameEn || group.nameAr)} s={group.last ? `${group.last.mine ? t('أنت', 'You') : group.last.name}: ${group.last.text}` : t('ابدأ المحادثة مع مجموعتك', 'Start talking to your group')} slines={1} end={group.unread ? <Tag k="gb" t={String(group.unread)} /> : group.last ? <T v="xs" c="ink3">{ago(group.last.at, lang)}</T> : undefined} onPress={() => router.push(`/chat/${group._id}` as any)} />
            </View>
          </>
        ) : null}

        {step ? <><Sec t={t('خطوتك التالية', 'Your next step')} /><View style={{ paddingHorizontal: 20 }}><ProgramRow p={step} /></View></> : null}
      </Body>
    </View>
  );
}
export function RemindRow() {
  const { t } = useI18n();
  const [on, set] = useRemind();
  return <Toggle icon={on ? 'bell-ring' : 'bell'} t={t('ذكّرني قبل الموعد', 'Remind me before')} s={t('إشعار قبل كل محاضرة بساعة، وقبلها بعشر دقائق', 'An alert an hour before each lecture, and ten minutes before')} on={on} onChange={set} />;
}
