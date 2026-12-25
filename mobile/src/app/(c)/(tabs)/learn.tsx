import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Btn, Chip, Cl, Clock, Cover, F1, Ib, Icon, N, Note, OX, Rise, Row, Rw, Seg, Sq, T, Tap, Void, toast, useTheme, Loading, type IconName } from '@/kit';
import { API_URL, errorText } from '@/lib/api';
import { seePrograms, setLearn, useLearn, type LearnTab } from '@/lib/browse';
import { useCatalog } from '@/lib/catalog';
import { addDays, date, dayKey, dayShort, ltr, monthName, moment, near, parts, time, todayKey, weekStart } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { stateAt } from '@/lib/lectures';
import { clock12, sessionsOf, useMyCertificates, useMyEnrollments, useMyGroups, useMyLectures, type Certificate, type Enrollment, type Session } from '@/lib/mine';
import { useNow } from '@/lib/now';
import { useSession } from '@/lib/session';
import { copy, share } from '@/lib/share';
import { openSignedIn } from '@/lib/web';
import { PhotoCard } from '@/screens/bits';
import { CertPaper } from '@/screens/cert-paper';
import { RemindRow, WeekStrip } from '@/screens/home-trainee';
import { Gate, STATUS, isDone } from '@/screens/learn-bits';
import { Qr } from '@/screens/qr';

export default function Learn() {
  const { t } = useI18n();
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const { me } = useSession();
  const { tab } = useLearn();
  const ask = useLocalSearchParams<{ tab?: string }>().tab;
  useEffect(() => { if (ask === 'mine' || ask === 'week' || ask === 'certs') { setLearn({ tab: ask }); router.setParams({ tab: undefined } as any); } }, [ask]);
  if (!me) return <Gate photo="office" pos="60% 40%" h={330} t={t('برامجك كلها في مكان واحد', 'All your programs in one place')} s={t('محاضراتك ومواعيدك وتقدّمك وشهاداتك، بعد تسجيل الدخول.', 'Your lectures, times, progress and certificates, after signing in.')} points={[['list-video', t('محاضراتك المباشرة والمسجلة', 'Your live and recorded lectures')], ['calendar-days', t('جدول أسبوعي وتذكير قبل كل موعد', 'A weekly plan, and a reminder before each time')], ['award', t('شهاداتك وأرقام التحقق منها', 'Your certificates and their numbers')]]} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top + 2 }}>
      <Clock />
      <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
        <View style={{ minHeight: 52, justifyContent: 'center' }}><T v="h1" accessibilityRole="header">{t('تعلّمي', 'My learning')}</T></View>
        <Seg<LearnTab> at={tab} onPick={(k) => setLearn({ tab: k })} items={[{ k: 'mine', t: t('برامجي', 'Programs') }, { k: 'week', t: t('الجدول', 'Schedule') }, { k: 'certs', t: t('الشهادات', 'Certificates') }]} />
      </View>
      {tab === 'mine' ? <Mine /> : tab === 'week' ? <Week /> : <Certs />}
    </View>
  );
}

