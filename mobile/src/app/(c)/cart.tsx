// The cart. Paying is on the website: the button opens its payment page with everything filled in.
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, Cover, F1, Ib, Note, Page, Price, Row, Rw, Seg, Sheet, T, Tag, Tap, Void, openProgram, toast, useTheme } from '@/kit';
import { SELLS } from '@/lib/shop';
import { errorText } from '@/lib/api';
import { seePrograms } from '@/lib/browse';
import { LV, useCatalog, type Program } from '@/lib/catalog';
import { useI18n } from '@/lib/i18n';
import { setNext } from '@/lib/next';
import { dropFromCart, putInCart, useCart } from '@/lib/saved';
import { useSession } from '@/lib/session';
import { openCheckout } from '@/lib/web';
import { programsOf } from '@/screens/bits';
import { useTalk } from '@/screens/talk';

let goOn = false;   // signing in was the step before paying
export default function CartPage() { return SELLS ? <Cart /> : <Redirect href="/programs" />; }
function Cart() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { me } = useSession();
  const { byId, loading } = useCatalog();
  const talk = useTalk();
  const cart = useCart();
  const [busy, setBusy] = useState(false);
  const [who, setWho] = useState(false);
  const rows = cart.map((x) => ({ x, p: byId.get(x.id) })).filter((r): r is { x: (typeof cart)[number]; p: Program } => !!r.p);
  const costOf = (r: (typeof rows)[number]) => (r.x.pdf && r.p.pdf ? r.p.pdf : r.p.price);
  const sums = Object.entries(rows.reduce<Record<string, number>>((m, r) => { m[r.p.currency] = (m[r.p.currency] || 0) + costOf(r); return m; }, {}));
  const pay = useCallback(async () => {
    setBusy(true); setWho(false);
    try { await openCheckout(rows.map((r) => r.x), lang, !!me); } catch (e) { toast(errorText(e, lang), true); }
    setBusy(false);
  }, [rows, lang, me]);
  useFocusEffect(useCallback(() => { if (goOn && me && rows.length) { goOn = false; pay(); } }, [me, rows.length, pay]));
  const sign = (to: '/login' | '/register') => { goOn = true; setNext('/cart'); setWho(false); router.push(to); };
  if (!rows.length) {
    return (
      <Page t={t('السلة', 'Cart')}>
        {cart.length && loading ? null : <Void icon="shopping-bag" t={t('سلتك فارغة', 'Your cart is empty')} s={t('اختر برنامجاً وأضفه، ثم أكمل التسجيل من هنا.', 'Choose a program, add it, then finish registering here.')}><Btn t={t('تصفّح البرامج', 'Browse the programs')} onPress={() => seePrograms()} /></Void>}
      </Page>
    );
  }
  return (
    <Page
      t={t('السلة', 'Cart')} right={<Tag t={programsOf(rows.length, lang)} style={{ marginEnd: 10 }} />}
      foot={<Btn t={t('أكمل الدفع في الموقع', 'Pay on the website')} after="arrow-left" loading={busy} onPress={() => (me ? pay() : setWho(true))} style={{ flex: 1 }} />}
    >
      <Cl g={22} style={{ paddingTop: 8 }}>
        {rows.map((r) => (
          <View key={r.p.id}>
            <Rw g={14}>
              <Tap onPress={() => openProgram(r.p)} accessibilityLabel={r.p.title}><Cover p={r.p} size={84} /></Tap>
              <F1><T v="h3" lines={2}>{r.p.name}</T><T v="xs" f="s" c="ink3">{LV[r.p.level].one[lang]} · {r.p.duration}</T><Price n={costOf(r)} cur={r.p.currency} /></F1>
              <Ib n="trash-2" s={21} label={t(`حذف ${r.p.name}`, `Remove ${r.p.name}`)} onPress={() => dropFromCart(r.p.id)} />
            </Rw>
            {r.p.pdf > 0 ? <Seg style={{ marginTop: 12 }} at={r.x.pdf ? 1 : 0} onPick={(k) => putInCart(r.p.id, k === 1)} items={[{ k: 0, t: t('شهادة مطبوعة', 'Printed certificate') }, { k: 1, t: t('نسخة PDF', 'PDF copy') }]} /> : null}
          </View>
        ))}
      </Cl>
      <Btn k="s" icon="plus" t={t('أضف برنامجاً آخر', 'Add another program')} onPress={() => seePrograms()} style={{ marginVertical: 22 }} />
      <View style={{ padding: 18, borderRadius: 18, backgroundColor: c.fld }}>
        {sums.map(([cur, n], i) => <Rw key={cur} style={{ justifyContent: 'space-between', marginTop: i ? 8 : 0 }}><T f="b" size={16}>{i ? '' : t('الإجمالي', 'Total')}</T><Price n={n} cur={cur} size={22} /></Rw>)}
      </View>
      <Note icon="shield-check" style={{ marginTop: 14 }}>{t('الدفع يتم على موقع نبراس فقط. نفتح لك صفحة الدفع وفيها برامجك وبياناتك جاهزة، ويبقى أن تؤكد.', 'You pay only on the Nibras website. We open its payment page with your programs and details in place, and you confirm.')}</Note>
      <Row icon="calendar-clock" k="go" t={t('تفضّل التقسيط؟', 'Prefer instalments?')} s={t('اسأل مستشارك قبل الدفع عن المتاح لبرنامجك', 'Ask an adviser what is available for your program')} onPress={() => talk(t(`مرحباً نبراس، أرغب في معرفة التقسيط المتاح لبرنامج: ${rows[0].p.title}`, `Hello Nibras, which instalments are available for: ${rows[0].p.title}`))} />
      <Sheet open={who} onClose={() => setWho(false)} t={t('ادخل بحسابك أولاً', 'Sign in first')} s={t('نفتح لك صفحة الدفع وأنت مسجّل الدخول وبياناتك مكتوبة.', 'The payment page then opens signed in, with your details written.')}>
        <Cl g={10} style={{ paddingTop: 6 }}>
          <Btn t={t('تسجيل الدخول', 'Sign in')} onPress={() => sign('/login')} />
          <Btn k="s" t={t('إنشاء حساب', 'Create an account')} onPress={() => sign('/register')} />
          <Btn k="t" t={t('أكمل من غير حساب', 'Continue without an account')} onPress={pay} />
        </Cl>
      </Sheet>
    </Page>
  );
}
