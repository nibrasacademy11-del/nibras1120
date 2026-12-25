// A payment statement or a price quote with the academy's stamp. The PDF page is the CRM's own.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, Empty, Field, Fields, Find, Gap, Ib, Loading, Page, Phone, Row, Rw, Seg, Sheet, T } from '@/kit';
import { ltr, money, norm } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { copy, share } from '@/lib/share';
import { sums, useRun, type Customer, type Sum } from '@/lib/team';
import { digits, openUrl, waLink } from '@/screens/talk';
import { Num, amountOf } from '@/screens/team/file-money';
import type { Prog } from './enroll/[id]';

type Made = { no: string; name: string; phone: string; kind: string; totals: Sum[]; url: string };
export default function Quote() {
  const p = useLocalSearchParams<{ id?: string; name?: string }>();
  const { busy, run } = useRun();
  const [f, set] = useState({ kind: 'quote', customer: p.id || '', name: p.name || '', phone: '', to: '', note: '', off: '', days: '7' });
  const [progs, setProgs] = useState<{ p: Prog; pdf: boolean }[]>([]);
  const [pick, setPick] = useState<'' | 'customer' | 'program'>('');
  const [made, setMade] = useState<Made | null>(null);
  const quote = f.kind === 'quote';
  const save = async () => {
    const r = await run<{ item: any; verifyUrl: string }>('save', '/api/v2/issued-documents', { body: { kind: f.kind, customer: f.customer || undefined, name: f.name.trim(), phone: f.phone, programs: progs.map((x) => x.p._id), pdf: progs.filter((x) => x.pdf).map((x) => x.p._id), discountPercent: amountOf(f.off), validDays: amountOf(f.days) || 7, addressedTo: f.to.trim(), note: f.note.trim() }, touch: ['/api/v2/issued-documents', ...(f.customer ? [`/api/v2/customers/${f.customer}`] : [])] });
    if (r) setMade({ no: r.item.no, name: r.item.name, phone: r.item.phone || '', kind: r.item.kind, totals: r.item.totals || [], url: r.verifyUrl });
  };
  if (made) {
    const text = made.kind === 'quote' ? `أهلاً ${made.name}، ده عرض السعر من أكاديمية نبراس رقم ${made.no} بإجمالي ${sums(made.totals)}:\n${made.url}` : `إفادة بالمدفوعات من أكاديمية نبراس رقم ${made.no}:\n${made.url}`;
    return (
      <Page t={made.kind === 'quote' ? 'عرض السعر جاهز' : 'الإفادة جاهزة'} home="/team/today" foot={<Btn t="شاركه مع العميل" icon="share-2" onPress={() => share(text)} style={{ flex: 1 }} />}>
        <Row icon="circle-check" k="ok" t={ltr(made.no)} s={`${made.name} · ${sums(made.totals)}`} arrow={false} end={<Ib n="copy" s={20} label="نسخ اللينك" onPress={() => copy(made.url, 'اتنسخ اللينك')} />} />
        <Row icon="external-link" t="افتح صفحة المستند" s="منها تتأكد من البيانات" onPress={() => openUrl(made.url)} />
        {made.phone ? <Row glyph="wa" k="ok" t="ابعته واتساب" s={ltr(made.phone)} onPress={() => openUrl(waLink(made.phone, text))} /> : null}
        <T size={14} c="ink3" style={{ marginTop: 12 }}>نسخة الـ PDF المختومة بتتحمّل من الـ CRM على الكمبيوتر، من «الإفادات وعروض الأسعار».</T>
      </Page>
    );
  }
  const ready = quote ? (f.customer || (f.name.trim() && digits(f.phone).length > 7)) && progs.length : !!f.customer;
  return (
    <Page t="إفادة أو عرض سعر" home="/team/today" foot={<Btn t={quote ? 'اعمل عرض السعر' : 'اعمل الإفادة'} onPress={save} loading={busy === 'save'} disabled={!ready} style={{ flex: 1 }} />}>
      <Seg at={f.kind} onPick={(kind) => set({ ...f, kind })} items={[{ k: 'quote', t: 'عرض سعر' }, { k: 'statement', t: 'إفادة مالية' }]} />
      <Gap h={16} />
      <Row icon="user-round" t={f.name || 'اختار العميل'} s={f.customer ? 'العميل' : quote ? 'أو اكتب اسمه ورقمه تحت' : 'الإفادة بتتعمل من مدفوعاته المؤكدة'} onPress={() => setPick('customer')} />
      <Gap h={8} />
      <Fields>
        {quote ? (
          <>
            {!f.customer ? <><Field label="الاسم" need value={f.name} onChange={(name) => set({ ...f, name })} /><Phone label="الموبايل" need value={f.phone} onChange={(phone) => set({ ...f, phone })} /></> : null}
            <View>
              {progs.map((x, i) => (
                <Cl key={x.p._id}>
                  <Row icon="graduation-cap" k="br" t={x.p.titleAr} lines={2} s={money(x.pdf ? x.p.pdfPrice : Math.round(x.p.price * (1 - (x.p.discountPercent || 0) / 100)), x.p.currency)} arrow={false} end={<Ib n="x" s={20} label="شيله" onPress={() => setProgs(progs.filter((_, j) => j !== i))} />} />
                  {x.p.pdfPrice > 0 ? <Seg at={x.pdf ? 'pdf' : 'paper'} onPick={(k) => setProgs(progs.map((y, j) => (j === i ? { ...y, pdf: k === 'pdf' } : y)))} items={[{ k: 'paper', t: 'مطبوعة وتوصيل' }, { k: 'pdf', t: 'PDF فقط' }]} /> : null}
                </Cl>
              ))}
              <Btn k="s" icon="plus" t={progs.length ? 'برنامج تاني' : 'اختار البرنامج'} onPress={() => setPick('program')} style={{ marginTop: 8 }} />
            </View>
            <Rw g={12} style={{ alignItems: 'flex-end' }}><Num label="خصم %" value={f.off} onChange={(off) => set({ ...f, off })} /><Num label="صالح كام يوم" value={f.days} onChange={(days) => set({ ...f, days })} /></Rw>
          </>
        ) : <Field label="الجهة الموجّه إليها" hint="اختياري" value={f.to} onChange={(to) => set({ ...f, to })} placeholder="إدارة الموارد البشرية" />}
        <Field label="ملاحظة" hint="اختياري" lines={2} value={f.note} onChange={(note) => set({ ...f, note })} />
      </Fields>
      {pick === 'customer' ? <PickCustomer onClose={() => setPick('')} onPick={(x) => { set({ ...f, customer: x.id, name: x.nameAr || x.name }); setPick(''); }} /> : null}
      {pick === 'program' ? <PickProgram onClose={() => setPick('')} skip={progs.map((x) => x.p._id)} onPick={(x) => { setProgs([...progs, { p: x, pdf: false }]); setPick(''); }} /> : null}
    </Page>
  );
}
export function PickCustomer({ onClose, onPick, skip, t = 'اختار العميل' }: { onClose: () => void; onPick: (x: Customer) => void; skip?: string; t?: string }) {
  const [s, setS] = useState('');
  const q = useQuery<{ items: Customer[] }>(`/api/v2/customers?limit=20${s.trim().length > 1 ? `&q=${encodeURIComponent(s.trim())}` : ''}`, { fresh: 30 });
  return (
    <Sheet open onClose={onClose} t={t} full>
      <Find value={s} onChange={setS} placeholder="اسم، موبايل، أو رقم العميل" />
      {!q.data ? <Loading h={200} /> : q.data.items.filter((x) => x.id !== skip).map((x) => <Row key={x.id} icon="user-round" t={x.nameAr || x.name} s={ltr(x.customerNo)} arrow={false} onPress={() => onPick(x)} />)}
      {q.data && !q.data.items.length ? <Empty t="مفيش عميل بالبيانات دي" /> : null}
    </Sheet>
  );
}
function PickProgram({ onClose, onPick, skip }: { onClose: () => void; onPick: (x: Prog) => void; skip: string[] }) {
  const [s, setS] = useState('');
  const q = useQuery<{ items: Prog[] }>('/api/v2/programs?limit=300', { fresh: 600 });
  const l = (q.data?.items || []).filter((x) => !skip.includes(x._id) && norm(`${x.titleAr} ${x.titleEn}`).includes(norm(s)));
  return (
    <Sheet open onClose={onClose} t="اختار البرنامج" full>
      <Find value={s} onChange={setS} placeholder="ابحث باسم البرنامج" />
      {!q.data ? <Loading h={200} /> : l.map((x) => <Row key={x._id} icon="graduation-cap" t={x.titleAr} lines={2} s={money(x.price, x.currency)} arrow={false} onPress={() => onPick(x)} />)}
      {q.data && !l.length ? <Empty t="مفيش برنامج بالاسم ده" /> : null}
    </Sheet>
  );
}
