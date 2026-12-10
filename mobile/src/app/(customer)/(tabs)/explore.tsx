// «البرامج» tab: the academy's programs, and the way to articles, certificate checks and contact
import { router } from 'expo-router';
import { Row, Screen, Title, Button } from '@/components/nibras-ui';
import { Catalog } from '@/components/catalog';
import { useI18n } from '@/lib/i18n';

export default function Explore() {
  const { t } = useI18n();
  return (
    <Screen>
      <Title>{t('programs')}</Title>
      <Row>
        <Button title={t('articles')} kind="ghost" small onPress={() => router.push('/articles')} style={{ flex: 1 }} />
        <Button title={t('verifyTitle')} kind="ghost" small onPress={() => router.push('/verify')} style={{ flex: 1 }} />
      </Row>
      <Catalog />
    </Screen>
  );
}
