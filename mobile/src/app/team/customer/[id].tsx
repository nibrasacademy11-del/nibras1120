// One customer: who they are, their money, programmes, documents and everything that happened with them
import { useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Body, Cl, Clock, F1, Fail, Glyph, INK, Ib, Icon, Loading, Page, Row, Rw, Sheet, T, Tabs, Tag, Tap, ask, goBack, useTheme, type IconName } from '@/kit';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { date, ltr } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { STATUS, fileTouch, go, useRun, useTeam, type Customer } from '@/lib/team';
import { DeleteSheet } from '@/screens/team/account-sheets';
import { PayLinkSheet } from '@/screens/team/pay-link';
import { FileDocs } from '@/screens/team/file-docs';
import { FileLog } from '@/screens/team/file-log';
import { FileMoney } from '@/screens/team/file-money';
import { FilePrograms } from '@/screens/team/file-programs';
import { FileSummary } from '@/screens/team/file-summary';
import { Ini } from '@/screens/team/parts';
import { AskSheet, LogSheet, MailSheet, MoveSheet, TaskSheet, WaSheet, WhySheet } from '@/screens/team/sheets';
import { call } from '@/screens/talk';

type Tab = 'summary' | 'money' | 'programs' | 'docs' | 'log';
// the CRM's own names of the tabs, in links that come from alerts
const FROM: Record<string, Tab> = { financial: 'money', finance: 'money', enrollments: 'programs', programs: 'programs', documents: 'docs', docs: 'docs', timeline: 'log', notes: 'log', communications: 'log', log: 'log', money: 'money' };
type Open = '' | 'wa' | 'mail' | 'log' | 'task' | 'move' | 'more' | 'stat' | 'lost' | 'ask' | 'archive' | 'pay' | 'del';

