// «اختبر نفسك»: a module's short quiz. The right answers come back only after sending; the best
// score is kept. It never counts toward attendance or the certificate.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Loaded, Muted, Screen } from '@/components/nibras-ui';
import { FormError } from '@/components/form';
import { ScreenHeader } from '@/components/screen-header';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { api, pickMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';

type Quiz = { questions: { q: string; options: string[] }[]; best: number | null; tries?: number };
type Result = { correct: number; total: number; percent: number; review: { q: string; options: string[]; answer: number; picked: number; right: boolean }[] };

export default function QuizScreen() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const { t, lang, start } = useI18n();
  const state = useApi<Quiz>(`/api/v2/my/modules/${id}/quiz`);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (n: number) => {
    setError('');
    setBusy(true);
    try {
      setResult(await api<Result>(`/api/v2/my/modules/${id}/quiz`, { method: 'POST', body: { answers: Array.from({ length: n }, (_, i) => (answers[i] ?? -1)) } }));
    } catch (e: any) {
      setError(pickMessage(e?.message || '', lang));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen>
      <ScreenHeader title={String(title || t('quiz'))} />
      <Loaded state={state}>
        {(d) => (
          <View style={{ gap: Space.md }}>
            {result ? (
              <Card tone="brand" style={{ alignItems: 'center', gap: 4 }}>
                <Text style={st.score}>{result.percent}%</Text>
                <Text style={st.scoreSub}>{result.correct} / {result.total}</Text>
              </Card>
            ) : (
              <Muted>{t('qzHint')}{d.best !== null ? ` · ${t('qzBest')}: ${d.best}%` : ''}</Muted>
            )}
            {d.questions.map((q, qi) => {
              const r = result?.review[qi];
              return (
                <Card key={qi} style={{ gap: Space.sm }}>
                  <Text style={[st.q, { textAlign: start }]}>{qi + 1}. {q.q}</Text>
                  {q.options.map((o, oi) => {
                    const picked = (r ? r.picked : answers[qi]) === oi;
                    const correct = r && r.answer === oi;
                    const wrong = r && picked && !r.right;
                    return (
                      <Pressable
                        key={oi}
                        disabled={!!result}
                        onPress={() => setAnswers((a) => ({ ...a, [qi]: oi }))}
                        style={[st.opt, picked && st.optOn, correct && st.optRight, wrong && st.optWrong]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: picked }}
                      >
                        <Text style={[st.optT, { textAlign: start }, (picked || correct) && { fontFamily: Fonts.bodySemi }]}>{correct ? '✓ ' : wrong ? '✕ ' : ''}{o}</Text>
                      </Pressable>
                    );
                  })}
                </Card>
              );
            })}
            <FormError text={error} />
            {result
              ? <Button title={t('qzAgain')} kind="ghost" onPress={() => { setResult(null); setAnswers({}); state.reload(); }} />
              : <Button title={t('qzSend')} onPress={() => send(d.questions.length)} busy={busy} disabled={Object.keys(answers).length < d.questions.length} />}
          </View>
        )}
      </Loaded>
    </Screen>
  );
}

const st = StyleSheet.create({
  score: { fontFamily: Fonts.bodyBold, color: Brand.goldBright, fontSize: 40 },
  scoreSub: { fontFamily: Fonts.bodyMedium, color: Brand.onDark, fontSize: 15 },
  q: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 15.5, lineHeight: 24 },
  opt: { borderWidth: 1, borderColor: Brand.border, borderRadius: Radius.md, paddingVertical: 11, paddingHorizontal: Space.md, backgroundColor: Brand.ivory },
  optOn: { borderColor: Brand.primary, backgroundColor: Brand.primaryLight },
  optRight: { borderColor: Brand.success, backgroundColor: Brand.successLight },
  optWrong: { borderColor: Brand.danger, backgroundColor: Brand.dangerLight },
  optT: { fontFamily: Fonts.body, color: Brand.text, fontSize: 14.5 },
});
