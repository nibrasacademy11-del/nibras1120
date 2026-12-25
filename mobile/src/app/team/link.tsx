// The person's own sign-up link, as a code to scan and as words to send
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Clock, Ib, INKD, Loading, Row, T, goBack } from '@/kit';
import { date, ltr, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { copy, share } from '@/lib/share';
import { openFileOf, useTeam } from '@/lib/team';
import { Qr } from '@/screens/qr';
import type { Referral } from './(tabs)/me';

export default function MyLink() {
  const { top, bottom } = useSafeAreaInsets();
  const { me } = useTeam();
  const q = useQuery<Referral>('/api/v2/me/referral', { fresh: 60 });
  const r = q.data;
  const send = (url: string) => share(`أهلاً بك في أكاديمية نبراس للتدريب. معك ${me?.user.name}.\nسجّل من هنا وأتابع معك خطوة بخطوة:\n${url}`);
  return (
    <View style={{ flex: 1, backgroundColor: INKD }}>
      <Clock light />
      <View style={{ paddingTop: top + 6, paddingHorizontal: 12, flexDirection: 'row' }}><Ib n="chevron-right" s={26} kind="o" label="رجوع" onPress={() => goBack('/team/me')} /></View>
      {!r ? <Loading /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 14, paddingBottom: bottom + 28, alignItems: 'center' }}>
          <T v="h1" c="#fff" center>لينكي الخاص</T>
          <T c="#ecd9cf" center style={{ marginTop: 2, marginBottom: 20 }}>أي حد يسجّل منه يتسجّل باسمك ويوصلك تنبيه.</T>
          <View style={{ padding: 18, borderRadius: 26, backgroundColor: '#fff' }}><Qr text={r.url} s={196} /></View>
          <T f="s" c="#fff" center style={{ marginTop: 16, marginBottom: 18 }}>{ltr(r.url.replace(/^https?:\/\/(www\.)?/, ''))}</T>
          <Btn k="g" icon="share-2" t="شارك اللينك" onPress={() => send(r.url)} style={{ alignSelf: 'stretch' }} />
          <Btn k="w" icon="file-text" t="شارك لينك استمارة التسجيل" onPress={() => send(r.formUrl)} style={{ alignSelf: 'stretch', marginTop: 10 }} />
          <Btn k="w" icon="copy" t="انسخ اللينك" onPress={() => copy(r.url, 'اتنسخ اللينك')} style={{ alignSelf: 'stretch', marginTop: 10 }} />
          {r.recent.length ? (
            <View style={{ alignSelf: 'stretch', marginTop: 24, padding: 16, borderRadius: 22, backgroundColor: '#2b1218' }}>
              <T v="h3" c="#fff">آخر اللي سجّلوا منه ({num(r.total)})</T>
              {r.recent.map((x) => <Row key={x._id} lead={<View style={{ width: 11, height: 11, backgroundColor: '#eac784' }} />} t={<T f="b" c="#fff" lines={1}>{x.nameAr}</T> as any} s={<T size={13.5} c="#d9c4b8">{date(x.createdAt)}</T> as any} arrow={false} onPress={x.stillMine ? () => openFileOf(x._id) : undefined} />)}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}