const progressOf = (e: Enrollment): [number, number] => (e.path?.lectures.total ? [e.path.lectures.entered, e.path.lectures.total] : [e.progress.done, e.progress.target || e.progress.total]);
function Mine() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const q = useMyEnrollments(), groups = useMyGroups(), { get } = useCatalog();
  const { done } = useLearn();
  const all = q.data?.items || [], running = all.filter((e) => !isDone(e.status)), ended = all.filter((e) => isDone(e.status));
  const list = done ? ended : running;
  if (!q.data) return <Loading />;
  if (!all.length) return <Body refresh={{ refreshing: q.refreshing, refresh: q.refresh }}><Void icon="book-open" t={t('لا توجد برامج بعد', 'No programs yet')} s={t('بعد تأكيد تسجيلك يظهر برنامجك ومحاضراتك هنا.', 'After your registration is confirmed, your program and lectures show here.')}><Btn t={t('تصفّح البرامج', 'Browse the programs')} onPress={() => seePrograms()} /></Void></Body>;
  return (
    <Body px={20} refresh={{ refreshing: q.refreshing, refresh: q.refresh }}>
      <Rw g={8} style={{ marginTop: 6, marginBottom: 16 }}><Chip t={t('الجارية', 'Running')} n={running.length} on={!done} onPress={() => setLearn({ done: false })} /><Chip t={t('المكتملة', 'Completed')} n={ended.length} on={done} onPress={() => setLearn({ done: true })} /></Rw>
      <Cl g={16}>
        {list.map((e, i) => {
          const p = get(e.program), name = p?.name || t(e.programTitleAr, e.programTitleEn || e.programTitleAr), [a, b] = progressOf(e), group = groups.data?.items.find((g) => g._id === e.cohort?._id);
          const open = () => router.push(`/course/${e._id}` as any);
          if (i) return (
            <Tap key={e._id} onPress={open} style={{ padding: 16, borderRadius: 18, backgroundColor: c.fld }}>
              <Rw g={14}><Cover p={p || { level: 'course', key: 'professional', image: '' }} size={60} /><F1><T v="h3" lines={2}>{name}</T><T v="sm" c="ink3">{STATUS[e.status]?.[lang]}</T></F1><Icon n="chevron-left" s={21} c="ink" /></Rw>
              {b ? <Rw g={12} style={{ marginTop: 14 }}><F1><Sq n={b} done={a} big /></F1><N size={14}>{`${a}/${b}`}</N></Rw> : null}
            </Tap>
          );
          const gold = done, fg = gold ? '#2c030a' : '#fff';
          return (
            <PhotoCard key={e._id} photo={gold ? 'team' : 'desk'} pos={gold ? '50% 30%' : '50% 24%'} h={gold ? 150 : 162} bg={gold ? '#c8973e' : OX}>
              <T v="sm" f="b" c={gold ? '#2c030a' : '#eac784'} lines={1}>{[STATUS[e.status]?.[lang], e.cohort ? t(e.cohort.nameAr, (e.cohort as any).nameEn || e.cohort.nameAr) : ''].filter(Boolean).join(' · ')}</T>
              <T v="h2" c={fg} lines={2}>{name}</T>
              {b ? <Rw g={12} style={{ marginTop: 12, marginBottom: 16 }}><F1><Sq n={b} done={a} big light={!gold} /></F1><N size={14} c={fg}>{`${a}/${b}`}</N></Rw> : <View style={{ height: 14 }} />}
              <Rw g={10}>
                <Btn k={gold ? 'p' : 'g'} icon={gold ? 'award' : 'play'} t={gold ? t('افتح الشهادة', 'Open the certificate') : t('أكمل المحاضرات', 'Continue the lectures')} onPress={gold ? () => setLearn({ tab: 'certs' }) : open} style={{ flex: 1 }} />
                {group ? <Ib n="messages-square" kind="w" box={54} badge={group.unread} label={t('مجموعة البرنامج', 'The program’s group')} onPress={() => router.push(`/chat/${group._id}` as any)} /> : null}
              </Rw>
            </PhotoCard>
          );
        })}
        {!list.length ? <T c="ink2" center style={{ paddingVertical: 24 }}>{done ? t('لم تكمل برنامجاً بعد، وتقدّمك محفوظ أولاً بأول.', 'No program completed yet; your progress is kept as you go.') : t('لا توجد برامج جارية الآن.', 'No program is running now.')}</T> : null}
        <Btn k="s" icon="plus" t={t('أضف برنامجاً جديداً', 'Add a new program')} onPress={() => seePrograms()} />
      </Cl>
    </Body>
  );
}

