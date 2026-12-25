import { router } from 'expo-router';
import { Btn, Cl, Page, ProgramRow, Void } from '@/kit';
import { seePrograms, setBrowse } from '@/lib/browse';
import { useCatalog, type Program } from '@/lib/catalog';
import { useI18n } from '@/lib/i18n';
import { useFavs } from '@/lib/saved';

export default function Saved() {
  const { t } = useI18n();
  const { byId } = useCatalog();
  const list = useFavs().map((id) => byId.get(id)).filter((p): p is Program => !!p);
  return (
    <Page t={t('المفضلة', 'Saved')}>
      {list.length ? (
        <>
          <Cl g={20} style={{ paddingTop: 8 }}>{list.map((p) => <ProgramRow key={p.id} p={p} />)}</Cl>
          {list.length > 1 ? <Btn k="s" icon="git-compare" t={t('قارن بين المفضلة', 'Compare the saved ones')} onPress={() => { setBrowse({ compare: list.slice(0, 3).map((p) => p.id) }); router.push('/compare' as any); }} style={{ marginTop: 26 }} /> : null}
        </>
      ) : <Void icon="heart" t={t('لم تحفظ برامج بعد', 'Nothing saved yet')} s={t('اضغط على القلب بجوار أي برنامج، وستجده هنا.', 'Press the heart beside any program, and it will be here.')}><Btn t={t('تصفّح البرامج', 'Browse the programs')} onPress={() => seePrograms()} /></Void>}
    </Page>
  );
}