export default function CustomerFile() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const q = useQuery<{ item: Customer }>(`/api/v2/customers/${id}`, { fresh: 15 });
  if (!q.data) return <Page t="ملف العميل" home="/team/customers">{q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading h={420} />}</Page>;
  return <File key={id} x={q.data.item} first={FROM[tab || ''] || 'summary'} q={q} />;
}
function Act({ icon, t, onPress, off }: { icon: ReactNode; t: string; onPress: () => void; off?: boolean }) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} disabled={off} accessibilityLabel={t} style={{ flex: 1, alignItems: 'center', opacity: off ? 0.4 : 1 }}>
      <View style={{ width: '100%', height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ik2 }}>{icon}</View>
      <T f="s" size={13} lh={21} c="#dfcdc8" center>{t}</T>
    </Tap>
  );
}
function File({ x, first, q }: { x: Customer; first: Tab; q: { refreshing: boolean; refresh: () => void } }) {
  const { c } = useTheme();
  const { can, big, leads, role } = useTeam();
  const { top } = useSafeAreaInsets();
  const { busy, run } = useRun();
  const [tab, setTab] = useState<Tab>(first);
  const [open, set] = useState<Open>('');
  const who = { id: x.id, name: x.nameAr || x.name };
  const P = x.permissions || ({ sections: {} } as Customer['permissions']);
  const inFile = x.access === 'full' || x.access === 'shared' || Object.values(P.sections || {}).some(Boolean);
  const [st, k] = STATUS[x.status] || STATUS.lead;
  const next = (o: Open) => { set(''); setTimeout(() => set(o), 260); };
  const status = async (to: string, lostReason = '') => run('stat', `/api/v2/customers/${x.id}`, { method: 'PUT', body: { __v: x.__v, status: to, ...(lostReason ? { lostReason } : {}) }, ok: `الحالة بقت «${STATUS[to][0]}»`, touch: fileTouch(x.id) });
  const tabs: { k: Tab; t: string }[] = [{ k: 'summary', t: 'الملخص' }, ...(P.sections.financial && can('customer_financial.view') ? [{ k: 'money' as Tab, t: 'الفلوس' }] : []), ...(can('enrollments.view') ? [{ k: 'programs' as Tab, t: 'البرامج' }] : []), ...(P.sections.documents ? [{ k: 'docs' as Tab, t: 'المستندات' }] : []), { k: 'log', t: 'السجل' }];
  const at = tabs.some((y) => y.k === tab) ? tab : 'summary';
  const icon = (n: IconName) => <Icon n={n} s={21} c="#f0d29a" />;
  const gone = !!x.erasedAt;
  const canPay = (big || leads) && !gone && !!P.sections?.contact && (P.canEditSection?.financial || can('payments.update', 'all'));
  const canMove = can('customers.manage') && P.canManage && (role !== 'employee');
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Body refresh={q} bottom={40}>
        <View style={{ ...INK, paddingTop: top + 6, paddingHorizontal: 20, paddingBottom: 18 }}>
          <Clock light />
          <Rw style={{ marginHorizontal: -10, justifyContent: 'space-between' }}><Ib n="chevron-right" s={26} kind="w" box={44} label="رجوع" onPress={() => goBack('/team/customers')} />{inFile && !gone ? <Ib n="ellipsis" s={24} kind="w" label="المزيد" onPress={() => set('more')} /> : <View />}</Rw>
          <Rw g={14} style={{ marginTop: 10 }}>
            <Ini n={x.name} k="gd" s={60} />
            <F1><T f="d" size={21} lh={31} c="#fff" lines={2} accessibilityRole="header">{x.nameAr || x.name}</T><Rw g={8} style={{ marginTop: 2, flexWrap: 'wrap' }}><T size={14} c="#dfcdc8">{ltr(x.customerNo)}</T><Tag t={st} k={k || undefined} />{x.archived ? <Tag t="في الأرشيف" k="bad" /> : null}</Rw></F1>
          </Rw>
          {inFile && !gone ? (
            <Rw g={9} style={{ marginTop: 18 }}>
              <Act icon={<Glyph k="wa" s={22} c="#f0d29a" />} t="واتساب" off={!x.contact?.phone} onPress={() => set('wa')} />
              <Act icon={icon('phone')} t="اتصال" off={!x.contact?.phone} onPress={() => call(x.contact?.phone)} />
              <Act icon={icon('mail')} t="إيميل" off={!x.contact?.email} onPress={() => set('mail')} />
              <Act icon={icon('pencil')} t="سجّل" off={!P.canEdit} onPress={() => set('log')} />
              <Act icon={icon('list-checks')} t="مهمة" onPress={() => set('task')} />
            </Rw>
          ) : null}
        </View>
        {gone ? <Cl style={{ margin: 20, marginBottom: 4, padding: 18, borderRadius: 20, backgroundColor: c.gs }}><T lh={25} c="ink2">{`العميل ده اتحذف نهائياً يوم ${date(x.erasedAt!)}. فاضل رقمه وحساباته المالية بس.`}</T></Cl> : null}
        {!inFile ? (
          <Cl g={12} style={{ margin: 20, padding: 18, borderRadius: 20, backgroundColor: c.gs }}>
            <T v="h3">الملف مع موظف تاني</T><T lh={25} c="ink2">{x.owner ? `الملف مع ${x.owner.name}. ` : ''}تقدر تطلب فتح جزء منه لمدة محددة.</T>
            {can('access_requests.create') ? <Tap onPress={() => set('ask')} style={{ alignSelf: 'flex-start', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 14, backgroundColor: c.br }}><T f="b" c="#fff">اطلب فتح الملف</T></Tap> : null}
          </Cl>
        ) : (
          <>
            <Tabs at={at} onPick={(y) => setTab(y as Tab)} items={tabs} />
            <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
              {at === 'summary' ? <FileSummary x={x} onLog={() => set('log')} onMove={canMove ? () => set('move') : undefined} onMoney={() => setTab('money')} onPrograms={() => setTab('programs')} />
                : at === 'money' ? <FileMoney x={x} />
                : at === 'programs' ? <FilePrograms x={x} />
                : at === 'docs' ? <FileDocs x={x} /> : <FileLog x={x} />}
            </View>
          </>
        )}
      </Body>
      <WaSheet open={open === 'wa'} onClose={() => set('')} who={who} />
      <MailSheet open={open === 'mail'} onClose={() => set('')} who={who} />
      <LogSheet open={open === 'log'} onClose={() => set('')} who={who} />
      <TaskSheet open={open === 'task'} onClose={() => set('')} who={who} assignee={x.owner} />
      <MoveSheet open={open === 'move'} onClose={() => set('')} who={who} from={x.owner?.id} />
      <AskSheet open={open === 'ask'} onClose={() => set('')} who={who} owner={x.owner?.name} />
      <Sheet open={open === 'more'} onClose={() => set('')} t={who.name}>
        {canMove ? <Row icon="users-round" t={x.owner ? 'انقل لموظف تاني' : 'سلّمه لموظف'} onPress={() => next('move')} /> : null}
        {P.canEdit ? <Row icon="list" t="غيّر الحالة" s="محتمل، مهتم، عميل، مفقود" onPress={() => next('stat')} /> : null}
        {canPay ? <Row icon="credit-card" t="لينك دفع" s="باسم العميل، ويوصله بإيميل رسمي" onPress={() => next('pay')} /> : null}
        {can('documents.create', 'all') ? <Row icon="file-text" t="إفادة أو عرض سعر" onPress={() => { set(''); go(`/team/quote?id=${x.id}&name=${encodeURIComponent(who.name)}`); }} /> : null}
        {P.canEdit ? <Row icon="pencil" t="عدّل البيانات" onPress={() => { set(''); go(`/team/edit-customer/${x.id}`); }} /> : null}
        {big ? <Row icon="copy" t="ادمج مع ملف تاني" onPress={() => { set(''); go(`/team/merge/${x.id}`); }} /> : null}
        {P.canArchive ? <Row icon="trash-2" k="bad" t={x.archived ? 'رجّعه من الأرشيف' : 'أرشفة الملف'} s={x.archived ? undefined : 'يختفي من القوايم، وبياناته تفضل'} onPress={() => next('archive')} /> : null}
        {big ? <Row icon="trash-2" k="bad" badT t="حذف نهائي" s="العميل كله، أو حساب الموقع بس" onPress={() => next('del')} /> : null}
      </Sheet>
      <Sheet open={open === 'stat'} onClose={() => set('')} t="حالة العميل">
        {(['lead', 'interested', 'customer', 'lost'] as const).map((s) => <Row key={s} icon={x.status === s ? 'circle-check' : 'dot'} k={x.status === s ? 'ok' : ''} t={STATUS[s][0]} arrow={false} onPress={async () => { if (x.status === s) return set(''); if (s === 'lost') return next('lost'); if (await status(s)) set(''); }} />)}
      </Sheet>
      {open === 'pay' ? <PayLinkSheet who={who} onClose={() => { set(''); if (tabs.some((y) => y.k === 'money')) setTab('money'); }} /> : null}
      {open === 'del' ? <DeleteSheet customer={x.id} onClose={() => set('')} onDone={(what) => { set(''); if (what === 'all') goBack('/team/customers'); }} /> : null}
      <WhySheet open={open === 'lost'} onClose={() => set('')} t="العميل بقى مفقود" s="السبب بيساعدنا نعرف بنخسر العملاء ليه." yes="حفظ" busy={busy === 'stat'} quick={['السعر', 'مش بيرد', 'سجّل في مكان تاني', 'أجّل القرار']} onYes={async (why) => { const r = await status('lost', why); if (r) set(''); return r; }} />
      <WhySheet open={open === 'archive'} onClose={() => set('')} t={x.archived ? 'رجّع الملف من الأرشيف' : 'أرشفة الملف'} yes={x.archived ? 'رجّعه' : 'أرشفة'} bad={!x.archived} busy={busy === 'arc'} onYes={async (reason) => {
        if (!x.archived && !(await ask({ t: 'أرشفة الملف؟', s: 'الملف هيختفي من القوايم، وتقدر ترجّعه بعدين.', yes: 'أرشفة', bad: true }))) return null;
        const r = await run('arc', `/api/v2/customers/${x.id}/archive`, { body: { archived: !x.archived, reason }, ok: x.archived ? 'رجع الملف' : 'اتأرشف الملف', touch: fileTouch(x.id) }); if (r) set(''); return r;
      }} />
    </View>
  );
}
