import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Acc, Body, Btn, Cl, Clock, Edge, Empty, Fail, FavButton, Fly, Foot, Glyph, Hs, LEVEL, Loading, Note, Pic, ProgramCard, Rise, Rw, Sec, Shade, T, Tabs, useFly, useTheme } from '@/kit';
import { mediaUrl } from '@/lib/api';
import { seePrograms } from '@/lib/browse';
import { LV, toProgram, useCatalog, type Program } from '@/lib/catalog';
import { count } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useQuery } from '@/lib/query';
import { FactRow, Steps, Ticks } from '@/screens/bits';
import { CertPaper } from '@/screens/cert-paper';

// Names of certificates that belong to other bodies: the page says what this course gives
const OWNED = /\b(PMP|CAPM|SHRM|CMA|FMAA|CCXP|MOS|PHRi|CISA|CIA)\b/i;
const H = ({ x }: { x: string }) => <T v="h2" style={{ marginBottom: 8 }}>{x}</T>;
export default function ProgramPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { lang, t } = useI18n();
  const { get, all } = useCatalog();
  const have = get(id);
  const one = useQuery<any>(have || !id ? null : `/api/courses/${encodeURIComponent(id)}`, { fresh: 300 });
  const p = have || (one.data ? toProgram(one.data.course || one.data, lang) : null);
  if (p) return <Show key={p.id} p={p} same={all.filter((x) => x.key === p.key && x.id !== p.id).slice(0, 8)} />;
  return <View style={{ flex: 1, justifyContent: 'center' }}>{one.error ? (one.error as any).status === 404 ? <Empty icon="search" t={t('هذا البرنامج غير متاح الآن', 'This program is not available now')} btn={t('تصفّح البرامج', 'Browse the programs')} onPress={() => seePrograms()} /> : <Fail e={one.error} retry={one.reload} /> : <Loading />}</View>;
}

