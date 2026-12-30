// Everything a person fills in: text, phones, choices, days, times, pictures.
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, TextInput, View, type KeyboardTypeOptions, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import type { Picked } from '@/lib/api';
import { COUNTRIES, joinPhone, splitPhone } from '@/lib/countries';
import { addDays, date as dateText, ltr, moment, monthName, norm, parts, todayKey } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { pick, type PickFrom } from '@/lib/pick';
import { Icon, Pic, type IconName } from './brand';
import { ask, buzz, Sheet, toast } from './sheet';
import { F, surf, useTheme } from './theme';
import { Btn, Cl, F1, Ib, Row, Rw, T, Tap, WEB, type SqKind } from './ui';

// An email or a phone is typed from the left, inside an Arabic form too. iPhones swap left and
// right in a right-to-left app, Android does not.
export const useLtrInput = () => { const { rtl } = useI18n(); return { textAlign: (rtl && Platform.OS === 'ios' ? 'right' : 'left') as 'left' | 'right', writingDirection: 'ltr' as const }; };

export function Label({ t, hint, need }: { t: string; hint?: string; need?: boolean }) {
  return <T f="b" size={14.5} lh={23} style={{ marginBottom: 7 }}>{t}{need ? <T f="b" size={14.5} c="bad"> *</T> : null}{hint ? <T f="m" size={13} c="ink3">{'  '}{hint}</T> : null}</T>;
}
export function Err({ t }: { t?: string | null }) {
  return t ? <T f="b" size={14} lh={22} c="bad" accessibilityLiveRegion="polite" style={{ marginTop: 6 }}>{t}</T> : null;
}

export type FieldProps = Omit<TextInputProps, 'style' | 'onChange' | 'value'> & {
  label?: string; hint?: string; need?: boolean; value: string; onChange: (v: string) => void; ltr?: boolean; secure?: boolean; lines?: number; error?: string | null; suffix?: ReactNode; prefix?: ReactNode;
  type?: 'text' | 'email' | 'phone' | 'number' | 'decimal' | 'url'; style?: StyleProp<ViewStyle>; onDark?: boolean;
};
export function Field({ label, hint, need, value, onChange, ltr: left, secure, lines, error, suffix, prefix, type = 'text', style, ...p }: FieldProps) {
  const { c } = useTheme();
  const { t, rtl } = useI18n();
  const asLtr = useLtrInput();
  const [on, setOn] = useState(false);
  const [eye, setEye] = useState(false);
  const isLtr = left || secure || type === 'email' || type === 'phone' || type === 'url';
  const keyboard: KeyboardTypeOptions = type === 'email' ? 'email-address' : type === 'phone' ? 'phone-pad' : type === 'number' ? 'number-pad' : type === 'decimal' ? 'decimal-pad' : type === 'url' ? 'url' : 'default';
  return (
    <View style={style}>
      {label ? <Label t={label} hint={hint} need={need} /> : null}
      <View style={{ flexDirection: 'row', alignItems: lines ? 'flex-start' : 'center', minHeight: 54, borderRadius: 15, borderWidth: 1.5, borderColor: error ? c.bad : on ? c.brt : c.line, backgroundColor: c.card }}>
        {prefix}
        <TextInput
          value={value} onChangeText={onChange} onFocus={() => setOn(true)} onBlur={() => setOn(false)}
          secureTextEntry={secure && !eye} keyboardType={keyboard} autoCapitalize={isLtr ? 'none' : 'sentences'} autoCorrect={!isLtr && type === 'text'}
          inputAccessoryViewButtonLabel={type === 'phone' || type === 'number' || type === 'decimal' ? t('تم', 'Done') : undefined}
          multiline={!!lines} accessibilityLabel={label || p.placeholder} placeholderTextColor={c.ink3} selectionColor={c.gold} cursorColor={c.brt} maxFontSizeMultiplier={1.3}
          style={[
            { flex: 1, minWidth: 0, minHeight: lines ? 26 * lines + 24 : 50, paddingHorizontal: 14, paddingVertical: lines ? 12 : 6, fontFamily: value || on ? F.s : F.m, fontSize: 16, color: c.ink, textAlignVertical: lines ? 'top' : 'center' },
            isLtr ? asLtr : WEB ? { textAlign: rtl ? 'right' : 'left' } : null,
            WEB ? ({ outlineStyle: 'none' } as object) : { includeFontPadding: false },
          ]}
          {...p}
        />
        {secure ? <Ib n="eye" s={21} c={eye ? 'brt' : 'ink3'} label={eye ? t('إخفاء كلمة المرور', 'Hide the password') : t('إظهار كلمة المرور', 'Show the password')} onPress={() => setEye(!eye)} style={{ marginEnd: 4 }} /> : typeof suffix === 'string' ? <T f="b" size={14.5} c="ink2" style={{ marginEnd: 14 }}>{suffix}</T> : suffix}
      </View>
      <Err t={error} />
    </View>
  );
}

