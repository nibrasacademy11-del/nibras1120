import * as Application from 'expo-application';
import { useState } from 'react';
import { Btn, Page, Phone, Row, Sheet, T } from '@/kit';
import { ltr } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, useRun } from '@/lib/team';
import { Lab } from '@/screens/bits';
import { LookSeg, SecurityRows } from '@/screens/security';

export default function TeamSettings() {
  const q = useQuery<{ whatsapp: string; mailbox: { address: string } | null }>('/api/v2/me/contact', { fresh: 60 });
  const { busy, run } = useRun();
  const [wa, setWa] = useState<string | null>(null);
  const save = async () => { if (await run('wa', '/api/v2/me/whatsapp', { method: 'PUT', body: { whatsapp: (wa || '').replace(/\D/g, '') }, ok: 'اتحفظ رقم الواتساب', touch: ['/api/v2/me/contact'] })) setWa(null); };
  return (
    <Page t="الإعدادات والأمان" home="/team/me">
      <Lab t="المظهر" first /><LookSeg />
      <Lab t="التواصل مع العملاء" />
      <Row glyph="wa" t="رقم واتساب الشغل" s={q.data?.whatsapp ? ltr(`+${q.data.whatsapp.replace(/^\+/, '')}`) : 'لسه ما اتحددش'} onPress={() => setWa(q.data?.whatsapp ? `+${q.data.whatsapp.replace(/^\+/, '')}` : '')} />
      {q.data?.mailbox ? <Row icon="mail" t="إيميل الشغل" s={ltr(q.data.mailbox.address)} arrow={false} /> : null}
      <Lab t="الأمان" /><SecurityRows />
      <Lab t="التنبيهات" /><Row icon="bell" t="إعدادات التنبيهات" onPress={() => go('/team/alert-settings')} />
      <T v="sm" c="ink3" center style={{ paddingTop: 22 }}>نبراس، الإصدار {Application.nativeApplicationVersion || '1.0.0'}</T>
      <Sheet open={wa !== null} onClose={() => setWa(null)} t="رقم واتساب الشغل" s="العملاء بيشوفوه في رسايلك." foot={<Btn t="حفظ" onPress={save} loading={busy === 'wa'} style={{ flex: 1 }} />}><Phone label="الرقم" value={wa || ''} onChange={setWa} /></Sheet>
    </Page>
  );
}
