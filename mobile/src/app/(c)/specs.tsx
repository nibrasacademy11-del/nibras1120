import { Page, T } from '@/kit';
import { specsOf, useCatalog } from '@/lib/catalog';
import { useI18n } from '@/lib/i18n';
import { SpecGrid } from '@/screens/bits';

export default function Specialties() {
  const { t } = useI18n();
  const items = specsOf(useCatalog().all);
  return (
    <Page t={t('التخصصات', 'Specialties')}>
      <T c="ink2" style={{ marginBottom: 16 }}>{t(`${items.length} مجالاً مهنياً. اختر مجالك لترى برامجه في كل المستويات.`, `${items.length} fields. Choose yours to see its programs at every level.`)}</T>
      <SpecGrid items={items} />
    </Page>
  );
}