// ---------------------------------------------------------------- a choice from a list
export type Choice<K extends string = string> = { k: K; t: string; s?: string };
export function Picker<K extends string>({ open, onClose, t, items, at, onPick, search }: { open: boolean; onClose: () => void; t: string; items: readonly Choice<K>[]; at?: K | null; onPick: (k: K) => void; search?: boolean }) {
  const { c } = useTheme();
  const { t: w } = useI18n();
  const [q, setQ] = useState('');
  const n = norm(q);
  const list = n ? items.filter((x) => norm(x.t + ' ' + (x.s || '')).includes(n)) : items;
  return (
    <Sheet open={open} onClose={onClose} t={t}>
      {search ?? items.length > 9 ? <Find value={q} onChange={setQ} placeholder={w('ابحث', 'Search')} style={{ marginBottom: 8 }} /> : null}
      {list.slice(0, 120).map((x, i) => (
        <Tap key={x.k} onPress={() => { buzz(); onPick(x.k); setQ(''); onClose(); }} accessibilityState={{ selected: x.k === at }} scale={0.99}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
          <F1><T f={x.k === at ? 'x' : 's'} size={15.5} lh={24}>{x.t}</T>{x.s ? <T v="sm" c="ink3">{x.s}</T> : null}</F1>
          {x.k === at ? <Icon n="check" s={22} c="brt" w={2.4} /> : null}
        </Tap>
      ))}
      {!list.length ? <T c="ink2" center style={{ paddingVertical: 26 }}>{w('لا توجد نتيجة بهذا الاسم.', 'Nothing by that name.')}</T> : null}
    </Sheet>
  );
}
// Looks like a field, opens something
export function Opener({ label, hint, need, value, placeholder, onPress, icon = 'chevron-down', error, style, isLtr }: { label?: string; hint?: string; need?: boolean; value?: string; placeholder?: string; onPress: () => void; icon?: IconName; error?: string | null; style?: StyleProp<ViewStyle>; isLtr?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={style}>
      {label ? <Label t={label} hint={hint} need={need} /> : null}
      <Tap onPress={onPress} accessibilityLabel={`${label || ''} ${value || placeholder || ''}`} scale={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 14, borderRadius: 15, borderWidth: 1.5, borderColor: error ? c.bad : c.line, backgroundColor: c.card }}>
        <F1><T f={value ? 's' : 'm'} size={16} lh={25} lines={1} c={value ? 'ink' : 'ink3'}>{value ? (isLtr ? ltr(value) : value) : placeholder || ''}</T></F1>
        <Icon n={icon} s={20} c="ink3" />
      </Tap>
      <Err t={error} />
    </View>
  );
}
export function Select<K extends string>({ items, value, onChange, title, search, ...p }: { label?: string; hint?: string; need?: boolean; items: readonly Choice<K>[]; value: K | '' | null | undefined; onChange: (k: K) => void; placeholder?: string; title?: string; search?: boolean; error?: string | null; style?: StyleProp<ViewStyle> }) {
  const [open, set] = useState(false);
  const { t } = useI18n();
  return (
    <>
      <Opener {...p} value={items.find((x) => x.k === value)?.t} placeholder={p.placeholder || t('اختر', 'Choose')} onPress={() => set(true)} />
      <Picker open={open} onClose={() => set(false)} t={title || p.label || ''} items={items} at={(value || null) as K | null} onPick={onChange} search={search} />
    </>
  );
}