function Show({ p, same }: { p: Program; same: Program[] }) {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { solid, onScroll } = useFly(230);
  const [tab, setTab] = useState<'a' | 'b' | 'c' | 'd'>('a');
  const { fill, top: bg, shape } = LEVEL[p.level], dark = p.level === 'master' || p.level === 'phd', course = p.level === 'course' && p.pdf > 0;
  const faq: [string, string][] = [
    [t('ما مدة البرنامج؟', 'How long is it?'), t(`مدة البرنامج ${p.duration}.`, `The program takes ${p.duration}.`)],
    [t('كيف تتم الدراسة؟', 'How do I study?'), t('عن بُعد، بمحاضرات مباشرة ومسجلة، مع حساب خاص تتابع منه تقدّمك.', 'Online, with live and recorded lectures, and your own account to follow your progress.')],
    [t('متى تصدر الشهادة؟', 'When is the certificate issued?'), t('بعد إتمام متطلبات البرنامج وسداد الرسوم كاملة.', 'After you finish the program and pay the full fee.')],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={!solid && (dark || !!p.image)} />
      <Body onScroll={onScroll} bottom={28}>
        <View style={fill}>
          {p.image ? <><Pic src={{ uri: mediaUrl(p.image) }} pos="52% 26%" style={{ width: '100%', height: 300 }} /><Shade /></> : (
            <View style={{ height: 264, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', end: 26, bottom: 4 }}><Glyph k={p.key} h={148} c={shape} /></View>
              <Rise w={96} a={shape} b={shape} style={{ position: 'absolute', start: 22, bottom: 18 }} />
            </View>
          )}
          <View style={{ ...(p.image ? fill : null), paddingTop: 16, paddingHorizontal: 20, paddingBottom: 22 }}>
            {p.image ? <Edge c={bg} b={dark ? '#f0d29a' : '#7c1027'} /> : null}
            <T v="sm" f="b" c={dark ? '#f0d29a' : '#7c1027'}>{LV[p.level].one[lang]}</T>
            <T v="h1" c={dark ? '#fff' : '#3a0712'} accessibilityRole="header">{p.name}</T>
          </View>
        </View>
        <Rw style={{ alignItems: 'flex-start', paddingVertical: 20, paddingHorizontal: 20 }}>
          {([[p.duration, t('المدة', 'Length')], [t('عن بُعد', 'Online'), t('مباشر ومسجّل', 'Live and recorded')], [p.topics.length ? t(count(p.topics.length, ['محور واحد', 'محوران', 'محاور', 'محوراً']), `${p.topics.length} topics`) : t('محتوى عملي', 'Practical'), t('المحتوى', 'Content')]] as [string, string][]).map(([a, b], i) => (
            <View key={b} style={{ flex: 1, paddingHorizontal: i ? 12 : 0, paddingEnd: 12, borderStartWidth: i ? 1 : 0, borderColor: c.line }}><T f="d" size={15.5} lh={24}>{a}</T><T f="s" size={13} lh={19} c="ink3">{b}</T></View>
          ))}
        </Rw>
        <Tabs at={tab} onPick={setTab} items={[{ k: 'a', t: t('نظرة عامة', 'Overview') }, { k: 'b', t: t('المحاور', 'Topics') }, { k: 'c', t: t('الشهادة', 'Certificate') }, { k: 'd', t: t('الأسئلة', 'Questions') }]} />
        <Cl g={30} px={20} style={{ paddingTop: 20 }}>
          {tab === 'a' ? (
            <>
              {p.about ? <T size={16} lh={30}>{p.about}</T> : null}
              {p.outcomes.length || p.goals.length ? <View><H x={t('ماذا ستحقق', 'What you will gain')} /><Ticks items={p.outcomes.length ? p.outcomes : p.goals} /></View> : null}
              {p.who.length ? <View><H x={t('لمن هذا البرنامج', 'Who it is for')} /><Ticks items={p.who} /></View> : null}
              <View>
                <H x={t('كيف تدرس معنا', 'How you study with us')} />
                <FactRow icon="monitor-play" t={t('محاضرات مباشرة ومسجلة', 'Live and recorded lectures')} s={t('تحضر في الموعد، أو تشاهد في وقتك', 'Attend on time, or watch when it suits you')} />
                <FactRow icon="messages-square" t={t('مجموعة لدفعتك', 'A group for your class')} s={t('مع المحاضر وزملائك', 'With the lecturer and your classmates')} />
                <FactRow icon="shield-check" t={t('شهادة برقم تحقق', 'A certificate with a number')} s={t('يتأكد منها أي صاحب عمل', 'Any employer can check it')} />
                <FactRow icon="users-round" t={t('مدربون ممارسون', 'Trainers who practise')} s={t('خبرة من واقع العمل', 'Experience from real work')} />
              </View>
            </>
          ) : tab === 'b' ? (p.topics.length ? <Steps items={p.topics} /> : <T c="ink2">{t('نرسل لك المحاور كاملة عند التواصل معنا.', 'We send you the full topics when you contact us.')}</T>) : tab === 'c' ? (
            <>
              <Cl g={16} style={{ alignItems: 'center' }}>
                <CertPaper name="Fahd Abdullah Alharbi" program={p.name} sample />
                <T c="ink2" center>{t(`${p.cert} من أكاديمية نبراس، برقم تحقق إلكتروني تتأكد منه أي جهة من التطبيق أو الموقع.`, `${p.cert} from Nibras Academy, with a number anyone can check in the app or on the website.`)}</T>
              </Cl>
              {course && OWNED.test(p.title) ? <Note>{t('شهادة هذه الدورة صادرة من أكاديمية نبراس، ولا تُغني عن الاختبار الرسمي لدى الجهة المالكة للشهادة.', 'This course’s certificate is issued by Nibras Academy. It does not replace the official exam of the body that owns the certification.')}</Note> : null}
            </>
          ) : <View>{faq.map(([a, b], i) => <Acc key={i} first={!i} t={a}>{b}</Acc>)}</View>}
        </Cl>
        {same.length ? <><Sec t={t('في المجال نفسه', 'In the same field')} more={t('الكل', 'All')} onMore={() => seePrograms({ spec: p.key })} /><Hs g={14}>{same.map((x) => <ProgramCard key={x.id} p={x} />)}</Hs></> : null}
      </Body>
      <Foot><Btn icon="messages-square" t={t('اسأل عن البرنامج', 'Ask about this program')} onPress={() => router.push({ pathname: '/contact', params: { program: p.id } } as any)} style={{ flex: 1 }} /></Foot>
      <Fly solid={solid} t={p.name} right={(s) => <FavButton id={p.id} kind={s ? undefined : 'o'} />} />
    </View>
  );
}
