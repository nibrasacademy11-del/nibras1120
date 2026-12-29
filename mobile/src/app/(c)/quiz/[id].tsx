import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Btn, Cl, Clock, Empty, F1, Fly, Ib, Icon, Option, Page, Q, Rise, Rw, Sq, T, WINE, goBack, toast, useTheme } from '@/kit';
import { api, errorText } from '@/lib/api';
import { ltr } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { touch, useQuery } from '@/lib/query';

type Quiz = { module: { titleAr: string; titleEn?: string } | string; titleAr?: string; titleEn?: string; questions: { q: string; options: string[] }[]; best: number | null; attempts: number };
type Done = { correct: number; total: number; percent: number; review: { q: string; options: string[]; answer: number; picked: number; right: boolean }[] };
export default function QuizPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const bottom = useSafeAreaInsets().bottom;
  const q = useQuery<Quiz>(`/api/v2/my/modules/${id}/quiz`);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [done, setDone] = useState<Done | null>(null);
  const [look, setLook] = useState(false);
  const [busy, setBusy] = useState(false);
  const m = q.data?.module, title = (typeof m === 'object' && m ? t(m.titleAr, m.titleEn || m.titleAr) : t(q.data?.titleAr || '', q.data?.titleEn || q.data?.titleAr || '')) || t('اختبار المحور', 'Module quiz');
  const send = async (n: number) => {
    setBusy(true);
    try { const r = await api<Done>(`/api/v2/my/modules/${id}/quiz`, { method: 'POST', body: { answers: Array.from({ length: n }, (_, k) => picked[k] ?? -1) } }); setDone(r); touch('/api/v2/my/lectures', `/api/v2/my/modules/${id}`); } catch (e) { toast(errorText(e, lang), true); }
    setBusy(false);
  };
  const again = () => { setPicked({}); setI(0); setDone(null); setLook(false); };
  if (done && !look) {
    const good = done.percent >= 60;
    return (
      <View style={{ flex: 1, ...WINE }}>
        <Clock light />
        <Body grow px={24} bottom={bottom + 20}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 }}>
            <Rise w={190} a="#f0d29a" b="#fff" />
            <T f="d" size={72} lh={88} c="#fff" center style={{ marginTop: 22 }}>{ltr(`${done.correct}/${done.total}`)}</T>
            <T v="h1" c="#fff" center>{good ? t('أحسنت', 'Well done') : t('راجع المحور وجرّب مرة أخرى', 'Go over the module and try again')}</T>
            <T c="#f3dfd6" center style={{ marginTop: 4 }}>{t('نتيجتك محفوظة في حسابك، ويمكنك إعادة الاختبار في أي وقت.', 'Your result is kept in your account. You can take the quiz again any time.')}</T>
          </View>
          <Btn k="g" t={t('راجع إجاباتك', 'Go over your answers')} onPress={() => setLook(true)} style={{ marginTop: 30 }} />
          <Btn k="w" t={t('أعد الاختبار', 'Take it again')} onPress={again} style={{ marginTop: 10 }} />
        </Body>
        <Fly solid={false} left={<Ib n="x" s={24} kind="o" label={t('إغلاق', 'Close')} onPress={() => goBack('/learn')} />} />
      </View>
    );
  }
  if (done) return (
    <Page t={t('إجاباتك', 'Your answers')} onBack={() => setLook(false)}>
      <Cl g={22} style={{ paddingTop: 6 }}>
        {done.review.map((r, n) => (
          <View key={n}>
            <T v="h3">{n + 1}. {r.q}</T>
            {r.options.map((x, k) => { const right = k === r.answer, mine = k === r.picked; return <Rw key={k} g={10} style={{ minHeight: 48, marginTop: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: right ? c.oks : mine ? c.bads : c.line, backgroundColor: right ? c.oks : mine ? c.bads : c.card }}><F1><T f={right || mine ? 'b' : 'm'} c={right ? 'ok' : mine ? 'bad' : 'ink'}>{x}</T></F1>{right ? <Icon n="check" s={19} c="ok" /> : mine ? <Icon n="x" s={19} c="bad" /> : null}</Rw>; })}
          </View>
        ))}
      </Cl>
      <Btn t={t('أعد الاختبار', 'Take it again')} onPress={again} style={{ marginTop: 26 }} />
    </Page>
  );
  const n = q.data?.questions.length || 0, last = i === n - 1, one = q.data?.questions[i];
  return (
    <Page
      t={title} onBack={i ? () => setI(i - 1) : undefined} home="/learn" head={n ? <View style={{ paddingHorizontal: 20, paddingBottom: 6 }}><Sq n={n} done={i} big /></View> : null}
      foot={n ? <Btn t={last ? t('أرسل الإجابات', 'Send the answers') : t('التالي', 'Next')} after={last ? undefined : 'arrow-left'} disabled={picked[i] === undefined} loading={busy} onPress={() => (last ? send(n) : setI(i + 1))} style={{ flex: 1 }} /> : null}
    >
      <Q q={q}>
        {() => (one ? (
          <>
            <T v="sm" f="b" c="ink3" style={{ marginTop: 20, marginBottom: 6 }}>{t(`السؤال ${i + 1} من ${n}`, `Question ${i + 1} of ${n}`)}</T>
            <T v="h1" size={21} lh={34}>{one.q}</T>
            <Cl g={10} style={{ marginTop: 22 }}>{one.options.map((x, k) => <Option key={k} on={picked[i] === k} onPress={() => setPicked((o) => ({ ...o, [i]: k }))} t={x} />)}</Cl>
          </>
        ) : <Empty icon="clipboard-check" t={t('لا توجد أسئلة لهذا المحور الآن', 'No questions for this module now')} />)}
      </Q>
    </Page>
  );
}
