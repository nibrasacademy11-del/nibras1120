// The customer's money with the academy, to read only: what each program costs, the installments
// and their dates, what was paid (with the receipt), and what is left. No payment in the app.
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Empty, Loaded, Muted, Pill, ProgressBar, Row, Screen, Section } from '@/components/nibras-ui';
import { ScreenHeader } from '@/components/screen-header';
import { Brand, Fonts, Space } from '@/constants/brand';
import { useI18n } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';
import { openSignedIn } from '@/lib/web';

type Finance = {
  charges: { _id: string; chargeNo: string; description: string; currency: string; netAmount: number; balance: { paid: number; remaining: number }; installmentStatus?: { no: number; dueDate: string; amount: number; paid: number; remaining: number; status: string }[] }[];
  payments: { _id: string; receiptNo: string; amount: number; currency: string; paidAt: string; refundedAmount?: number; charge?: { description?: string } }[];
  byCurrency: { currency: string; charged: number; paid: number; remaining: number }[];
};

const money = (n: number, c: string) => `${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${c}`;

export default function Payments() {
  const { t, fmtDay, start } = useI18n();
  const state = useApi<Finance>('/api/v2/my/finance');
  return (
    <Screen onRefresh={state.refresh} refreshing={state.refreshing}>
      <ScreenHeader title={t('payments')} />
      <Loaded state={state}>
        {(d) => (d.charges.length === 0 && d.payments.length === 0 ? <Empty text={t('pyNone')} /> : (
          <View style={{ gap: Space.lg }}>
            {d.byCurrency.map((b) => (
              <Card key={b.currency} tone="brand" style={{ gap: 6 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={st.k}>{t('pyTotal')}</Text>
                  <Text style={st.v}>{money(b.charged, b.currency)}</Text>
                </Row>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={st.k}>{t('pyPaid')}</Text>
                  <Text style={st.v}>{money(b.paid, b.currency)}</Text>
                </Row>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={st.k}>{t('pyLeft')}</Text>
                  <Text style={[st.v, { color: b.remaining > 0 ? Brand.goldBright : Brand.onDark }]}>{money(b.remaining, b.currency)}</Text>
                </Row>
                <ProgressBar percent={b.charged ? (b.paid / b.charged) * 100 : 0} />
              </Card>
            ))}
            {d.charges.map((c) => (
              <Section key={c._id} title={c.description}>
                <Card style={{ gap: Space.sm }}>
                  {(c.installmentStatus || []).map((i) => (
                    <Row key={i.no} style={{ justifyContent: 'space-between' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={[st.inst, { textAlign: start }]}>{t('pyInstallment')} {i.no} · {money(i.amount, c.currency)}</Text>
                        <Muted>{fmtDay(i.dueDate)}</Muted>
                      </View>
                      <Pill tone={i.remaining <= 0 ? 'ok' : i.status === 'late' || i.status === 'overdue' ? 'danger' : 'muted'}>
                        {i.remaining <= 0 ? t('pyDone') : i.status === 'late' || i.status === 'overdue' ? t('pyLate') : t('pyDue')}
                      </Pill>
                    </Row>
                  ))}
                </Card>
              </Section>
            ))}
            {d.payments.length > 0 && (
              <Section title={t('pyReceipts')}>
                <View style={{ gap: Space.sm }}>
                  {d.payments.map((p) => (
                    <Card key={p._id} style={{ gap: 4 }}>
                      <Row style={{ justifyContent: 'space-between' }}>
                        <Text style={st.amount}>{money(p.amount - (p.refundedAmount || 0), p.currency)}</Text>
                        <Text style={st.no}>{p.receiptNo}</Text>
                      </Row>
                      <Muted>{fmtDay(p.paidAt)}{p.charge?.description ? ` · ${p.charge.description}` : ''}</Muted>
                      <Button title={t('pyReceipt')} kind="ghost" small onPress={() => openSignedIn(`/portal/payments/${p._id}`)} style={{ marginTop: 4 }} />
                    </Card>
                  ))}
                </View>
              </Section>
            )}
            <Muted style={{ textAlign: 'center' }}>{t('pyHowToPay')}</Muted>
          </View>
        ))}
      </Loaded>
    </Screen>
  );
}

const st = StyleSheet.create({
  k: { fontFamily: Fonts.body, color: Brand.onDarkMuted, fontSize: 14 },
  v: { fontFamily: Fonts.bodyBold, color: Brand.white, fontSize: 16 },
  inst: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 14.5 },
  amount: { fontFamily: Fonts.bodyBold, color: Brand.primary, fontSize: 17 },
  no: { fontFamily: Fonts.bodyMedium, color: Brand.muted, fontSize: 13 },
});
