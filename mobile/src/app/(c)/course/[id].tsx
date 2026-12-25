import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Body, Clock, Edge, Empty, F1, Fly, Ib, Icon, List, Loading, N, OX, PHOTO, Pic, Row, Rw, Shade, Sq, T, Tabs, useFly, useTheme } from '@/kit';
import { LV, useCatalog } from '@/lib/catalog';
import { count, date } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { stateAt } from '@/lib/lectures';
import { useMyEnrollments, useMyGroups, useMyLectures, type MyLecture } from '@/lib/mine';
import { useNow } from '@/lib/now';
import { openPublic } from '@/lib/web';
import { LectureLine, STATUS } from '@/screens/learn-bits';

type Part = { key: string; title: string; done: boolean; lectures: MyLecture[]; quiz: { questions: number; best: number | null } | null };
export default function Course() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const now = useNow();
  const { solid, onScroll } = useFly(150);
  const q = useMyLectures(), enr = useMyEnrollments(), groups = useMyGroups(), { get } = useCatalog();
  const [tab, setTab] = useState<'a' | 'b' | 'c'>('a');
  const [open, setOpen] = useState<string | null>(null);
  const e = enr.data?.items.find((x) => x._id === id);
  const p = e ? get(e.program) : null;
  const parts = useMemo<Part[]>(() => {
    const mine = q.data?.programs.find((x) => x.enrollment === id), seen = new Set<string>();
    const out: Part[] = (mine?.modules || []).map((m) => { m.lectures.forEach((l) => seen.add(l._id)); return { key: m.module, title: t(m.titleAr, m.titleEn || m.titleAr), done: m.finished || ['approved', 'certificate_issued'].includes(m.status), lectures: m.lectures, quiz: m.quiz }; });
    const g = q.data?.groups.find((x) => x._id === e?.cohort?._id), rest = (g?.lectures || []).filter((l) => !seen.has(l._id));
    if (rest.length) out.push({ key: 'group', title: t('محاضرات المجموعة', 'The group’s lectures'), done: false, lectures: rest, quiz: null });
    return out;
  }, [q.data, id, e, t]);
  if (!e || !q.data) return <View style={{ flex: 1, justifyContent: 'center' }}>{enr.data && q.data ? <Empty icon="book-open" t={t('لا يوجد هذا البرنامج في حسابك', 'This program is not in your account')} /> : <Loading />}<Fly solid /></View>;
  const lectures = parts.flatMap((x) => x.lectures), [a, b] = lectures.length ? [lectures.filter((l) => l.entered).length, lectures.length] : [e.progress.done, e.progress.target];
  const here = parts.find((x) => !x.done && x.lectures.some((l) => stateAt(l, now) !== 'ended')) || parts.find((x) => !x.done) || parts[0];
  const at = open ?? here?.key ?? '';
  const files = lectures.flatMap((l) => l.materials.map((m) => ({ ...m, from: t(l.titleAr, l.titleEn || l.titleAr) }))), quizzes = parts.filter((x) => x.quiz && x.quiz.questions > 0);
  const group = groups.data?.items.find((g) => g._id === e.cohort?._id), name = p?.name || t(e.programTitleAr, e.programTitleEn || e.programTitleAr);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={!solid} />
      <Body onScroll={onScroll} refresh={{ refreshing: q.refreshing, refresh: () => { q.refresh(); enr.refresh(); } }}>
        <Pic src={PHOTO.desk} pos="50% 20%" style={{ width: '100%', height: 228 }} /><Shade h={110} o={0.46} />
        <View style={{ backgroundColor: OX, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 22 }}>
          <Edge />
          <T v="sm" f="b" c="#eac784">{[p ? LV[p.level].one[lang] : '', STATUS[e.status]?.[lang]].filter(Boolean).join(' · ')}</T>
          <T v="h1" c="#fff">{name}</T>
          {b ? <Rw g={12} style={{ marginTop: 12 }}><F1><Sq n={b} done={a} big light /></F1><N size={14} c="#fff">{`${a}/${b}`}</N></Rw> : null}
        </View>
        <Tabs style={{ marginTop: 6 }} at={tab} onPick={setTab} items={[{ k: 'a', t: t('المحاضرات', 'Lectures') }, { k: 'b', t: t('الملفات', 'Files'), n: files.length || undefined }, { k: 'c', t: t('الاختبارات', 'Quizzes'), n: quizzes.length || undefined }]} />
        <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
          {tab === 'a' ? (parts.length ? parts.map((x, i) => {
            const on = at === x.key, seen = x.lectures.filter((l) => l.entered).length;
            return (
              <View key={x.key} style={{ borderBottomWidth: 1, borderColor: c.line, paddingBottom: on ? 12 : 0 }}>
                <Pressable onPress={() => setOpen(on ? '-' : x.key)} accessibilityRole="button" accessibilityState={{ expanded: on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: x.done ? c.oks : x === here ? c.gold : c.fld }}>{x.done ? <Icon n="check" s={20} c="ok" /> : <T f="d" size={17} c={x === here ? '#2c030a' : 'ink2'}>{i + 1}</T>}</View>
                  <F1><T f="b" size={16} lh={24}>{x.title}</T><T size={13.5} lh={20} c="ink3">{x.done ? t('مكتمل', 'Completed') : x.lectures.length ? (seen ? t(`حضرت ${seen} من ${x.lectures.length}`, `${seen} of ${x.lectures.length} attended`) : t(count(x.lectures.length, ['محاضرة واحدة', 'محاضرتان', 'محاضرات', 'محاضرة']), `${x.lectures.length} lectures`)) : t('تُحدد المواعيد قريباً', 'Times come soon')}</T></F1>
                  <View style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }}><Icon n="chevron-down" s={20} c="ink3" /></View>
                </Pressable>
                {on ? x.lectures.map((l) => <LectureLine key={l._id} l={l} now={now} />) : null}
                {on && x.quiz && x.quiz.questions > 0 ? <Row icon="clipboard-check" k="go" t={t('اختبر نفسك', 'Test yourself')} s={quizLine(x.quiz, t)} onPress={() => router.push(`/quiz/${x.key}` as any)} /> : null}
              </View>
            );
          }) : <Empty icon="calendar-clock" t={t('مواعيد المحاضرات قريباً', 'Lecture times are coming')} s={t('عند إضافة أول موعد يصلك تنبيه.', 'You are alerted when the first one is added.')} />) : null}
          {tab === 'b' ? (files.length ? <List>{files.map((f, i) => <Row key={f.url + i} icon="file-text" t={f.title} s={f.from} arrow={false} end={<Icon n="download" s={21} c="ink3" />} onPress={() => openPublic(f.url)} />)}</List> : <Empty icon="file-text" t={t('لا توجد ملفات بعد', 'No files yet')} s={t('ملفات كل محاضرة تظهر هنا بعد أن يضيفها المحاضر.', 'Each lecture’s files show here once added.')} />) : null}
          {tab === 'c' ? (quizzes.length ? <List>{quizzes.map((x) => <Row key={x.key} icon="clipboard-check" k={x.quiz!.best === null ? 'go' : 'ok'} t={x.title} s={quizLine(x.quiz!, t)} onPress={() => router.push(`/quiz/${x.key}` as any)} />)}</List> : <Empty icon="clipboard-check" t={t('لا توجد اختبارات الآن', 'No quizzes now')} s={t('عند إضافة اختبار لمحور يظهر هنا.', 'A module’s quiz shows here once added.')} />) : null}
          {tab === 'a' && e.cohort?.startDate ? <Row icon="users-round" t={t(e.cohort.nameAr, (e.cohort as any).nameEn || e.cohort.nameAr)} s={[e.cohort.schedule, t(`بدأت ${date(e.cohort.startDate, 'ar')}`, `Started ${date(e.cohort.startDate, 'en')}`)].filter(Boolean).join(' · ')} /> : null}
        </View>
      </Body>
      <Fly solid={solid} t={name} right={(s) => (group ? <Ib n="messages-square" s={21} kind={s ? undefined : 'o'} badge={group.unread} label={t('مجموعة البرنامج', 'The program’s group')} onPress={() => router.push(`/chat/${group._id}` as any)} /> : null)} />
    </View>
  );
}
const quizLine = (q: { questions: number; best: number | null }, t: (a: string, b: string) => string) => `${t(count(q.questions, ['سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالاً']), `${q.questions} questions`)}${q.best === null ? '' : t(` · أفضل نتيجة ${q.best}%`, ` · Best ${q.best}%`)}`;
