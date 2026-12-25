import { Page, Q, Row, T, type IconName } from '@/kit';
import { ago, count, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { H } from '@/screens/team/parts';

type Health = { jobs: { enabled: boolean; lastEnd: string | null; lastError: string }; backups: { on: boolean; keep: number; items: { at?: string; date?: string; createdAt?: string; mtime?: string }[] }; database: { ok: boolean; latencyMs: number }; config: { key: string; ok: boolean; required: boolean }[]; waiting: { pendingPayments: number; pendingApprovals: number; dueCommissions: number }; errors: any[] };
export default function System() {
  const q = useQuery<Health>('/api/v2/system/health', { fresh: 20 });
  const line = (icon: IconName, t: string, ok: boolean, s: string) => <Row key={t} icon={icon} k={ok ? 'ok' : 'bad'} t={t} s={s} slines={3} arrow={false} />;
  return (
    <Page t="حالة السيستم" home="/team/admin" refresh={q}>
      <Q q={q}>{(d) => { const b = d.backups.items[0], at = b && (b.at || b.date || b.createdAt || b.mtime), miss = d.config.filter((x) => x.required && !x.ok), w = d.waiting;
        const waits = [w.pendingPayments && count(w.pendingPayments, ['دفعة مستنية التأكيد', 'دفعتين مستنيين التأكيد', 'دفعات مستنية التأكيد', 'دفعة مستنية التأكيد']), w.pendingApprovals && count(w.pendingApprovals, ['طلب موافقة', 'طلبين موافقة', 'طلبات موافقة', 'طلب موافقة']), w.dueCommissions && count(w.dueCommissions, ['عمولة ما اتعتمدتش', 'عمولتين ما اتعتمدوش', 'عمولات ما اتعتمدتش', 'عمولة ما اتعتمدتش'])].filter(Boolean).join('، و'); return (
        <>
          {line('shield-check', 'قاعدة البيانات', d.database.ok, d.database.ok ? `شغالة، والرد في ${num(d.database.latencyMs)} ملّي ثانية` : 'مش بترد')}
          {line('download', 'النسخ الاحتياطية', d.backups.on, d.backups.on ? `${at ? `آخر نسخة ${ago(at, 'ar', true)}` : 'شغالة'} · محفوظ ${num(d.backups.items.length)} نسخ` : 'مش شغالة هنا')}
          {line('bell-ring', 'التنبيهات والتذكيرات', d.jobs.enabled && !d.jobs.lastError, d.jobs.enabled ? (d.jobs.lastEnd ? `اشتغلت ${ago(d.jobs.lastEnd, 'ar', true)}` : 'شغالة') : 'مش شغالة هنا')}
          {line('settings', 'الإعدادات', !miss.length, miss.length ? `${num(miss.length)} إعدادات ناقصة` : 'كاملة')}
          {line('message-circle-warning', 'الأخطاء', !d.errors.length, d.errors.length ? `${num(d.errors.length)} في السجل. راجعهم من الـ CRM على الكمبيوتر` : 'مفيش أخطاء مسجلة')}
          <H t="مستني" />
          <T c="ink2">{waits || 'مفيش حاجة مستنية.'}</T>
        </>
      ); }}</Q>
    </Page>
  );
}