export function Phone({ label, value, onChange, error, hint, need, style }: { label?: string; value: string; onChange: (v: string) => void; error?: string | null; hint?: string; need?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const [open, set] = useState(false);
  const [code, setCode] = useState(() => splitPhone(value).code);
  const [rest, setRest] = useState(() => splitPhone(value).rest);
  const put = (cd: string, r: string) => { setCode(cd); setRest(r); onChange(joinPhone(cd, r)); };
  const type = (v: string) => { const s = splitPhone(v, code); put(s.code, s.rest); };
  return (
    <View style={style}>
      {label ? <Label t={label} hint={hint} need={need} /> : null}
      <View style={{ flexDirection: 'row', gap: 10, direction: 'ltr' }}>
        <Tap onPress={() => set(true)} accessibilityLabel={t('كود الدولة', 'Country code')} scale={0.98} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 96, minHeight: 54, borderRadius: 15, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card }}>
          <T f="ds" size={16}>{ltr('+' + code)}</T><Icon n="chevron-down" s={18} c="ink3" />
        </Tap>
        <PhoneBox value={rest} onChange={type} error={!!error} label={label} />
      </View>
      <Err t={error} />
      <Picker open={open} onClose={() => set(false)} t={t('الدولة', 'Country')} search at={code} onPick={(k) => put(k, rest)} items={COUNTRIES.map((x) => ({ k: x.code, t: lang === 'ar' ? x.ar : x.en, s: ltr('+' + x.code) }))} />
    </View>
  );
}
function PhoneBox({ value, onChange, error, label }: { value: string; onChange: (v: string) => void; error: boolean; label?: string }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [on, setOn] = useState(false);
  return (
    <TextInput value={value} onChangeText={onChange} keyboardType="phone-pad" inputAccessoryViewButtonLabel={t('تم', 'Done')} textContentType="telephoneNumber" autoComplete="tel" accessibilityLabel={label} placeholder="55 012 3456" placeholderTextColor={c.ink3} selectionColor={c.gold} maxFontSizeMultiplier={1.3}
      onFocus={() => setOn(true)} onBlur={() => setOn(false)}
      style={[{ flex: 1, minWidth: 0, minHeight: 54, borderRadius: 15, borderWidth: 1.5, borderColor: error ? c.bad : on ? c.brt : c.line, backgroundColor: c.card, paddingHorizontal: 14, fontFamily: F.ds, fontSize: 16, color: c.ink, textAlign: 'left', writingDirection: 'ltr' }, WEB ? ({ outlineStyle: 'none' } as object) : { includeFontPadding: false }]} />
  );
}

export function Find({ value, onChange, placeholder, style, autoFocus, onSubmit, white, icon = 'search' }: { icon?: IconName; value: string; onChange: (v: string) => void; placeholder: string; style?: StyleProp<ViewStyle>; autoFocus?: boolean; onSubmit?: () => void; white?: boolean }) {
  const { c } = useTheme();
  const { t, rtl } = useI18n();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingStart: 16, paddingEnd: 6, borderRadius: 16, borderWidth: white ? 0 : 1, borderColor: c.line, backgroundColor: white ? '#fff' : c.card }, style]}>
      <Icon n={icon} s={21} c={white ? '#7c1027' : 'brt'} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={white ? '#7a6366' : c.ink3} accessibilityLabel={placeholder} autoFocus={autoFocus} returnKeyType={icon === 'search' ? 'search' : 'send'} onSubmitEditing={onSubmit} autoCorrect={false} selectionColor={c.gold} maxFontSizeMultiplier={1.3}
        style={[{ flex: 1, minWidth: 0, minHeight: 50, padding: 0, fontFamily: value ? F.s : F.m, fontSize: 16, color: white ? '#2a1117' : c.ink }, WEB ? ({ outlineStyle: 'none', textAlign: rtl ? 'right' : 'left' } as object) : { includeFontPadding: false }]} />
      {value ? <Ib n="x" s={19} label={t('مسح', 'Clear')} onPress={() => onChange('')} c="ink3" /> : <View style={{ width: 6 }} />}
    </View>
  );
}

