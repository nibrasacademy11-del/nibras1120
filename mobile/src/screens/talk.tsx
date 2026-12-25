// Opening WhatsApp, a call or an email from the app
import { Linking } from 'react-native';
import { toast } from '@/kit';
import { useAppConfig } from '@/lib/config';
import { useI18n } from '@/lib/i18n';

export const digits = (p?: string | null) => String(p || '').replace(/[^\d]/g, '').replace(/^00/, '');
export const waLink = (phone?: string | null, text = '') => `https://wa.me/${digits(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export async function openUrl(url: string, fail = 'تعذّر فتح التطبيق المطلوب على هذا الهاتف.') { try { await Linking.openURL(url); } catch { toast(fail, true); } }
export const call = (phone?: string | null) => openUrl(`tel:${String(phone || '').replace(/[^\d+]/g, '')}`);
export const mailTo = (to: string, subject = '') => openUrl(`mailto:${to}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`);

// The academy's customer service
export function useTalk() {
  const { whatsapp } = useAppConfig();
  const { t } = useI18n();
  return (text?: string) => openUrl(waLink(whatsapp, text ?? t('مرحباً نبراس، أرغب في الاستفسار عن البرامج.', 'Hello Nibras, I would like to ask about the programs.')));
}
