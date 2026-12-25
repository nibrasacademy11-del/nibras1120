// The camera looking for one QR code
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Clock, Ib, INKD, T, buzz } from '@/kit';
import { useI18n } from '@/lib/i18n';

export function Scanner({ t: title, s, onCode, onClose }: { t: string; s?: string; onCode: (text: string) => void; onClose: () => void }) {
  const { t } = useI18n();
  const { top, bottom } = useSafeAreaInsets();
  const [may, ask] = useCameraPermissions();
  const got = useRef(false);
  const corner = (o: object) => <View style={[{ position: 'absolute', width: 44, height: 44, borderColor: '#eac784' }, o]} />;
  return (
    <View style={{ flex: 1, backgroundColor: INKD }}>
      <Clock light />
      {may?.granted ? <CameraView style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { if (got.current || !data) return; got.current = true; buzz(); onCode(String(data)); setTimeout(() => { got.current = false; }, 2500); }} /> : null}
      <View style={{ paddingTop: top + 6, paddingHorizontal: 12, flexDirection: 'row' }}><Ib n="x" s={25} kind="o" label={t('إغلاق', 'Close')} onPress={onClose} /></View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        {may && !may.granted ? (
          <>
            <T v="h2" c="#fff" center>{t('اسمح باستخدام الكاميرا', 'Allow the camera')}</T>
            <T c="#d9c4b8" center style={{ marginTop: 4, marginBottom: 18 }}>{t('نستخدمها لمسح الرمز فقط، ولا نحفظ أي صورة.', 'It only scans the code; no picture is kept.')}</T>
            <Btn k="g" t={may.canAskAgain ? t('السماح', 'Allow') : t('افتح الإعدادات', 'Open settings')} onPress={() => (may.canAskAgain ? ask() : Linking.openSettings())} style={{ minWidth: 200 }} />
          </>
        ) : (
          <View style={{ width: 250, height: 250 }}>
            {corner({ top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5 })}{corner({ top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5 })}{corner({ bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5 })}{corner({ bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5 })}
          </View>
        )}
      </View>
      <View style={{ paddingHorizontal: 24, paddingTop: 18, paddingBottom: Math.max(bottom, 16) + 12, backgroundColor: 'rgba(30,10,14,.82)' }}><T v="h3" c="#fff" center>{title}</T>{s ? <T c="#d9c4b8" center>{s}</T> : null}</View>
    </View>
  );
}