// ---------------------------------------------------------------- days and times
const LETTERS = { ar: ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'], en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'] };
export function Month({ value, onPick, min, max, marks }: { value?: string | null; onPick: (day: string) => void; min?: string; max?: string; marks?: Set<string> }) {
  const { c } = useTheme();
  const { lang, t } = useI18n();
  const [at, setAt] = useState(() => (value || todayKey()).slice(0, 7));
  const [y, m] = at.split('-').map(Number);
  const first = moment(`${at}-01`), days = new Date(Date.UTC(y, m, 0)).getUTCDate(), lead = parts(first).wd;
  const move = (n: number) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setAt(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`); };
  const cells = [...Array(lead).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = todayKey();
  return (
    <View>
      <Rw style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <Ib n="chevron-right" label={t('الشهر السابق', 'Previous month')} onPress={() => move(-1)} />
        <T v="h3">{monthName(m - 1, lang)} {y}</T>
        <Ib n="chevron-left" label={t('الشهر التالي', 'Next month')} onPress={() => move(1)} />
      </Rw>
      <Rw>{LETTERS[lang].map((d, i) => <View key={i} style={{ flex: 1 }}><T f="s" size={13} c="ink3" center>{d}</T></View>)}</Rw>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          const k = d ? `${at}-${String(d).padStart(2, '0')}` : '';
          const off = !d || (!!min && k < min) || (!!max && k > max), on = !!d && k === value;
          return (
            <View key={i} style={{ width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' }}>
              {d ? (
                <Pressable disabled={off} onPress={() => { buzz(); onPick(k); }} accessibilityRole="button" accessibilityLabel={dateText(moment(k), lang)} accessibilityState={{ selected: on, disabled: off }}
                  style={{ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.br : 'transparent', borderWidth: k === today && !on ? 1.5 : 0, borderColor: c.gold, opacity: off ? 0.32 : 1 }}>
                  <T f="ds" size={15.5} lh={22} c={on ? '#fff' : 'ink'}>{d}</T>
                  {marks?.has(k) ? <View style={{ position: 'absolute', bottom: 4, width: 5, height: 5, backgroundColor: on ? c.gb : c.gold }} /> : null}
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}
export function DateField({ value, onChange, min, max, title, clear, short, ...p }: { short?: boolean; label?: string; hint?: string; need?: boolean; value: string; onChange: (day: string) => void; min?: string; max?: string; placeholder?: string; title?: string; clear?: boolean; error?: string | null; style?: StyleProp<ViewStyle> }) {
  const { t, lang } = useI18n();
  const [open, set] = useState(false);
  const quick = [[todayKey(), t('اليوم', 'Today')], [addDays(todayKey(), 1), t('غداً', 'Tomorrow')], [addDays(todayKey(), 7), t('بعد أسبوع', 'In a week')]].filter(([k]) => (!min || k >= min) && (!max || k <= max));
  return (
    <>
      <Opener {...p} icon="calendar" value={value ? dateText(moment(value), lang, { day: !short }) : ''} placeholder={p.placeholder || t('اختر اليوم', 'Choose a day')} onPress={() => set(true)} />
      <Sheet open={open} onClose={() => set(false)} t={title || p.label || t('اختر اليوم', 'Choose a day')}>
        {quick.length > 1 ? <Rw g={8} style={{ marginBottom: 12 }}>{quick.map(([k, l]) => <Btn key={k} t={l} sm k={value === k ? 'p' : 's'} style={{ flex: 1, paddingHorizontal: 6 }} onPress={() => { onChange(k); set(false); }} />)}</Rw> : null}
        <Month value={value} min={min} max={max} onPick={(k) => { onChange(k); set(false); }} />
        {clear && value ? <Btn t={t('بدون تاريخ', 'No date')} k="t" onPress={() => { onChange(''); set(false); }} /> : null}
      </Sheet>
    </>
  );
}
const HOURS = Array.from({ length: 24 }, (_, i) => i);
export const clock = (v: string, lang: 'ar' | 'en' = 'ar') => { const [h, m] = v.split(':').map(Number); return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${lang === 'ar' ? (h >= 12 ? 'م' : 'ص') : h >= 12 ? 'PM' : 'AM'}`; };
export function TimeField({ value, onChange, title, ...p }: { label?: string; hint?: string; need?: boolean; value: string; onChange: (hhmm: string) => void; title?: string; error?: string | null; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const [open, set] = useState(false);
  const [h, m] = (value || '16:00').split(':').map(Number);
  const put = (hh: number, mm: number) => onChange(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
  const cell = (on: boolean, label: string, press: () => void, w: `${number}%`) => (
    <View key={label} style={{ width: w, padding: 4 }}><Tap onPress={() => { buzz(); press(); }} accessibilityState={{ selected: on }} style={{ minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.br : c.fld }}><T f="ds" size={15} c={on ? '#fff' : 'ink'}>{label}</T></Tap></View>
  );
  const pm = h >= 12;
  return (
    <>
      <Opener {...p} icon="clock" value={value ? clock(value, lang) : ''} placeholder={t('اختر الساعة', 'Choose a time')} onPress={() => { if (!value) put(16, 0); set(true); }} />
      <Sheet open={open} onClose={() => set(false)} t={title || p.label || t('اختر الساعة', 'Choose a time')} foot={<Btn t={t('تم', 'Done')} onPress={() => set(false)} />}>
        <T f="d" size={34} lh={48} center>{clock(value || '16:00', lang)}</T>
        <Rw g={8} style={{ marginVertical: 8 }}>
          <Btn t={t('صباحاً', 'AM')} sm k={pm ? 's' : 'p'} style={{ flex: 1 }} onPress={() => put(h % 12, m)} />
          <Btn t={t('مساءً', 'PM')} sm k={pm ? 'p' : 's'} style={{ flex: 1 }} onPress={() => put((h % 12) + 12, m)} />
        </Rw>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{HOURS.slice(0, 12).map((i) => cell(h % 12 === i, String(i || 12), () => put(i + (pm ? 12 : 0), m), '16.666%'))}</View>
        <T f="b" size={14} c="ink3" style={{ marginTop: 10, marginBottom: 2 }}>{t('الدقائق', 'Minutes')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{[0, 15, 30, 45].map((i) => cell(m === i, ':' + String(i).padStart(2, '0'), () => put(h, i), '25%'))}</View>
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------- a file from the phone
export function useFile(onPick: (f: Picked) => void, { pdf = true, square = false }: { pdf?: boolean; square?: boolean } = {}) {
  const { t } = useI18n();
  const [open, set] = useState(false);
  const run = async (from: PickFrom) => {
    set(false);
    // The sheet closes first: a phone shows one of them at a time
    await new Promise((r) => setTimeout(r, WEB ? 0 : 320));
    try {
      const f = await pick(from, { square });
      if (f === 'denied') { if (await ask({ t: t('الكاميرا مقفولة لتطبيق نبراس', 'The camera is off for Nibras'), s: t('اسمح باستخدام الكاميرا من إعدادات الهاتف، ثم صوّر مرة أخرى.', 'Allow the camera in your phone settings, then try again.'), yes: t('افتح الإعدادات', 'Open settings') })) Linking.openSettings(); } else if (f) onPick(f);
    } catch { toast(t('تعذّر فتح هذا الملف. اختر ملفاً آخر.', 'This file did not open. Choose another one.'), true); }
  };
  const sheet = (
    <Sheet open={open} onClose={() => set(false)} t={t('من أين الملف؟', 'Where is the file?')}>
      <Row icon="smartphone" t={t('صوّر الآن', 'Take a photo')} s={t('بكاميرا الهاتف', 'With the phone camera')} onPress={() => run('camera')} />
      <Row icon="image" t={t('من الصور', 'From photos')} s={t('صورة أو لقطة شاشة', 'A photo or a screenshot')} onPress={() => run('gallery')} />
      {pdf ? <Row icon="file-text" t={t('ملف PDF', 'A PDF file')} s={t('من ملفات الهاتف', 'From the phone files')} onPress={() => run('file')} /> : null}
    </Sheet>
  );
  return { open: () => set(true), sheet, run };
}
export function FileBox({ file, onPick, onClear, t, s, busy, k = 'br' as SqKind }: { file: Picked | null; onPick: (f: Picked) => void; onClear?: () => void; t: string; s?: string; busy?: boolean; k?: SqKind }) {
  const { c } = useTheme();
  const { t: w } = useI18n();
  const f = useFile(onPick);
  if (file) {
    const isPic = file.mime.startsWith('image/');
    return (
      <Rw g={14} style={{ padding: 12, borderRadius: 20, ...surf(c) }}>
        {isPic ? <Pic src={{ uri: file.uri }} style={{ width: 72, height: 72, borderRadius: 14, backgroundColor: c.fld2 }} /> : <View style={{ width: 72, height: 72, borderRadius: 14, backgroundColor: c.br, alignItems: 'center', justifyContent: 'center' }}><Icon n="file-text" s={32} c="#fff" /></View>}
        <F1><T f="b" lines={1}>{isPic ? w('الصورة جاهزة', 'The picture is ready') : file.name}</T><T v="sm" c="ink3">{w('تأكد إن المبلغ والتاريخ واضحين.', 'Check that the amount and date are clear.')}</T></F1>
        {busy ? <ActivityIndicator color={c.gold} /> : onClear ? <Ib n="x" label={w('حذف الملف', 'Remove the file')} onPress={onClear} /> : null}
      </Rw>
    );
  }
  return (
    <>
      <Tap onPress={f.open} accessibilityLabel={t} style={{ alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 190, borderRadius: 20, backgroundColor: c.card, borderWidth: 2, borderStyle: 'dashed', borderColor: c.fld2, padding: 18 }}>
        <View style={{ width: 72, height: 72, borderRadius: 18, marginBottom: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: k === 'br' ? c.br : c.ik }}><Icon n="receipt-text" s={34} c="#fff" /></View>
        <T v="h3" center>{t}</T>{s ? <T v="sm" c="ink3" center>{s}</T> : null}
      </Tap>
      {f.sheet}
    </>
  );
}
export const Fields = ({ children, g = 18, style }: { children: ReactNode; g?: number; style?: StyleProp<ViewStyle> }) => <Cl g={g} style={style}>{children}</Cl>;
