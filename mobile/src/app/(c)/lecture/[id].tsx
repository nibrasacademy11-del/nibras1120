// One lecture: before it, the countdown and the door to Zoom; after it, the recordings, the files,
// the trainee's own notes and their rating
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Btn, Clock, Edge, Empty, F1, Field, Fly, Ib, Icon, List, Loading, N, Note, OX, PHOTO, Pic, Row, Rw, Shade, Stars, Switch, T, Tabs, Tag, toast, useFly, useTheme } from '@/kit';
import { api, errorText } from '@/lib/api';
import { canCalendar, toCalendar } from '@/lib/calendar';
import { near } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { joinLecture, openRecording, stateAt } from '@/lib/lectures';
import { clock12, sessionsOf, useMyLectures, useRemind, type Session } from '@/lib/mine';
import { useNow } from '@/lib/now';
import { touch } from '@/lib/query';
import { useLectureNote } from '@/lib/saved';
import { copy } from '@/lib/share';
import { openPublic } from '@/lib/web';

export default function LecturePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { c } = useTheme();
  const now = useNow(1000);
  const q = useMyLectures();
  const l = useMemo(() => sessionsOf(q.data).find((x) => x._id === id), [q.data, id]);
  if (!l) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.bg }}>{q.data ? <Empty icon="calendar-clock" t={t('لم نجد هذه المحاضرة في جدولك', 'This lecture is not on your schedule')} /> : <Loading />}<Fly solid /></View>;
  const st = stateAt(l, now);
  return st === 'open' || st === 'upcoming' ? <Before l={l} now={now} open={st === 'open'} /> : <After l={l} off={st === 'cancelled'} />;
}

