import { Btn, Note, PARTNERS, Page, T } from '@/kit';
import { count } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { PartnersGrid } from '@/screens/partners-grid';
import { useTalk } from '@/screens/talk';

export default function Partners() {
  const { t } = useI18n();
  const talk = useTalk();
  return (
    <Page t={t('الاعتماد والشراكة', 'Accreditation')}>
      <T c="ink2">{t(`${count(PARTNERS.length, ['جهة', 'جهتان', 'جهات', 'جهة'])} أكاديمية وحكومية ومعايير جودة تعلنها أكاديمية نبراس.`, `${PARTNERS.length} academic and government bodies and quality standards that Nibras Academy declares.`)}</T>
      <PartnersGrid />
      <Note style={{ marginTop: 24 }}>{t('الاعتراف بأي شهادة يختلف حسب الجهة المانحة والدولة، فتأكد من متطلبات جهة عملك قبل التسجيل.', 'Recognition of any certificate depends on the awarding body and the country. Check what your employer needs before you register.')}</Note>
      <Btn k="s" glyph="wa" t={t('اطلب مستند الاعتماد', 'Ask for the accreditation document')} onPress={() => talk(t('مرحباً نبراس، أرغب في الاطلاع على مستند الاعتماد.', 'Hello Nibras, I would like to see the accreditation document.'))} style={{ marginTop: 14 }} />
    </Page>
  );
}