function EventCard({ l, now }: { l: Session; now: number }) {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const st = stateAt(l, now), on = st === 'open' || st === 'upcoming', off = st === 'cancelled';
  const [ic, word]: [IconName, string] = off ? ['x', t('أُلغيت', 'Cancelled')] : st === 'open' ? ['radio', t('مفتوحة الآن', 'Open now')] : on ? ['video', t('محاضرة مباشرة', 'Live lecture')] : l.recordings.length ? ['play', t('شاهد التسجيل', 'Watch the recording')] : ['check', t('انتهت', 'Ended')];
  return (
    <Rw g={12} style={{ alignItems: 'flex-start', marginBottom: 12 }}>
      <View style={{ width: 58, paddingTop: 14 }}><T f="d" size={15.5} lh={22}>{ltr(time(l.startsAt, lang).split(' ')[0])}</T><T f="b" size={13} lh={18} c="ink3">{time(l.startsAt, lang, true).split(' ').slice(1).join(' ')}</T></View>
      <Tap onPress={() => router.push(`/lecture/${l._id}` as any)} style={{ flex: 1, padding: 15, borderRadius: 18, backgroundColor: on ? OX : c.fld }}>
        <Rw g={8} style={{ marginBottom: 3 }}><Icon n={ic} s={17} c={on ? '#eac784' : 'gk'} /><T v="xs" f="b" c={on ? '#eac784' : 'gk'}>{word}</T></Rw>
        <T v="h3" c={on ? '#fff' : 'ink'} style={off ? { textDecorationLine: 'line-through' } : undefined}>{t(l.titleAr, l.titleEn || l.titleAr)}</T>
        <T size={13.5} lh={21.5} c={on ? '#ecd9cf' : 'ink3'}>{off && l.cancelReason ? l.cancelReason : [t(l.programAr, l.programEn), t(`${l.durationMin} دقيقة`, `${l.durationMin} min`)].join(' · ')}</T>
      </Tap>
    </Rw>
  );
}
function Week() {
  const { t, lang } = useI18n();
  const now = useNow();
  const q = useMyLectures();
  const learn = useLearn();
  const sessions = useMemo(() => sessionsOf(q.data), [q.data]);
  const busy = useMemo(() => new Set(sessions.map((x) => dayKey(x.startsAt))), [sessions]);
  const day = learn.day || todayKey(), start = weekStart(day), end = addDays(start, 6);
  const today = sessions.filter((x) => dayKey(x.startsAt) === day), rest = sessions.filter((x) => { const k = dayKey(x.startsAt); return k >= start && k <= end && k !== day; });
  const later = sessions.find((x) => dayKey(x.startsAt) > end && x.state !== 'cancelled');
  const go = (n: number) => setLearn({ day: addDays(start, n * 7) });
  const m = parts(moment(day));
  return (
    <Body refresh={{ refreshing: q.refreshing, refresh: q.refresh }}>
      <Rw px={20} style={{ justifyContent: 'space-between', marginTop: 2, marginBottom: -12 }}>
        <View><T v="h3">{monthName(m.m, lang)} {m.y}</T><T v="xs" f="s" c="ink3">{t('بتوقيت مكة المكرمة', 'Makkah time')}</T></View>
        <Rw g={4}><Ib n="chevron-right" kind="f" label={t('الأسبوع السابق', 'Last week')} onPress={() => go(-1)} /><Ib n="chevron-left" kind="f" label={t('الأسبوع التالي', 'Next week')} onPress={() => go(1)} /></Rw>
      </Rw>
      <WeekStrip start={start} at={day} busy={busy} onPick={(d) => setLearn({ day: d })} />
      <View style={{ paddingHorizontal: 20, paddingTop: 20 }}>
        {!q.data && q.loading ? <Loading /> : today.length ? today.map((l) => <EventCard key={l._id} l={l} now={now} />) : (
          <View style={{ alignItems: 'center', paddingVertical: 20 }}>
            <Rise w={96} a="#c8973e" b="#c8973e" />
            <T v="h3" style={{ marginTop: 14 }}>{t('لا مواعيد في هذا اليوم', 'Nothing on this day')}</T>
            <T v="sm" c="ink2" center>{later ? t(`أقرب موعد ${near(later.startsAt, 'ar')}، ${clock12(later.startsAt, 'ar')}.`, `The next one is ${near(later.startsAt, 'en')}, ${clock12(later.startsAt, 'en')}.`) : t('عند إضافة موعد يظهر هنا، ويصلك تنبيه.', 'A new time shows here, and you are alerted.')}</T>
          </View>
        )}
        {rest.length ? (
          <>
            <T v="h2" style={{ marginTop: 26, marginBottom: 4 }}>{t('بقية الأسبوع', 'The rest of the week')}</T>
            {rest.map((l) => <Row key={l._id} onPress={() => router.push(`/lecture/${l._id}` as any)} lead={<View style={{ width: 44, alignItems: 'center' }}><N size={20}>{parts(l.startsAt).d}</N><T f="s" size={12.5} lh={17} c="ink3">{dayShort(l.startsAt, lang)}</T></View>} t={t(l.titleAr, l.titleEn || l.titleAr)} s={`${clock12(l.startsAt, lang)}${l.state === 'cancelled' ? t(' · أُلغيت', ' · Cancelled') : ''}`} />)}
          </>
        ) : null}
        <RemindRow />
      </View>
    </Body>
  );
}

