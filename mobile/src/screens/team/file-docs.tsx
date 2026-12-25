import { useState } from 'react';
import { Image, View } from 'react-native';
import { Btn, Check, Fail, Field, Fields, FileBox, Icon, Loading, Select, Sheet, T, Tap, toast, useFile, useTheme } from '@/kit';
import { errorText, upload, type Picked } from '@/lib/api';
import { date } from '@/lib/format';
import { touch, useQuery } from '@/lib/query';
import { openFile } from '@/lib/share';
import { DOCS, fileTouch, no2, useTeam, type Customer } from '@/lib/team';

type Doc = { _id: string; title: string; category: string; visibleToCustomer: boolean; updatedAt: string; current: { version: number; filename: string; mimetype?: string } };
export function FileDocs({ x }: { x: Customer }) {
  const { c } = useTheme();
  const { can } = useTeam();
  const q = useQuery<{ items: Doc[] }>(`/api/v2/customers/${x.id}/documents`, { fresh: 30 });
  const [add, setAdd] = useState(false);
  const [busy, setBusy] = useState('');
  const show = async (d: Doc) => { if (busy) return; setBusy(d._id); try { await openFile(`/api/v2/documents/${d._id}/versions/${d.current.version}`, d.current.filename || d.title, d.current.mimetype); } catch (e) { toast(errorText(e, 'ar'), true); } finally { setBusy(''); } };
  if (!q.data) return q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading h={200} />;
  const box = { flexGrow: 1, flexBasis: '46%', maxWidth: '50%', minHeight: 136, padding: 14, borderRadius: 18, justifyContent: 'flex-end' as const, gap: 1 };
  const mayAdd = can('customer_documents.create') && x.permissions.canEdit;
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {q.data.items.map((d) => (
          <Tap key={d._id} onPress={() => show(d)} accessibilityLabel={`افتح ${d.title}`} style={[box, { backgroundColor: c.fld, opacity: busy === d._id ? 0.5 : 1 }]}>
            <View style={{ flex: 1 }}><Icon n={(DOCS[d.category] || DOCS.other)[1]} s={30} c="brt" /></View>
            <T f="b" lines={2}>{d.title || (DOCS[d.category] || DOCS.other)[0]}</T><T size={13} lh={20} c="ink3" lines={1}>{busy === d._id ? 'بيتفتح…' : date(d.updatedAt)}{d.visibleToCustomer ? ' · ظاهر للعميل' : ''}</T>
          </Tap>
        ))}
        {mayAdd ? <Tap onPress={() => setAdd(true)} accessibilityLabel="مستند جديد" style={[box, { borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.ink3 }]}><View style={{ flex: 1 }}><Icon n="plus" s={30} c="brt" /></View><T f="b">مستند جديد</T><T size={13} lh={20} c="ink3">صوّر أو ارفع</T></Tap> : null}
      </View>
      {!q.data.items.length && !mayAdd ? <T c="ink3">مفيش مستندات.</T> : null}
      <AddDoc x={x} open={add} onClose={() => setAdd(false)} />
    </View>
  );
}
function AddDoc({ x, open, onClose }: { x: Customer; open: boolean; onClose: () => void }) {
  const [f, set] = useState({ category: 'identity', title: '', seen: false });
  const [file, setFile] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!file) return;
    setBusy(true);
    try { await upload(`/api/v2/customers/${x.id}/documents`, file, { title: f.title.trim() || DOCS[f.category][0], category: f.category, visibleToCustomer: String(f.seen) }); toast('اترفع المستند'); touch(...fileTouch(x.id)); setFile(null); set({ ...f, title: '' }); onClose(); } catch (e) { toast(errorText(e, 'ar'), true); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} t="مستند جديد" s={x.nameAr || x.name} foot={<Btn t="ارفع المستند" onPress={send} loading={busy} disabled={!file} style={{ flex: 1 }} />}>
      <Fields>
        <Select label="نوع المستند" title="نوع المستند" value={f.category} onChange={(category) => set({ ...f, category })} items={no2(DOCS as any)} />
        <DocFile file={file} set={setFile} />
        <Field label="الاسم" hint="اختياري" value={f.title} onChange={(title) => set({ ...f, title })} placeholder={DOCS[f.category][0]} />
        <Check on={f.seen} onPress={() => set({ ...f, seen: !f.seen })} label="يظهر للعميل في حسابه"><T>يظهر للعميل في حسابه</T></Check>
      </Fields>
    </Sheet>
  );
}
// A picture or a PDF, taken or chosen, with its picture shown
export function DocFile({ file, set, t = 'صوّر المستند أو اختاره', s = 'صورة أو PDF لحد 10 ميجا' }: { file: Picked | null; set: (f: Picked | null) => void; t?: string; s?: string }) {
  const f = useFile(set);
  return <View><FileBox file={file} onPick={f.open} onClear={() => set(null)} t={t} s={s} />{file && file.mime.startsWith('image/') ? <Image source={{ uri: file.uri }} accessibilityLabel="صورة الملف" style={{ width: '100%', height: 190, borderRadius: 16, marginTop: 10 }} resizeMode="cover" /> : null}{f.sheet}</View>;
}
