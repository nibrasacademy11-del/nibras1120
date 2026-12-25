// A new customer, or the data of one that exists
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, Field, Fields, Label, Note, Page, Phone, Row, Select, T, toast } from '@/kit';
import { COUNTRIES } from '@/lib/countries';
import { api } from '@/lib/api';
import { ltr } from '@/lib/format';
import { STATUS, SOURCES, fileTouch, no2, openFileOf, roleName, useRun, useTeam, type Customer } from '@/lib/team';
import { router } from 'expo-router';
import { Chips, useAssignable } from './sheets';

type Match = { id: string; customerNo: string; name: string; owner?: { name: string } | string | null; canOpen?: boolean; access?: string };
export function CustomerForm({ x }: { x?: Customer }) {
  const { me, big, leads } = useTeam();
  const { busy, run } = useRun();
  const { items } = useAssignable(!x);
  const ct = x?.contact || {};
  const may = (k: string) => !x || x.permissions.canEditSection?.[k] !== false;
  const [f, set] = useState({ nameAr: x?.nameAr || '', nameEn: x?.nameEn || '', phone: ct.phone || '', whatsapp: ct.whatsapp || '', email: ct.email || '', country: x?.country || '', city: ct.city || '', job: ct.job || '', source: x?.source || 'phone', status: 'lead', owner: me?.user.id || '', note: '' });
  const [same, setSame] = useState<Match[]>([]);
  const put = (p: Partial<typeof f>) => set({ ...f, ...p });
  const contact = { phone: f.phone, whatsapp: f.whatsapp, email: f.email.trim(), city: f.city.trim(), job: f.job.trim() };
  // Before the form is filled: is this number already somebody's customer?
  const [phone, mail] = [f.phone, f.email.trim()];
  useEffect(() => {
    if (x || (phone.replace(/\D/g, '').length < 9 && !/^\S+@\S+\.\S+$/.test(mail))) return;
    const wait = setTimeout(() => { api<{ matches: Match[] }>('/api/v2/customers/check-duplicates', { method: 'POST', body: { phone, email: mail } }).then((r) => setSame(r.matches || [])).catch(() => { /* the server checks again when it is saved */ }); }, 700);
    return () => clearTimeout(wait);
  }, [x, phone, mail]);
  const save = async (sure = false) => {
    if (x) {
      const r = await run('save', `/api/v2/customers/${x.id}`, { method: 'PUT', body: { __v: x.__v, nameAr: f.nameAr.trim(), nameEn: f.nameEn.trim(), country: f.country, source: f.source, ...(may('contact') ? { contact } : {}) }, ok: 'اتحفظت البيانات', touch: fileTouch(x.id) });
      if (r) router.back();
      return;
    }
    const r = await run<any>('save', '/api/v2/customers', { body: { nameAr: f.nameAr.trim(), nameEn: f.nameEn.trim(), country: f.country, source: f.source, status: f.status, contact, owner: f.owner || undefined, confirmNotDuplicate: sure || undefined }, touch: ['/api/v2/customers', '/api/v2/my-day'] });
    if (!r) return;
    const id = r.item?.id || r.item?._id;
    if (f.note.trim()) await run('note', `/api/v2/customers/${id}/notes`, { body: { body: f.note.trim() } });
    toast('اتضاف العميل');
    router.back(); setTimeout(() => openFileOf(id), 60);
  };
  const ready = f.nameAr.trim().length > 2 && (x || f.phone.replace(/\D/g, '').length > 7 || f.email.includes('@'));
  return (
    <Page t={x ? 'عدّل بيانات العميل' : 'عميل جديد'} home="/team/customers" foot={<Btn t={x ? 'حفظ' : same.length ? 'ده شخص تاني، ضيفه' : 'حفظ وافتح الملف'} onPress={() => save(same.length > 0)} loading={!!busy} disabled={!ready} style={{ flex: 1 }} />}>
      <Fields>
        <Field label="الاسم" need value={f.nameAr} onChange={(nameAr) => put({ nameAr })} placeholder="محمد أحمد علي حسن" autoComplete="off" />
        <Phone label="الموبايل" need={!x} value={f.phone} onChange={(v) => { put({ phone: v }); setSame([]); }} />
        {!x && !same.length ? <Note icon="info">لو الرقم مسجّل قبل كده هيظهر لك الملف القديم بدل ما يتكرر.</Note> : null}
        {same.length ? <Cl><T f="b" c="bad">في عميل مسجّل بنفس البيانات</T>{same.map((y) => <Row key={y.id} icon="contact" k="bad" t={y.name} s={[ltr(y.customerNo), typeof y.owner === 'string' ? y.owner : y.owner?.name].filter(Boolean).join(' · ')} onPress={() => openFileOf(y.id)} />)}</Cl> : null}
        <Field label="الإيميل" hint="اختياري" ltr type="email" value={f.email} onChange={(email) => put({ email })} />
        {x ? <Phone label="واتساب" hint="لو غير الموبايل" value={f.whatsapp} onChange={(whatsapp) => put({ whatsapp })} /> : null}
        {x ? <Field label="الاسم بالإنجليزي" hint="زي جواز السفر" ltr value={f.nameEn} onChange={(nameEn) => put({ nameEn })} /> : null}
        <Select label="الدولة" title="الدولة" search value={f.country} onChange={(country) => put({ country })} placeholder="اختار الدولة" items={[...(f.country && !COUNTRIES.some((y) => y.ar === f.country) ? [{ k: f.country, t: f.country }] : []), ...COUNTRIES.map((y) => ({ k: y.ar, t: y.ar }))]} />
        {x ? <><Field label="المدينة" value={f.city} onChange={(city) => put({ city })} /><Field label="الوظيفة" value={f.job} onChange={(job) => put({ job })} /></> : null}
        {x ? <Select label="جه منين؟" title="جه منين؟" value={f.source} onChange={(source) => put({ source })} items={no2(SOURCES)} /> : (
          <View><Label t="جه منين؟" /><Chips at={f.source} onPick={(source) => put({ source })} items={[['phone', 'مكالمة'], ['whatsapp', 'واتساب'], ['referral', 'توصية'], ['walk_in', 'زيارة'], ['facebook', 'فيسبوك'], ['instagram', 'إنستجرام'], ['tiktok', 'تيك توك'], ['snapchat', 'سناب شات'], ['other', 'أخرى']]} /></View>
        )}
        {x ? null : <View><Label t="الحالة" /><Chips at={f.status} onPick={(status) => put({ status })} items={[['lead', STATUS.lead[0]], ['interested', STATUS.interested[0]]]} /></View>}
        {!x && (big || leads) && items.length > 1 ? <Select label="الموظف المسؤول" title="العميل مع مين؟" search value={f.owner} onChange={(owner) => put({ owner })} items={items.map((y) => ({ k: y.id, t: y.id === me?.user.id ? `${y.name} (أنا)` : y.name, s: roleName(y.role) }))} /> : null}
        {x ? null : <Field label="ملاحظة" hint="اختياري" lines={3} value={f.note} onChange={(note) => put({ note })} />}
      </Fields>
    </Page>
  );
}
