// The programs, for visitors who are not signed in (customers see them in their «البرامج» tab)
import { Catalog } from '@/components/catalog';
import { Screen } from '@/components/nibras-ui';
import { ScreenHeader } from '@/components/screen-header';
import { useI18n } from '@/lib/i18n';

export default function CatalogScreen() {
  const { t } = useI18n();
  return (
    <Screen>
      <ScreenHeader title={t('programs')} />
      <Catalog />
    </Screen>
  );
}