function Before({ l, now, open }: { l: Session; now: number; open: boolean }) {
  const { t, lang } = useI18n();
  const bottom = useSafeAreaInsets().bottom;
  const [busy, setBusy] = useState(false);
  const [remind, setRemind] = useRemind();
  let s = Math.max(0, Math.floor((+new Date(l.startsAt) - now) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60);
  const cells: [number, string][] = d ? [[d, t('يوم', 'days')], [h, t('ساعة', 'hours')], [m, t('دقيقة', 'min')]] : [[h, t('ساعة', 'hours')], [m, t('دقيقة', 'min')], [s % 60, t('ثانية', 'sec')]];
  const join = async () => { setBusy(true); try { await joinLecture(l._id); touch('/api/v2/my/lectures'); } catch (e) { toast(errorText(e, lang), true); } setBusy(false); };
  const title = t(l.titleAr, l.titleEn || l.titleAr);
  return (
    <View style={{ flex: 1, backgroundColor: OX }}>
      <Clock light />
      <Body grow bottom={bottom + 18}>
        <Pic src={PHOTO.board} pos="69% 20%" style={{ width: '100%', height: 340 }} /><Shade />
        <View style={{ flex: 1, backgroundColor: OX, padding: 20 }}>
          <Edge />
          <T v="sm" f="b" c="#eac784">{l.module ? t(l.module.titleAr, l.module.titleEn || l.module.titleAr) : t('محاضرة مباشرة', 'Live lecture')}</T>
          <T v="h1" c="#fff">{title}</T>
          <T c="#ecd9cf">{[near(l.startsAt, lang), clock12(l.startsAt, lang), t(`${l.durationMin} دقيقة`, `${l.durationMin} min`)].join(' · ')}</T>
          <T v="sm" c="#ecd9cf">{[t(l.programAr, l.programEn), l.group?.instructor].filter(Boolean).join(' · ')}</T>
          {open ? <Tag k="gb" icon="radio" t={t('الدخول مفتوح الآن', 'You can join now')} style={{ alignSelf: 'flex-start', marginTop: 16 }} /> : (
            <Rw g={10} style={{ marginTop: 20 }}>{cells.map(([n, w]) => <View key={w} style={{ flex: 1, alignItems: 'center', paddingTop: 12, paddingBottom: 10, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.1)' }}><N size={30} lh={38} c="#fff">{String(n).padStart(2, '0')}</N><T size={13.5} lh={20} c="#ecd9cf">{w}</T></View>)}</Rw>
          )}
          {l.passcode ? <Rw g={10} style={{ marginTop: 16, minHeight: 52, paddingStart: 16, paddingEnd: 6, borderRadius: 14, backgroundColor: 'rgba(255,255,255,.1)' }}><F1><T v="sm" c="#ecd9cf">{t('رمز دخول Zoom', 'Zoom passcode')}</T></F1><N size={17} c="#fff">{l.passcode}</N><Ib n="copy" s={19} c="#fff" label={t('نسخ الرمز', 'Copy the passcode')} onPress={() => copy(l.passcode!, t('نُسخ الرمز', 'Passcode copied'))} /></Rw> : null}
          <View style={{ flex: 1, minHeight: 18 }} />
          <T v="sm" c="#ecd9cf" style={{ marginBottom: 12 }}>{open ? t('يفتح في تطبيق Zoom، ويُسجَّل حضورك عند الدخول من هنا.', 'It opens in Zoom, and your attendance is counted when you join from here.') : t('يفتح الدخول قبل الموعد بربع ساعة. إن فاتتك المحاضرة تجد التسجيل هنا.', 'The door opens 15 minutes before. If you miss it, the recording is here.')}</T>
          <Btn k="g" icon="video" t={open ? t('ادخل عبر Zoom', 'Join on Zoom') : t('يفتح الدخول قبل الموعد بربع ساعة', 'Opens 15 minutes before')} disabled={!open || !l.hasLink} loading={busy} onPress={join} />
          {canCalendar && !open ? <Btn k="w" icon="calendar-check" t={t('أضفها إلى تقويم جهازك', 'Add to your calendar')} onPress={() => toCalendar({ title, notes: t(l.programAr, l.programEn), start: l.startsAt, end: l.endsAt }).catch((e) => toast(errorText(e, lang), true))} style={{ marginTop: 10 }} /> : null}
          <Rw style={{ justifyContent: 'space-between', marginTop: 12, minHeight: 44 }}><T f="s" c="#fff">{t('ذكّرني قبل الموعد', 'Remind me before')}</T><Switch on={remind} onChange={setRemind} label={t('ذكّرني قبل الموعد', 'Remind me before')} /></Rw>
        </View>
      </Body>
      <Fly solid={false} />
    </View>
  );
}

function After({ l, off }: { l: Session; off: boolean }) {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { solid, onScroll } = useFly(150);
  const [tab, setTab] = useState<'n' | 'f' | 'r'>('n');
  const [note, setNote] = useLectureNote(l._id);
  const [stars, setStars] = useState(l.rating?.score || 0);
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState('');
  const title = t(l.titleAr, l.titleEn || l.titleAr);
  const seen = l.entered || !!l.attended?.present;
  const watch = async (r: { _id: string }) => { setBusy(r._id); try { const x = await openRecording(l._id, r._id); if (x.passcode) toast(t(`رمز المشاهدة: ${x.passcode}`, `Passcode: ${x.passcode}`)); touch('/api/v2/my/lectures'); } catch (e) { toast(errorText(e, lang), true); } setBusy(''); };
  const rate = async () => { setBusy('rate'); try { await api(`/api/v2/my/lectures/${l._id}/rating`, { method: 'POST', body: { score: stars, comment: words.trim() } }); touch('/api/v2/my/lectures'); toast(t('شكراً، وصل تقييمك', 'Thank you, your rating arrived')); } catch (e) { toast(errorText(e, lang), true); } setBusy(''); };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={!solid} />
      <Body onScroll={onScroll}>
        <Pic src={PHOTO.board} pos="64% 30%" style={{ width: '100%', height: 250 }} /><Shade />
        <View style={{ backgroundColor: OX, padding: 20 }}>
          <Edge />
          <T v="sm" f="b" c="#eac784">{l.module ? t(l.module.titleAr, l.module.titleEn || l.module.titleAr) : t(l.programAr, l.programEn)}</T>
          <T v="h1" size={22} lh={33} c="#fff">{title}</T>
          <T v="sm" c="#ecd9cf">{[near(l.startsAt, lang), clock12(l.startsAt, lang), l.group?.instructor].filter(Boolean).join(' · ')}</T>
          <Rw g={8} style={{ marginTop: 12 }}>{off ? <Tag k="bad" icon="x" t={t('أُلغيت', 'Cancelled')} /> : <Tag k={seen ? 'ok' : ''} icon={seen ? 'circle-check' : 'info'} t={seen ? t('حضرتها', 'Attended') : t('لم تحضرها', 'Missed')} />}</Rw>
        </View>
        <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
          {off && l.cancelReason ? <Note>{l.cancelReason}</Note> : null}
          {l.recordings.length ? l.recordings.map((r, i) => <Btn key={r._id} icon="play" t={r.title || (l.recordings.length > 1 ? t(`شاهد التسجيل ${i + 1}`, `Watch recording ${i + 1}`) : t('شاهد تسجيل المحاضرة', 'Watch the recording'))} loading={busy === r._id} onPress={() => watch(r)} style={{ marginBottom: 10 }} />) : off ? null : <Note icon="clock">{t('لم يُضف تسجيل هذه المحاضرة بعد. عند إضافته يصلك تنبيه.', 'The recording is not added yet. You are alerted when it is.')}</Note>}
        </View>
        <Tabs style={{ marginTop: 14 }} at={tab} onPick={setTab} items={[{ k: 'n', t: t('ملاحظاتي', 'My notes') }, { k: 'f', t: t('الملفات', 'Files'), n: l.materials.length || undefined }, { k: 'r', t: t('التقييم', 'Rating') }]} />
        <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
          {tab === 'n' ? <><Field label={t('ملاحظاتي على المحاضرة', 'My notes on this lecture')} lines={7} value={note} onChange={setNote} placeholder={t('اكتب ما تريد تذكّره', 'Write what you want to remember')} /><T v="xs" c="ink3" style={{ marginTop: 8 }}>{t('تُحفظ على هذا الجهاز فقط.', 'Kept on this phone only.')}</T></> : null}
          {tab === 'f' ? (l.materials.length ? <List>{l.materials.map((m, i) => <Row key={m.url + i} icon="file-text" t={m.title} arrow={false} end={<Icon n="download" s={21} c="ink3" />} onPress={() => openPublic(m.url)} />)}</List> : <Empty icon="file-text" t={t('لا توجد ملفات لهذه المحاضرة', 'No files for this lecture')} />) : null}
          {tab === 'r' ? (seen || l.recordings.length ? (
            <View style={{ alignItems: 'center', gap: 12 }}>
              <T v="h3">{t('كيف كانت المحاضرة؟', 'How was the lecture?')}</T>
              <Stars v={stars} onPick={setStars} s={36} />
              <View style={{ alignSelf: 'stretch' }}><Field label={t('ملاحظتك', 'Your note')} hint={t('اختياري', 'optional')} lines={3} value={words} onChange={setWords} /></View>
              <Btn t={t('أرسل التقييم', 'Send the rating')} disabled={!stars} loading={busy === 'rate'} onPress={rate} style={{ alignSelf: 'stretch' }} />
              <T v="sm" c="ink3" center>{t('تقييمك يصل إلى فريق الأكاديمية فقط.', 'Only the academy’s team sees it.')}</T>
            </View>
          ) : <Empty icon="star" t={t('التقييم لمن حضر المحاضرة', 'Rating is for those who attended')} />) : null}
        </View>
      </Body>
      <Fly solid={solid} t={title} />
    </View>
  );
}
