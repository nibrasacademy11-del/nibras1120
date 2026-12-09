// Call and WhatsApp a customer in one tap. Numbers are cleaned the same way as the server
// (a leading 0 means Egypt, 00 means an international prefix).
import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, Pressable, StyleSheet } from 'react-native';
import { Row } from '@/components/nibras-ui';
import { Brand } from '@/constants/brand';

export function waNumber(phone?: string | null, defaultCountry = '20'): string {
  let d = String(phone || '').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = defaultCountry + d.slice(1);
  return d.length >= 10 && d.length <= 15 ? d : '';
}

export function ContactButtons({ phone, whatsapp }: { phone?: string | null; whatsapp?: string | null }) {
  const wa = waNumber(whatsapp || phone);
  const tel = String(phone || '').replace(/[^\d+]/g, '');
  if (!wa && !tel) return null;
  return (
    <Row gap={8}>
      {!!tel && (
        <Pressable accessibilityRole="button" accessibilityLabel="call" onPress={() => Linking.openURL(`tel:${tel}`)} style={[st.btn, { backgroundColor: Brand.primaryLight }]}>
          <Ionicons name="call" size={18} color={Brand.primary} />
        </Pressable>
      )}
      {!!wa && (
        <Pressable accessibilityRole="button" accessibilityLabel="whatsapp" onPress={() => Linking.openURL(`https://wa.me/${wa}`)} style={[st.btn, { backgroundColor: '#e3f5ea' }]}>
          <Ionicons name="logo-whatsapp" size={19} color="#1f9d55" />
        </Pressable>
      )}
    </Row>
  );
}

const st = StyleSheet.create({
  btn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
