// A message to the academy from any of the app's forms: it lands where the website's messages do
import { useState } from 'react';
import { toast } from '@/kit';
import { api, errorText } from './api';
import { useI18n } from './i18n';
import { useSession } from './session';

export type Inquiry = { name: string; phone: string; email?: string; country?: string; inquiryType: string; programOrService?: string; subject?: string; message: string };
export function useInquiry() {
  const { lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const send = async (b: Inquiry) => {
    setBusy(true);
    try { await api('/api/inquiries', { method: 'POST', body: { ...b, name: b.name.trim(), phone: b.phone.trim(), message: b.message.trim() } }); return true; } catch (e) { toast(errorText(e, lang), true); return false; } finally { setBusy(false); }
  };
  return { busy, send };
}
// Name and number: the account's own when signed in, so nobody types them twice
export function useWho() {
  const { me } = useSession();
  const [name, setName] = useState(me?.user.name || '');
  const [phone, setPhone] = useState(me?.user.phone || '');
  return { name, setName, phone, setPhone, email: me?.user.email, ok: name.trim().length > 1 && phone.replace(/\D/g, '').length > 6 };
}
