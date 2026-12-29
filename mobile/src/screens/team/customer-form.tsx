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

type Match = { id: string; customerNo: string; name: string; owner?: { name: string } | null; from: string[]; strong?: boolean };
type Taken = { matches: Match[]; canConfirm: boolean };
const NONE: Taken = { matches: [], canConfirm: false };
const WHAT: Record<string, string> = { phone: 'الموبايل', phone2: 'الرقم التاني', whatsapp: 'الواتساب', email: 'الإيميل', nationalId: 'رقم الهوية', passport: 'الجواز' };
export function CustomerForm({ x }: { x?: Customer }) {
  const { me, big, leads } = useTeam();
  const { busy, run } = useRun();
  const { items } = useAssignable(!x);
  const ct = x?.contact || {};
  const may = (k: string) => !x || x.permissions.canEditSection?.[k] !== false;
  const [f, set] = useState({ nameAr: x?.nameAr || '', nameEn: x?.nameEn || '', phone: ct.phone || '', whatsapp: ct.whatsapp || '', email: ct.email || '', country: x?.country || '', city: ct.city || '', job: ct.job || '', source: x?.source || 'phone', status: 'lead', owner: me?.user.id || '', note: '' });
  const [taken, setTaken] = useState<Taken>(NONE);
  // an answer belongs to what was typed when it was asked

  const put = (p: Partial<typeof f>) => set({ ...f, ...p });
  const contact = { phone: f.phone, whatsapp: f.whatsapp, email: f.email.trim(), city: f.city.trim(), job: f.job.trim() };
  // Before the form is filled: is this number already somebody's customer?
  // In a file being edited only what changed is asked about.
  const changed = (now: string, was?: string) => (now.trim() === (was || '').trim() ? '' : now.trim());
  const typed = JSON.stringify({ phone: changed(f.phone, ct.phone), whatsapp: changed(f.whatsapp, ct.whatsapp), email: changed(f.email, ct.email), excludeId: x?.id });
  const [askedFor, setAskedFor] = useState('');
  useEffect(() => {
    const b = JSON.parse(typed) as { phone: string; whatsapp: string; email: string };
    if (![b.phone, b.whatsapp].some((v) => v.replace(/\D/g, '').length >= 8) && !/^\S+@\S+\.\S{2,}$/.test(b.email)) return;
    let live = true;
    const wait = setTimeout(() => { api<Taken>('/api/v2/customers/check-duplicates', { method: 'POST', body: b }).then((r) => { if (live) { setTaken({ matches: r.matches || [], canConfirm: !!r.canConfirm }); setAskedFor(typed); } }).catch(() => { /* the server checks again when it is saved */ }); }, 500);
    return () => { live = false; clearTimeout(wait); };
  }, [typed]);
  const same = askedFor === typed ? taken.matches : [];
  const strong = same.some((y) => y.strong), main = same.some((y) => y.from.includes('phone') || y.from.includes('email'));
  // Somebody else's number: a leader may still add a relative who shares it, an employee may not
  const barred = strong || (!taken.canConfirm && (x ? main : same.length > 0));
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
    <Page t={x ? 'عدّل بيانات العميل' : 'عميل جديد'} home="/team/customers" foot={<Btn t={x ? 'حفظ' : barred ? 'موجود قبل كده' : same.length ? 'ده شخص تاني، ضيفه' : 'حفظ وافتح الملف'} onPress={() => save(same.length > 0)} loading={!!busy} disabled={!ready || barred} style={{ flex: 1 }} />}>
      <Fields>
        <Field label="الاسم" need value={f.nameAr} onChange={(nameAr) => put({ nameAr })} placeholder="محمد أحمد علي حسن" autoComplete="off" />
        <Phone label="الموبايل" need={!x} value={f.phone} onChange={(v) => put({ phone: v })} />
        {!x && !same.length ? <Note icon="info">لو الرقم أو الإيميل موجود قبل كده هيظهر لك هنا على طول، ومع مين.</Note> : null}
        {same.length ? <Cl>{same.map((y) => <View key={y.id}><T f="b" c="bad">{`${y.from.map((k) => WHAT[k] || k).join(' و')} ده موجود قبل كده`}</T><Row icon="contact" k="bad" t={y.name} s={[ltr(y.customerNo), y.owner?.name ? `مع ${y.owner.name}` : 'من غير موظف'].join(' · ')} onPress={() => openFileOf(y.id)} /></View>)}
          <T size={14} lh={23} c="ink2">{strong ? 'رقم الهوية ده لعميل تاني.' : barred ? (x ? 'مش هينفع تكتب رقم أو إيميل عميل تاني هنا. لو الاتنين بيستخدموه، خلي قائد فريقك يعدّله.' : 'العميل متسجل، فمش هينفع يتسجل تاني. لو ده شخص تاني بنفس الرقم، زي أخوه أو ابنه، خلي قائد فريقك يضيفه.') : x ? 'اتأكد إن الرقم أو الإيميل مكتوب صح قبل ما تحفظ.' : 'لو ده شخص تاني بنفس الرقم، زي أخوه أو ابنه، تقدر تعمل له ملف.'}</T></Cl> : null}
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
