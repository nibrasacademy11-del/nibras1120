// Certificates already issued, and where each paper copy is
import { useDeferredValue, useState } from 'react';
import { View } from 'react-native';
import { Btn, Empty, Field, Fields, Find, Gap, Ib, Label, Q, Row, Seg, Sheet, Tag } from '@/kit';
import { API_URL } from '@/lib/api';
import { date, ltr } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { share } from '@/lib/share';
import { openFileOf, useRun, useTeam } from '@/lib/team';
import { Chips } from './sheets';

const PAPER: Record<string, readonly [string, '' | 'ok' | 'go']> = { none: ['ورقية: لسه', ''], printed: ['اتطبعت', 'go'], ready: ['جاهزة للاستلام', 'go'], shipped: ['اتشحنت', 'go'], delivered: ['اتسلمت', 'ok'] };
export function Issued() {
  const { can } = useTeam();
  const [s, setS] = useState('');
  const [at, setAt] = useState('');
  const text = useDeferredValue(s.trim());
  const q = useQuery<{ items: any[]; total: number }>(`/api/v2/certificates?limit=50${at ? `&delivery=${at}` : ''}${text ? `&q=${encodeURIComponent(text)}` : ''}`, { fresh: 30 });
  const [x, setX] = useState<any>(null);
  return (
    <View>
      <Find value={s} onChange={setS} placeholder="رقم الشهادة أو الاسم" /><Gap h={12} />
      <Seg at={at} onPick={setAt} items={[{ k: '', t: 'الكل' }, { k: 'paper_pending', t: 'ورقية ما اتسلمتش' }]} /><Gap h={6} />
      <Q q={q}>{(d) => (d.items.length ? d.items.map((c) => { const [t, k] = PAPER[c.delivery?.paper?.status || 'none'] || PAPER.none; return <Row key={c._id} icon="award" k={c.status === 'Valid' ? 'ok' : 'bad'} t={c.trainee_name} s={`${c.kind === 'module' ? c.field : c.program_name} · ${ltr(c.cert_num)}`} lines={1} end={c.delivery?.paper?.needed === false ? <Tag t="PDF" /> : <Tag t={t} k={k} />} arrow={false} onPress={() => setX(c)} />; }) : <Empty icon="award" t="مفيش شهادات هنا" top={24} />)}</Q>
      {x ? <Cert x={x} onClose={() => setX(null)} may={can('certificates.update')} /> : null}
    </View>
  );
}
const STEP: Record<string, string> = { printed: 'اتطبعت', ready: 'جاهزة للاستلام', shipped: 'اتشحنت', delivered: 'اتسلمت' };
const NEXT: Record<string, string[]> = { none: ['printed'], printed: ['ready', 'shipped', 'delivered'], ready: ['shipped', 'delivered'], shipped: ['delivered'], delivered: [] };
function Cert({ x, onClose, may }: { x: any; onClose: () => void; may: boolean }) {
  const { busy, run } = useRun();
  const [f, set] = useState({ step: '', carrier: '', trackingNo: '', receivedBy: '', note: '' });
  const steps = may && x.status === 'Valid' && x.kind !== 'legacy' && x.delivery?.paper?.needed !== false ? NEXT[x.delivery?.paper?.status || 'none'] || [] : [];
  const touch = ['/api/v2/certificates'];
  return (
    <Sheet open onClose={onClose} t={x.trainee_name} s={`${x.program_name} · ${date(x.issue_date)}`} foot={f.step ? <Btn t="حفظ" loading={busy === 'p'} disabled={f.step === 'delivered' && !f.receivedBy.trim()} style={{ flex: 1 }} onPress={async () => { if (await run('p', `/api/v2/certificates/${x._id}/delivery`, { body: f, ok: `النسخة الورقية ${STEP[f.step]}`, touch })) onClose(); }} /> : undefined}>
      <Row icon="award" k={x.status === 'Valid' ? 'ok' : 'bad'} t={ltr(x.cert_num)} s="رقم الشهادة" arrow={false} end={<Ib n="share-2" s={21} label="شارك لينك التحقق" onPress={() => share(`شهادة ${x.trainee_name} من أكاديمية نبراس\n${API_URL}/pages/ar/verify.html?code=${encodeURIComponent(x.cert_num)}`)} />} />
      {x.customer ? <Row icon="user-round" t="افتح ملف العميل" onPress={() => { onClose(); openFileOf(x.customer._id); }} /> : null}
      {may && x.kind !== 'legacy' ? <Row icon="mail" t={x.delivery?.emailedAt ? 'ابعتها على الإيميل تاني' : 'ابعتها على الإيميل'} s={x.delivery?.emailedAt ? `اتبعتت ${date(x.delivery.emailedAt)}` : undefined} arrow={false} onPress={() => { if (!busy) run('m', `/api/v2/certificates/${x._id}/email`, { ok: 'اتبعتت الشهادة على الإيميل', touch }); }} /> : null}
      {x.delivery?.paper?.status === 'delivered' ? <Row icon="circle-check" k="ok" t="الورقية اتسلمت" s={[x.delivery.paper.receivedBy, x.delivery.paper.deliveredAt ? date(x.delivery.paper.deliveredAt) : ''].filter(Boolean).join(' · ')} arrow={false} /> : null}
      {steps.length ? (
        <Fields>
          <View><Label t="النسخة الورقية" /><Chips at={f.step} onPick={(step) => set({ ...f, step })} items={steps.map((k) => [k, STEP[k]] as const)} /></View>
          {f.step === 'shipped' ? <><Field label="شركة الشحن" value={f.carrier} onChange={(carrier) => set({ ...f, carrier })} /><Field label="رقم الشحنة" ltr value={f.trackingNo} onChange={(trackingNo) => set({ ...f, trackingNo })} /></> : null}
          {f.step === 'delivered' ? <Field label="اسم المستلم" need value={f.receivedBy} onChange={(receivedBy) => set({ ...f, receivedBy })} /> : null}
        </Fields>
      ) : null}
    </Sheet>
  );
}
