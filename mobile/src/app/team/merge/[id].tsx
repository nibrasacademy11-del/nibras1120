// Two files of the same person become one: this file is kept, the other goes into it
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Btn, Field, Gap, Icon, Note, Page, Q, Row, T, ask } from '@/kit';
import { ltr } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { useRun, type Customer } from '@/lib/team';
import { PickCustomer } from '../quote';

export default function Merge() {
  const { id, from, name } = useLocalSearchParams<{ id: string; from?: string; name?: string }>();
  const q = useQuery<{ item: Customer }>(`/api/v2/customers/${id}`, { fresh: 0 });
  const { busy, run } = useRun();
  const [other, setOther] = useState<{ id: string; name: string } | null>(from ? { id: from, name: name || '' } : null);
  const [pick, setPick] = useState(false);
  const [why, setWhy] = useState('نفس العميل');
  const x = q.data?.item;
  const save = async () => {
    if (!await ask({ t: 'تدمج الملفين؟', s: `اللي في ملف ${other?.name} هيتنقل لملف ${x?.nameAr || x?.name}. الدمج ما بيترجعش.`, yes: 'ادمج', bad: true })) return;
    if (await run('merge', `/api/v2/customers/${id}/merge`, { body: { sourceId: other?.id, reason: why.trim(), __v: x?.__v }, ok: 'اتدمج الملفين', touch: ['/api/v2/customers', '/api/v2/my-day'] })) router.back();
  };
  return (
    <Page t="دمج ملفين" home="/team/duplicates" foot={<Btn t="ادمج الملفين" onPress={save} loading={busy === 'merge'} disabled={!other || !why.trim() || !x} style={{ flex: 1 }} />}>
      <Q q={q}>{() => (
        <>
          <Row icon="contact" k="ok" t={x?.nameAr || x?.name} s={`${ltr(x?.customerNo)} · الملف اللي هيفضل`} arrow={false} />
          <Icon n="refresh-cw" s={20} c="ink3" />
          <Row icon="user-round" t={other?.name || 'اختار الملف التاني'} s="اللي هيدخل جواه ويتقفل" onPress={() => setPick(true)} />
          <Gap h={12} /><Field label="السبب" need value={why} onChange={setWhy} /><Gap h={14} />
          <Note icon="info">الملاحظات والمتابعات والمستندات بتتنقل. لو الملف التاني عليه برامج أو مدفوعات، افتحه هو وادمج فيه ده.</Note>
          <T size={14} c="ink3" style={{ marginTop: 8 }}>لو الملفين عليهم مدفوعات، السيستم مش هيسمح بالدمج عشان الإيصالات.</T>
        </>
      )}</Q>
      {pick ? <PickCustomer t="الملف التاني" skip={id} onClose={() => setPick(false)} onPick={(y) => { setOther({ id: y.id, name: `${y.nameAr || y.name} ${y.customerNo}` }); setPick(false); }} /> : null}
    </Page>
  );
}
