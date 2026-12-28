// Two questions, one suggestion
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, CoverBig, Edge, F1, Icon, Link, Loading, OX, PHOTO, Page, Pic, Price, ProgramRow, Rw, Sq, T, Tap, openProgram, specName, useTheme } from '@/kit';
import { SELLS } from '@/lib/shop';
import { takeGoal } from '@/lib/browse';
import { LEVELS, LV, specsOf, useCatalog, type Level } from '@/lib/catalog';
import { useI18n } from '@/lib/i18n';
import { SpecGrid } from '@/screens/bits';

export default function Find() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { all } = useCatalog();
  const [level, setLevel] = useState<Level | ''>(takeGoal);
  const [spec, setSpec] = useState('');
  const st = !level ? 1 : !spec ? 2 : 3;
  const hits = all.filter((p) => p.level === level && p.key === spec), p = hits[0];
  const more = [...hits.slice(1), ...all.filter((x) => x.key === spec && x.level !== level)].slice(0, 4);
  return (
    <Page t={t('اختر برنامجك', 'Choose your program')} right={st > 1 ? <Link t={t('من البداية', 'Start over')} onPress={() => { setLevel(''); setSpec(''); }} style={{ paddingEnd: 12 }} /> : null} head={<View style={{ paddingHorizontal: 20, paddingBottom: 18 }}><Sq n={3} done={st} big now={false} /></View>} onBack={st > 1 ? () => (spec ? setSpec('') : setLevel('')) : undefined}>
      {!all.length ? <Loading /> : !level ? (
        <>
          <T v="h1" size={23} lh={34} style={{ marginBottom: 16 }}>{t('ما الذي تريد الوصول إليه؟', 'Where do you want to get to?')}</T>
          <Cl g={12}>
            {LEVELS.map((l) => (
              <Tap key={l} onPress={() => setLevel(l)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingEnd: 16, borderRadius: 18, overflow: 'hidden', backgroundColor: c.fld }}>
                <Pic src={PHOTO[LV[l].pic]} pos={LV[l].pos} style={{ width: 116, height: 116 }} />
                <F1><T f="d" size={16.5} lh={25}>{LV[l].goal[lang]}</T><T f="s" size={13.5} lh={21} c="ink3">{LV[l].all[lang]} · {LV[l].dur[lang]}</T></F1>
                <Icon n="arrow-left" s={21} c="brt" />
              </Tap>
            ))}
          </Cl>
        </>
      ) : !spec || !p ? (
        <>
          <T v="h1" size={23} lh={34}>{t('أي مجال أقرب إليك؟', 'Which field is closest to you?')}</T>
          <T c="ink2" style={{ marginTop: 2, marginBottom: 18 }}>{LV[level].all[lang]}</T>
          <SpecGrid items={specsOf(all.filter((x) => x.level === level)).map((x) => ({ k: x.k }))} onPress={setSpec} />
        </>
      ) : (
        <>
          <T v="h1" size={23} lh={34} style={{ marginBottom: 14 }}>{t('نرشّح لك', 'We suggest')}</T>
          <View style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: OX }}>
            <CoverBig p={p} h={190} r={0} />
            <View style={{ backgroundColor: OX, padding: 18 }}>
              <Edge />
              <T v="sm" f="s" c="#eac784">{LV[p.level].one[lang]} · {p.duration}</T>
              <T v="h1" size={22} lh={33} c="#fff">{p.name}</T>
              {p.about ? <T v="sm" c="#ecd9cf" lines={2} style={{ marginTop: 4 }}>{p.about}</T> : null}
              <Rw g={12} style={{ justifyContent: 'space-between', marginTop: 16 }}>{SELLS ? <Price n={p.price} cur={p.currency} size={18} c="#fff" /> : null}<Btn k="g" sm after="arrow-left" t={t('شاهد التفاصيل', 'See the details')} onPress={() => openProgram(p)} style={{ minHeight: 50 }} /></Rw>
            </View>
          </View>
          {more.length ? <><T v="h2" style={{ marginTop: 28, marginBottom: 14 }}>{t(`في مجال ${specName(spec, 'ar')}`, `Also in ${specName(spec, 'en')}`)}</T><Cl g={20}>{more.map((x) => <ProgramRow key={x.id} p={x} />)}</Cl></> : null}
        </>
      )}
    </Page>
  );
}
