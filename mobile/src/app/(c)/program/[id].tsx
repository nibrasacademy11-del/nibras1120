import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Acc, Body, Btn, COVER, Cl, Clock, Cover, Edge, Empty, F1, Fail, FavButton, Fly, Foot, Glyph, Hs, Ib, Loading, Note, Option, Pic, Price, ProgramCard, Rise, Rw, Sec, Shade, Sheet, T, Tabs, Tag, useFly, useTheme } from '@/kit';
import { SELLS } from '@/lib/shop';
import { API_URL, mediaUrl } from '@/lib/api';
import { seePrograms } from '@/lib/browse';
import { LV, toProgram, useCatalog, type Program } from '@/lib/catalog';
import { count } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useQuery } from '@/lib/query';
import { putInCart, useCart } from '@/lib/saved';
import { share } from '@/lib/share';
import { FactRow, Steps, Ticks } from '@/screens/bits';
import { CertPaper } from '@/screens/cert-paper';
import { useTalk } from '@/screens/talk';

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
  const bottom = useSafeAreaInsets().bottom;
  const talk = useTalk();
  const { solid, onScroll } = useFly(230);
  const cart = useCart().find((x) => x.id === p.id);
  const [tab, setTab] = useState<'a' | 'b' | 'c' | 'd'>('a');
  const [pdf, setPdf] = useState(!!cart?.pdf);
  const [added, setAdded] = useState(false);
  const [bg, shape] = COVER[p.level], dark = p.level === 'master' || p.level === 'phd', course = p.level === 'course' && p.pdf > 0;
  const price = course && pdf ? p.pdf : p.price;
  const faq: [string, string][] = [
    [t('ما مدة البرنامج؟', 'How long is it?'), t(`مدة البرنامج ${p.duration}.`, `The program takes ${p.duration}.`)],
    [t('كيف تتم الدراسة؟', 'How do I study?'), t('عن بُعد، بمحاضرات مباشرة ومسجلة، مع حساب خاص تتابع منه تقدّمك.', 'Online, with live and recorded lectures, and your own account to follow your progress.')],
    [t('متى تصدر الشهادة؟', 'When is the certificate issued?'), t('بعد إتمام متطلبات البرنامج وسداد الرسوم كاملة.', 'After you finish the program and pay the full fee.')],
    ...(SELLS ? [[t('هل يمكن التقسيط؟', 'Can I pay in instalments?'), t('تواصل معنا، ونوضّح لك المتاح لبرنامجك.', 'Talk to us, and we will tell you what is available for your program.')]] as [string, string][] : []),
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={!solid && (dark || !!p.image)} />
      <Body onScroll={onScroll} bottom={28}>
        <View style={{ backgroundColor: bg }}>
          {p.image ? <><Pic src={{ uri: mediaUrl(p.image) }} pos="52% 26%" style={{ width: '100%', height: 300 }} /><Shade /></> : (
            <View style={{ height: 264, backgroundColor: bg, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', end: 26, bottom: 4 }}><Glyph k={p.key} h={148} c={shape} /></View>
              <Rise w={96} a={shape} b={shape} style={{ position: 'absolute', start: 22, bottom: 18 }} />
            </View>
          )}
          <View style={{ backgroundColor: bg, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 22 }}>
            {p.image ? <Edge c={bg} b={dark ? '#eac784' : '#5a020e'} /> : null}
            <T v="sm" f="b" c={dark ? '#eac784' : '#5a020e'}>{LV[p.level].one[lang]}</T>
            <T v="h1" c={dark ? '#fff' : '#2c030a'} accessibilityRole="header">{p.name}</T>
          </View>
        </View>
        <Rw style={{ alignItems: 'flex-start', paddingVertical: 20, paddingHorizontal: 20 }}>
          {([[p.duration, t('المدة', 'Length')], [t('عن بُعد', 'Online'), t('مباشر ومسجّل', 'Live and recorded')], [p.topics.length ? t(count(p.topics.length, ['محور واحد', 'محوران', 'محاور', 'محوراً']), `${p.topics.length} topics`) : t('محتوى عملي', 'Practical'), t('المحتوى', 'Content')]] as [string, string][]).map(([a, b], i) => (
            <View key={b} style={{ flex: 1, paddingHorizontal: i ? 12 : 0, paddingEnd: 12, borderStartWidth: i ? 1 : 0, borderColor: c.line }}><T f="d" size={15.5} lh={24}>{a}</T><T f="s" size={13} lh={19} c="ink3">{b}</T></View>
          ))}
        </Rw>
        {SELLS && course ? (
          <Cl g={10} px={20} style={{ marginBottom: 22 }}>
            <T v="h2">{t('شكل الشهادة', 'Your certificate')}</T>
            <Option on={!pdf} onPress={() => { setPdf(false); if (cart) putInCart(p.id, false); }} t={t('مطبوعة وتصلك إلى بيتك', 'Printed, delivered to you')} s={t('ومعها نسخة رقمية', 'With a digital copy')} end={<Price n={p.price} cur={p.currency} />} />
            <Option on={pdf} onPress={() => { setPdf(true); if (cart) putInCart(p.id, true); }} t={t('نسخة PDF فقط', 'PDF only')} s={t('تحمّلها من التطبيق', 'You download it from the app')} end={<Price n={p.pdf} cur={p.currency} />} />
          </Cl>
        ) : null}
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
      {SELLS ? <Foot>
          <F1><Price n={price} cur={p.currency} size={20} /><T v="xs" f="s" c="ink3">{course ? (pdf ? t('بشهادة PDF', 'With a PDF certificate') : t('مع توصيل الشهادة', 'Certificate delivered')) : p.priceNote || t('شامل كل شيء', 'Everything included')}</T></F1>
          <Ib glyph="wa" kind="f" s={25} c="ok" box={54} label={t('استفسار على واتساب', 'Ask on WhatsApp')} onPress={() => talk(t(`مرحباً نبراس، أرغب في الاستفسار عن: ${p.title}`, `Hello Nibras, I would like to ask about: ${p.title}`))} />
          {cart ? <Btn k="s" icon="check" t={t('في السلة', 'In the cart')} onPress={() => router.push('/cart' as any)} style={{ width: 160 }} /> : <Btn t={t('أضف إلى السلة', 'Add to cart')} onPress={() => { putInCart(p.id, course && pdf); setAdded(true); }} style={{ width: 160 }} />}
      </Foot> : null}
      <Fly solid={solid} t={p.name} right={(s) => <>{SELLS ? <Ib n="share-2" s={21} kind={s ? undefined : 'o'} label={t('مشاركة', 'Share')} onPress={() => share(`${p.title}\n${API_URL}${lang === 'en' ? '/en' : ''}/programs/${encodeURIComponent(p.slug)}`)} /> : null}<FavButton id={p.id} kind={s ? undefined : 'o'} /></>} />
      <Sheet open={added} onClose={() => setAdded(false)}>
        <Rw g={14} style={{ marginBottom: 18 }}><Cover p={p} size={72} /><F1><Tag k="ok" icon="check" t={t('أُضيف إلى السلة', 'Added to the cart')} style={{ alignSelf: 'flex-start' }} /><T v="h3" style={{ marginTop: 4 }}>{p.name}</T></F1></Rw>
        <Cl g={10} style={{ paddingBottom: bottom ? 0 : 6 }}><Btn t={t('أكمل التسجيل', 'Finish registering')} onPress={() => { setAdded(false); router.push('/cart' as any); }} /><Btn k="s" t={t('تابع التصفح', 'Keep browsing')} onPress={() => setAdded(false)} /></Cl>
      </Sheet>
    </View>
  );
}
