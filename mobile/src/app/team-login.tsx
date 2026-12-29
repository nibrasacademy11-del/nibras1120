// The team's own door: the same account they use on the CRM
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, TextInput, useWindowDimensions, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Btn, Clock, Edge, F, F1, INK, INKD, INK_LOW, Ib, PHOTO, Pic, Shade, T, WEB, goBack, toast, useLtrInput } from '@/kit';
import { errorText } from '@/lib/api';
import { useSession } from '@/lib/session';

function DarkField({ label, secure, ...p }: { label: string; secure?: boolean } & TextInputProps) {
  const [on, setOn] = useState(false);
  const [eye, setEye] = useState(false);
  const asLtr = useLtrInput();
  return (
    <View>
      <T f="b" size={14.5} lh={23} c="#f3dfd6" style={{ marginBottom: 7 }}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, borderRadius: 15, borderWidth: 2, borderColor: on ? '#f0d29a' : 'transparent', backgroundColor: 'rgba(255,255,255,.1)' }}>
        <TextInput {...p} secureTextEntry={secure && !eye} accessibilityLabel={label} autoCapitalize="none" autoCorrect={false} onFocus={() => setOn(true)} onBlur={() => setOn(false)} placeholderTextColor="#c3aaa6" selectionColor="#f0d29a" cursorColor="#f0d29a" maxFontSizeMultiplier={1.3}
          style={[{ flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 14, color: '#fff', fontFamily: F.s, fontSize: 16 }, asLtr, WEB ? ({ outlineStyle: 'none' } as object) : { includeFontPadding: false }]} />
        {secure ? <Ib n="eye" s={21} c={eye ? '#f0d29a' : '#c3aaa6'} label={eye ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} onPress={() => setEye(!eye)} style={{ marginEnd: 4 }} /> : null}
      </View>
    </View>
  );
}

export default function TeamLogin() {
  const { signIn } = useSession();
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const enter = async () => {
    if (!email.trim() || !pass) { setErr('اكتب الإيميل وكلمة المرور.'); return; }
    setBusy(true); setErr('');
    try {
      const m = await signIn(email, pass);
      if (!m.user.isStaff) toast('ده حساب متدرب، ففتحنا لك صفحتك.');
      router.replace('/');
    } catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: INK_LOW }}>
      <Clock light />
      <Body grow bottom={0}>
        <View style={{ height: Math.max(190, Math.min(316, height * 0.36)), overflow: 'hidden' }}><Pic src={PHOTO.lead} pos="46% 24%" style={{ width: '100%', height: '100%' }} /><Shade /></View>
        <View style={{ flex: 1, ...INK, paddingHorizontal: 20, paddingTop: 22, paddingBottom: Math.max(bottom, 14) + 6 }}>
          <Edge c={INKD} />
          <T v="h1" c="#fff">دخول فريق نبراس</T>
          <T c="#dfcdc8" style={{ marginBottom: 16 }}>كل واحد يشوف شغله حسب منصبه.</T>
          <View style={{ gap: 12 }}>
            <DarkField label="إيميل الشغل" value={email} onChangeText={setEmail} placeholder="name@nibras-ac.com" keyboardType="email-address" autoComplete="email" textContentType="username" />
            <DarkField label="كلمة المرور" secure value={pass} onChangeText={setPass} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={enter} />
          </View>
          {err ? <T f="b" size={14.5} lh={23} c="#ffa593" style={{ marginTop: 12 }} accessibilityLiveRegion="polite">{err}</T> : null}
          <Btn t="دخول" k="g" onPress={enter} loading={busy} style={{ marginTop: 18 }} />
          <F1 style={{ minHeight: 16 }} />
          <Btn t="أنا متدرب، مش من الفريق" k="t" color="#f0d29a" after="chevron-left" onPress={() => router.replace('/login')} />
        </View>
      </Body>
      <Ib n="chevron-right" s={26} kind="o" label="رجوع" onPress={() => goBack('/start')} style={{ position: 'absolute', top: top + 2, start: 14 }} />
    </KeyboardAvoidingView>
  );
}