function Certs() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const q = useMyCertificates(), enr = useMyEnrollments(), { get } = useCatalog();
  const [at, setAt] = useState(0);
  const [flip, setFlip] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = (q.data?.items || []).filter((x) => x.status !== 'Revoked' && x.status !== 'Cancelled'), x: Certificate | undefined = list[Math.min(at, list.length - 1)];
  const way = (enr.data?.items || []).filter((e) => !['completed', 'cancelled', 'withdrawn'].includes(e.status));
  if (!q.data) return <Loading />;
  const link = x ? `${API_URL}/pages/${lang}/verify.html?code=${encodeURIComponent(x.cert_num)}` : '';
  const title = (z: Certificate) => (z.moduleName ? t(z.moduleName, z.moduleNameEn || z.moduleName) : t(z.program_name, z.programNameEn || z.program_name));
  const save = async () => { if (!x) return; setBusy(true); try { await openSignedIn(`/pages/${lang}/certificate.html?id=${encodeURIComponent(x._id)}`); } catch (e) { toast(errorText(e, lang), true); } setBusy(false); };
  return (
    <Body refresh={{ refreshing: q.refreshing, refresh: () => { q.refresh(); enr.refresh(); } }}>
      {x ? (
        <>
          <View style={{ backgroundColor: OX, marginTop: 4, paddingVertical: 24 }}>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEnabled={list.length > 1} onMomentumScrollEnd={(e) => { const i = Math.round(Math.abs(e.nativeEvent.contentOffset.x) / width); setAt(Math.min(i, list.length - 1)); setFlip(false); }}>
              {list.map((z, i) => (
                <View key={z._id} style={{ width, alignItems: 'center' }}>
                  {flip && i === at ? (
                    <View style={{ width: 214, height: 303, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#fff' }}><Qr text={link} /><T f="d" size={16} c="#2c030a">{t('امسح للتحقق', 'Scan to check')}</T><N size={14} c="#2c030a">{z.cert_num}</N></View>
                  ) : <CertPaper w={214} name={z.nameEn || z.trainee_name} program={z.moduleNameEn || z.programNameEn || z.moduleName || z.program_name} />}
                </View>
              ))}
            </ScrollView>
            {list.length > 1 ? <Rw g={6} style={{ justifyContent: 'center', marginTop: 16 }}>{list.map((z, i) => <View key={z._id} style={{ width: 9, height: 9, backgroundColor: i === at ? '#eac784' : 'rgba(255,255,255,.28)' }} />)}</Rw> : null}
          </View>
          <View style={{ paddingHorizontal: 20 }}>
            <Rw g={12} style={{ marginTop: 18 }}><F1><T v="h2" lines={2}>{title(x)}</T><T v="sm" c="ink3">{x.issue_date ? t(`صدرت ${date(x.issue_date, 'ar', { year: true })} · `, `Issued ${date(x.issue_date, 'en', { year: true })} · `) : ''}{ltr(x.cert_num)}</T></F1><Ib n="copy" s={20} kind="f" label={t('نسخ رقم الشهادة', 'Copy the number')} onPress={() => copy(x.cert_num, t('نُسخ رقم الشهادة', 'Number copied'))} /></Rw>
            <Rw g={8} style={{ marginTop: 18 }}>
              {([['download', t('تحميل', 'Download'), save], ['share-2', t('مشاركة', 'Share'), () => share(`${title(x)}\n${link}`)], [flip ? 'award' : 'grid', flip ? t('الشهادة', 'Certificate') : t('رمز QR', 'QR code'), () => setFlip(!flip)], ['shield-check', t('تحقّق', 'Check'), () => router.push(`/verify?code=${encodeURIComponent(x.cert_num)}` as any)]] as [IconName, string, () => void][]).map(([ic, w, f]) => (
                <Tap key={w} onPress={f} disabled={busy} style={{ flex: 1, alignItems: 'center', gap: 7 }}><View style={{ width: 56, height: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fld }}><Icon n={ic} s={22} c="brt" /></View><T f="b" size={13.5} lh={20}>{w}</T></Tap>
              ))}
            </Rw>
          </View>
        </>
      ) : (
        <View style={{ alignItems: 'center', paddingVertical: 30, paddingHorizontal: 34 }}>
          <CertPaper name={t('اسمك هنا', 'Your name here')} program="Professional Program" w={170} sample />
          <T v="h2" style={{ marginTop: 22 }}>{t('شهادتك القادمة تظهر هنا', 'Your next certificate shows here')}</T>
          <T c="ink2" center style={{ marginTop: 4 }}>{t('مع رقم التحقق ورمز يمسحه صاحب العمل.', 'With its number, and a code an employer can scan.')}</T>
        </View>
      )}
      <View style={{ paddingHorizontal: 20 }}>
        {way.length ? <T v="h2" style={{ marginTop: 28, marginBottom: 14 }}>{t('في الطريق', 'On the way')}</T> : null}
        {way.map((e) => { const p = get(e.program), [a, b] = progressOf(e); return <Rw key={e._id} g={14} style={{ marginBottom: 18 }}><Cover p={p || { level: 'course', key: 'professional', image: '' }} size={60} /><F1><T v="h3" lines={1}>{p?.name || t(e.programTitleAr, e.programTitleEn || e.programTitleAr)}</T>{b ? <View style={{ marginTop: 7 }}><Sq n={b} done={a} big now={false} /></View> : null}</F1>{b ? <N size={15}>{`${Math.round((a / b) * 100)}%`}</N> : null}</Rw>; })}
        <Note style={{ marginTop: 8 }}>{t('تصدر الشهادة بعد إتمام متطلبات البرنامج وسداد الرسوم كاملة.', 'The certificate is issued after you finish the program and pay the full fee.')}</Note>
      </View>
    </Body>
  );
}
