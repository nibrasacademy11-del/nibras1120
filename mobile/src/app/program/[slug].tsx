// One program: what it is, its modules and open groups, and a request for a free consultation
// (the academy's adviser calls back; no prices or payment inside the app).
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Loaded, Muted, Pill, Row, Screen, Section } from '@/components/nibras-ui';
import { FormError, FormOk, Input } from '@/components/form';
import { ScreenHeader } from '@/components/screen-header';
import { Brand, Fonts, Space } from '@/constants/brand';
import { api, pickMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

type Detail = {
  course: { _id: string; titleAr: string; titleEn?: string; type: string; specialty?: string; descriptionAr?: string; descriptionEn?: string; objectivesAr?: string[]; objectivesEn?: string[]; audienceAr?: string[]; audienceEn?: string[]; outcomesAr?: string[]; outcomesEn?: string[]; duration?: string; durationEn?: string; deliveryMethod?: string; deliveryMethodEn?: string; certificateType?: string; certificateTypeEn?: string };
  modules: { titleAr: string; titleEn?: string; hours?: number }[];
  groups: { nameAr: string; nameEn?: string; startDate?: string; schedule?: string; status?: string; seatsLeft?: number }[];
};

function List({ items }: { items?: string[] }) {
  const { start } = useI18n();
  if (!items || !items.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {items.map((x, i) => (
        <Row key={i} style={{ alignItems: 'flex-start' }}>
          <Text style={st.dot}>◆</Text>
          <Text style={[st.li, { textAlign: start }]}>{x}</Text>
        </Row>
      ))}
    </View>
  );
}

function Consult({ programTitle }: { programTitle: string }) {
  const { t, lang } = useI18n();
  const { me } = useSession();
  const [name, setName] = useState(me?.user.name || '');
  const [phone, setPhone] = useState(me?.user.phone || '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const send = async () => {
    setError('');
    setBusy(true);
    try {
      await api('/api/inquiries', { method: 'POST', auth: false, body: { name, phone, email: me?.user.email || '', inquiryType: 'program', programOrService: programTitle, subject: `${t('pgConsultSubject')}: ${programTitle}`, message: message || `${t('pgConsultSubject')}: ${programTitle}`, lang } });
      setDone(t('pgConsultDone'));
    } catch (e: any) {
      setError(pickMessage(e?.message || '', lang));
    } finally {
      setBusy(false);
    }
  };
  if (done) return <Card tone="gold"><Text style={st.done}>{done}</Text></Card>;
  return (
    <Card style={{ gap: Space.md }}>
      <Text style={st.cTitle}>{t('pgConsult')}</Text>
      <Muted>{t('pgConsultHint')}</Muted>
      <Input label={t('rgNameAr')} value={name} onChangeText={setName} />
      <Input label={t('phone')} value={phone} onChangeText={setPhone} ltr keyboardType="phone-pad" />
      <Input label={t('ctMessage')} value={message} onChangeText={setMessage} multiline />
      <FormError text={error} />
      <Button title={t('pgConsultSend')} onPress={send} busy={busy} />
    </Card>
  );
}

export default function ProgramScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, pick, fmtDay, start, lang } = useI18n();
  const both = (ar?: string[], en?: string[]) => (lang === 'en' && en && en.length ? en : ar);
  const state = useApi<Detail>(`/api/courses/${encodeURIComponent(String(slug))}`);
  return (
    <Screen onRefresh={state.refresh} refreshing={state.refreshing}>
      <ScreenHeader title={t('programs')} />
      <Loaded state={state}>
        {({ course: c, modules, groups }) => (
          <View style={{ gap: Space.lg }}>
            <Card tone="brand" style={{ gap: 6 }}>
              <Text style={[st.hero, { textAlign: start }]}>{pick(c.titleAr, c.titleEn)}</Text>
              {!!c.specialty && <Text style={[st.heroSub, { textAlign: start }]}>{c.specialty}</Text>}
              <Row style={{ flexWrap: 'wrap', marginTop: Space.xs }}>
                {!!(c.duration || c.durationEn) && <Pill tone="gold">{pick(c.duration, c.durationEn)}</Pill>}
                {!!(c.deliveryMethod || c.deliveryMethodEn) && <Pill tone="gold">{pick(c.deliveryMethod, c.deliveryMethodEn)}</Pill>}
                {!!(c.certificateType || c.certificateTypeEn) && <Pill tone="gold">{pick(c.certificateType, c.certificateTypeEn)}</Pill>}
              </Row>
            </Card>
            {!!pick(c.descriptionAr, c.descriptionEn) && <Card><Text style={[st.body, { textAlign: start }]}>{pick(c.descriptionAr, c.descriptionEn)}</Text></Card>}
            {!!(c.objectivesAr || []).length && <Section title={t('pgObjectives')}><Card><List items={both(c.objectivesAr, c.objectivesEn)} /></Card></Section>}
            {modules.length > 0 && (
              <Section title={t('pgModules')}>
                <Card style={{ gap: Space.sm }}>
                  {modules.map((m, i) => (
                    <Row key={i} style={{ justifyContent: 'space-between' }}>
                      <Text style={[st.li, { textAlign: start, flex: 1 }]}>{i + 1}. {pick(m.titleAr, m.titleEn)}</Text>
                      {!!m.hours && <Muted>{m.hours} {t('pgHours')}</Muted>}
                    </Row>
                  ))}
                </Card>
              </Section>
            )}
            {groups.length > 0 && (
              <Section title={t('pgGroups')}>
                <View style={{ gap: Space.sm }}>
                  {groups.map((g, i) => (
                    <Card key={i} style={{ gap: 4 }}>
                      <Text style={[st.gTitle, { textAlign: start }]}>{pick(g.nameAr, g.nameEn)}</Text>
                      {!!g.startDate && <Muted>{t('pgStarts')}: {fmtDay(g.startDate)}</Muted>}
                      {!!g.schedule && <Muted>{g.schedule}</Muted>}
                    </Card>
                  ))}
                </View>
              </Section>
            )}
            {!!(c.audienceAr || []).length && <Section title={t('pgAudience')}><Card><List items={both(c.audienceAr, c.audienceEn)} /></Card></Section>}
            <Consult programTitle={c.titleAr} />
          </View>
        )}
      </Loaded>
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { fontFamily: Fonts.display, color: Brand.white, fontSize: 22, lineHeight: 32 },
  heroSub: { fontFamily: Fonts.body, color: Brand.onDarkMuted, fontSize: 13.5 },
  body: { fontFamily: Fonts.body, color: Brand.text, fontSize: 15, lineHeight: 26 },
  dot: { color: Brand.gold, fontSize: 10, marginTop: 7 },
  li: { flex: 1, fontFamily: Fonts.body, color: Brand.text, fontSize: 14.5, lineHeight: 23 },
  gTitle: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 15 },
  cTitle: { fontFamily: Fonts.displaySemi, color: Brand.primary, fontSize: 18 },
  done: { fontFamily: Fonts.bodySemi, color: Brand.goldDark, fontSize: 15, textAlign: 'center' },
});
