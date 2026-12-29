// The conversation of a training group: for its trainees, and for the staff who run the groups.
// While it is open the phone asks for what is new every few seconds.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Cl, Clock, Empty, F1, Fail, Field, Ib, Icon, Loading, N, Page, Pic, Q, Row, Rw, Sheet, Sqi, Switch, T, Tag, Tap, WINEB, ask, goBack, toast, useAlign, useTheme, type IconName } from '@/kit';
import { API_URL, api, authHeader, errorText, upload, type Picked } from '@/lib/api';
import { count, dayKey, near, time, todayKey } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { Group } from '@/lib/mine';
import { pick, type PickFrom } from '@/lib/pick';
import { touch, useQuery } from '@/lib/query';
import { copy, openFile } from '@/lib/share';
import { useSession } from '@/lib/session';
import { Avatar } from './avatar';

type FileOf = { name: string; mimetype: string; size: number };
type Msg = {
  _id: string; at: string; name: string; mine: boolean; deleted?: boolean; staff?: boolean; text?: string; file?: FileOf | null; replyTo?: { message: string; name: string; text: string } | null;
  likes?: number; liked?: boolean; poll?: { question: string; options: { text: string; n: number }[]; mine: number | null; total: number } | null; reports?: number;
};
type Answer = { now: string; group: Group; muted: boolean; canManage: boolean; stopped?: boolean; rules?: boolean; items: Msg[]; more: boolean };
const people = (n: number, t: (a: string, b: string) => string) => t(count(n, ['عضو واحد', 'عضوان', 'أعضاء', 'عضواً']), `${n} member${n === 1 ? '' : 's'}`);
const votes = (n: number, t: (a: string, b: string) => string) => (n ? t(count(n, ['صوت واحد', 'صوتان', 'أصوات', 'صوتاً']), `${n} vote${n === 1 ? '' : 's'}`) : t('لا أصوات بعد', 'No votes yet'));
const kind = (f: FileOf) => (f.mimetype.startsWith('image/') ? 'IMG' : f.mimetype.includes('pdf') ? 'PDF' : 'DOC');
const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

const RULES: [IconName, string, string][] = [
  ['users-round', 'تحدّث باحترام. لا نقبل الإساءة أو الألفاظ غير اللائقة أو أي محتوى مخالف.', 'Speak with respect. We do not accept abuse, obscene words or any harmful content.'],
  ['lock', 'لا تنشر بيانات شخص آخر، ولا روابط المحاضرات.', 'Do not post another person’s details, or the lecture links.'],
  ['message-circle-warning', 'اضغط على أي رسالة للإبلاغ عنها أو حظر صاحبها.', 'Press any message to report it or block whoever wrote it.'],
  ['shield-check', 'تراجع الأكاديمية البلاغات خلال 24 ساعة، وتحذف المخالف وتوقف صاحبه.', 'The academy reviews reports within 24 hours, removes what breaks the rules and stops whoever wrote it.'],
];
export function ChatScreen({ id, info, home }: { id: string; info: string; home: string }) {
  const { t, lang } = useI18n();
  const { c, isDark } = useTheme();
  const align = useAlign();
  const { top, bottom } = useSafeAreaInsets();
  const [head, setHead] = useState<Answer | null>(null);
  const [msgs, setMsgs] = useState<Record<string, Msg>>({});
  const [more, setMore] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [text, setText] = useState('');
  const [reply, setReply] = useState<Msg | null>(null);
  const [sending, setSending] = useState(false);
  const [on, setOn] = useState<Msg | null>(null);
  const [clip, setClip] = useState(false);
  const [poll, setPoll] = useState<string[] | null>(null);
  const since = useRef(''), older = useRef(false);
  const put = useCallback((list: Msg[]) => setMsgs((o) => { if (!list.length) return o; const n = { ...o }; for (const m of list) n[m._id] = m; return n; }), []);
  const base = `/api/v2/my/groups/${id}`;

  const look = useCallback(async () => {
    try {
      const r = await api<Answer>(`${base}/messages${since.current ? `?since=${encodeURIComponent(since.current)}` : ''}`);
      if (!since.current) setMore(r.more);
      since.current = r.now;
      setHead((o) => (o && !r.items.length ? o : r)); put(r.items); setErr(null);
    } catch (e) { if (!since.current) setErr(e); }
  }, [base, put]);
  useFocusEffect(useCallback(() => { look(); const x = setInterval(look, 5000); return () => { clearInterval(x); touch('/api/v2/my/groups'); }; }, [look]));

  const list = useMemo(() => Object.values(msgs).sort((a, b) => (a._id < b._id ? 1 : -1)), [msgs]);
  const back = async () => {
    if (!more || older.current || !list.length) return;
    older.current = true;
    try { const r = await api<Answer>(`${base}/messages?before=${list[list.length - 1]._id}`); setMore(r.more); put(r.items); } catch { /* asked again on the next scroll */ }
    older.current = false;
  };
  const send = async (f?: Picked) => {
    const words = f ? '' : text.trim();
    if (!words && !f) return;
    setSending(true);
    try {
      const m = f ? await upload<Msg>(`${base}/messages`, f, { fileName: f.name, replyTo: reply?._id }) : await api<Msg>(`${base}/messages`, { method: 'POST', body: { text: words, replyTo: reply?._id } });
      put([m]); setReply(null); if (!f) setText('');
    } catch (e) { toast(errorText(e, lang), true); }
    setSending(false);
  };
  const attach = async (from: PickFrom) => {
    setClip(false);
    await new Promise((r) => setTimeout(r, 320));
    try { const f = await pick(from, { word: true }); if (f === 'denied') toast(t('اسمح باستخدام الكاميرا من إعدادات الهاتف.', 'Allow the camera in your phone settings.'), true); else if (f) await send(f); } catch { toast(t('تعذّر فتح هذا الملف.', 'This file did not open.'), true); }
  };
  const act = async (path: string, body?: unknown, done?: string) => { try { const r = await api<Msg>(path, { method: 'POST', body: body as any }); if (r?._id) put([r]); if (done) toast(done); } catch (e) { toast(errorText(e, lang), true); } };
  const remove = async (m: Msg) => {
    setOn(null);
    if (!await ask({ t: t('حذف الرسالة؟', 'Delete this message?'), s: t('تختفي من عند كل أعضاء المجموعة.', 'It disappears for everyone in the group.'), yes: t('حذف', 'Delete'), bad: true })) return;
    try { await api(`/api/v2/my/messages/${m._id}`, { method: 'DELETE' }); put([{ _id: m._id, at: m.at, name: m.name, mine: m.mine, deleted: true }]); } catch (e) { toast(errorText(e, lang), true); }
  };
  const sendPoll = async () => {
    if (!poll) return;
    const [question, ...rest] = poll.map((x) => x.trim()), options = rest.filter(Boolean);
    if (!question || options.length < 2) { toast(t('اكتب السؤال وخيارين على الأقل.', 'Write the question and two options.'), true); return; }
    setSending(true);
    try { put([await api<Msg>(`${base}/messages`, { method: 'POST', body: { poll: { question, options } } })]); setPoll(null); } catch (e) { toast(errorText(e, lang), true); }
    setSending(false);
  };
  const open = async (m: Msg) => { try { toast(t('يُحمّل الملف', 'Downloading')); await openFile(`/api/v2/my/messages/${m._id}/file`, m.file?.name || '', m.file?.mimetype); } catch (e) { toast(errorText(e, lang), true); } };
  // Someone is hidden: everything is asked for again, without their words
  const block = async (m: Msg) => {
    setOn(null);
    if (!await ask({ t: t(`حظر ${m.name}؟`, `Block ${m.name}?`), s: t('تختفي رسائله من عندك في كل المجموعات، ويصل بلاغ إلى الأكاديمية. لا يصله إشعار بذلك، ويمكنك إلغاء الحظر من الإعدادات.', 'Their messages disappear for you in every group, and the academy is told. They are not told. You can undo this in the settings.'), yes: t('حظر', 'Block'), bad: true })) return;
    try { await api(`/api/v2/my/messages/${m._id}/block`, { method: 'POST' }); since.current = ''; setMsgs({}); await look(); touch('/api/v2/my/'); toast(t(`حظرت ${m.name}`, `${m.name} is blocked`)); } catch (e) { toast(errorText(e, lang), true); }
  };
  const stop = async (m: Msg) => {
    setOn(null);
    if (!await ask({ t: `توقف ${m.name} عن الكتابة؟`, s: 'يفضل يقرأ المحادثة ويحضر محاضراته عادي، بس ما يقدرش يكتب هنا. ترجّعه من تفاصيل المجموعة.', yes: 'إيقاف', bad: true })) return;
    try { await api(`/api/v2/my/messages/${m._id}/stop`, { method: 'POST' }); touch(base); toast(`${m.name} اتوقف عن الكتابة`); } catch (e) { toast(errorText(e, lang), true); }
  };
  const agree = async () => { try { await api('/api/v2/my/chat-rules', { method: 'POST' }); setHead((o) => (o ? { ...o, rules: true } : o)); } catch (e) { toast(errorText(e, lang), true); } };
  const g = head?.group, name = g ? t(g.nameAr, g.nameEn || g.nameAr) : '';

  const bubble = ({ item: m, index: i }: { item: Msg; index: number }) => {
    const before = list[i + 1], newDay = !before || dayKey(before.at) !== dayKey(m.at), same = !newDay && before && !before.deleted && before.name === m.name && before.mine === m.mine;
    const fg = m.mine ? '#fff' : c.ink, dim = m.mine ? '#f3dfd6' : c.ink3, img = m.file?.mimetype.startsWith('image/');
    return (
      <View>
        {newDay ? <View style={{ alignSelf: 'center', marginVertical: 12, paddingVertical: 3, paddingHorizontal: 12, borderRadius: 9, backgroundColor: c.fld }}><T f="b" size={13} lh={20} c="ink3">{near(m.at, lang)}</T></View> : null}
        {m.deleted ? <T v="xs" c="ink3" center style={{ marginBottom: 12 }}>{t('رسالة محذوفة', 'Message deleted')}</T> : (
          <Rw g={8} style={{ alignItems: 'flex-end', alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '88%', width: m.poll || (m.file && !img) ? '88%' : undefined, marginBottom: m.likes ? 22 : same ? 6 : 12 }}>
            {m.mine ? null : <Avatar name={m.name} s={34} />}
            <Pressable onPress={() => setOn(m)} onLongPress={() => setOn(m)} accessibilityRole="button" accessibilityLabel={`${m.name}: ${m.text || m.poll?.question || m.file?.name || ''}`} style={{ flexShrink: 1, flexGrow: m.poll || (m.file && !img) ? 1 : 0, minWidth: 0, paddingTop: 9, paddingBottom: 7, paddingHorizontal: 14, borderRadius: 18, borderBottomEndRadius: m.mine ? 4 : 18, borderBottomStartRadius: m.mine ? 18 : 4, borderWidth: m.mine ? 0 : 1, borderColor: c.edge, ...(m.mine ? WINEB : { backgroundColor: c.bub }) }}>
              {m.mine ? null : <Rw g={8} style={{ marginBottom: 1 }}><T f="b" size={13.5} lh={21} c="brt">{m.name}</T>{m.staff ? <Tag k="gb" t={t('الأكاديمية', 'Academy')} style={{ minHeight: 21, paddingHorizontal: 7 }} /> : null}</Rw>}
              {m.replyTo ? <View style={{ paddingVertical: 6, paddingHorizontal: 11, marginBottom: 6, borderRadius: 10, backgroundColor: m.mine ? 'rgba(255,255,255,.14)' : c.fld }}><T f="b" size={13.5} lh={21} c={fg}>{m.replyTo.name}</T><T size={13.5} lh={21} c={fg} lines={1}>{m.replyTo.text}</T></View> : null}
              {img ? <Tap onPress={() => open(m)} accessibilityLabel={m.file?.name}><Pic src={{ uri: `${API_URL}/api/v2/my/messages/${m._id}/file`, headers: authHeader() }} style={{ width: 210, height: 210, borderRadius: 12, marginVertical: 4, backgroundColor: c.fld2 }} /></Tap> : null}
              {m.text ? <T size={15.5} lh={26} c={fg} selectable>{m.text}</T> : null}
              {m.file && !img ? (
                <Tap onPress={() => open(m)} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 6, padding: 9, borderRadius: 12, backgroundColor: m.mine ? 'rgba(255,255,255,.14)' : c.fld }}>
                  <View style={{ width: 42, height: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7c1027' }}><N size={12.5} c="#fff">{kind(m.file)}</N></View>
                  <F1><T f="b" size={14} lh={21} c={fg} lines={1}>{m.file.name}</T><N size={12.5} lh={18} f="dm" c={dim}>{size(m.file.size)}</N></F1><Icon n="download" s={19} c={fg} />
                </Tap>
              ) : null}
              {m.poll ? (
                <Cl g={7} style={{ marginTop: 2 }}>
                  <T v="h3" c={fg}>{m.poll.question}</T>
                  {m.poll.options.map((x, k) => { const pc = m.poll?.total ? Math.round((x.n / m.poll?.total) * 100) : 0, my = m.poll?.mine === k; return (
                    <Tap key={k} onPress={() => act(`/api/v2/my/messages/${m._id}/vote`, { option: k })} accessibilityState={{ selected: my }} style={{ overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 13, borderRadius: 11, backgroundColor: m.mine ? c.card : isDark ? c.fld2 : c.fld, borderWidth: 2, borderColor: my ? (m.mine ? '#f0d29a' : c.brt) : 'transparent' }}>
                      <View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, width: `${pc}%`, backgroundColor: isDark ? '#5b4318' : '#f7e2b8' }} />
                      <F1><T f="b" size={14.5} lh={22}>{x.text}</T></F1>{my ? <Icon n="check" s={17} /> : null}<N size={14}>{`${pc}%`}</N>
                    </Tap>
                  ); })}
                  <T size={13} lh={19} c={dim}>{votes(m.poll.total, t)}</T>
                </Cl>
              ) : null}
              <Rw g={4} style={{ justifyContent: 'flex-end', marginTop: 1 }}>{m.reports ? <Icon n="message-circle-warning" s={15} c="bad" /> : null}<T size={12.5} lh={18} c={dim}>{time(m.at, lang)}</T></Rw>
              {m.likes ? (
                <Pressable onPress={() => (m.mine ? null : act(`/api/v2/my/messages/${m._id}/like`))} hitSlop={10} accessibilityLabel={t(`${m.likes} إعجاب`, `${m.likes} likes`)} style={{ position: 'absolute', bottom: -13, start: 14, flexDirection: 'row', alignItems: 'center', gap: 4, height: 25, paddingHorizontal: 8, borderRadius: 8, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.line }}>
                  <Icon n="heart" s={14} c="brt" fill={m.liked} /><N size={12.5} lh={18} c="ink2">{m.likes}</N>
                </Pressable>
              ) : null}
            </Pressable>
          </Rw>
        )}
      </View>
    );
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock />
      <Rw g={6} style={{ paddingTop: top, paddingHorizontal: 10, minHeight: top + 58, borderBottomWidth: 1, borderColor: c.line }}>
        <Ib n="chevron-right" s={26} label={t('رجوع', 'Back')} onPress={() => goBack(home)} />
        <Tap onPress={() => router.push(info as any)} accessibilityLabel={t('تفاصيل المجموعة', 'Group details')} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Sqi n="messages-square" k="br" box={42} s={21} /><F1><T f="b" lh={23} lines={1}>{name}</T><T v="xs" c="ink3" lines={1}>{(g as any)?.schedule || (g?.program ? t(g.program.titleAr, g.program.titleEn || g.program.titleAr) : '')}</T></F1>
        </Tap>
        <Ib n="info" s={23} label={t('تفاصيل المجموعة', 'Group details')} onPress={() => router.push(info as any)} />
      </Rw>
      {err && !head ? <View style={{ flex: 1 }}><Fail e={err} retry={look} /></View> : !head ? <View style={{ flex: 1, justifyContent: 'center' }}><Loading /></View> : list.length ? (
        <FlatList data={list} inverted keyExtractor={(m) => m._id} renderItem={bubble} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6 }} onEndReached={back} onEndReachedThreshold={0.4} keyboardShouldPersistTaps="handled" ListFooterComponent={more ? <ActivityIndicator color={c.gold} style={{ margin: 14 }} /> : undefined} showsVerticalScrollIndicator={false} />
      ) : <View style={{ flex: 1, justifyContent: 'center' }}><Empty icon="messages-square" t={t('ابدأ المحادثة', 'Start the conversation')} s={t('رسالتك تصل إلى أعضاء المجموعة والأكاديمية.', 'Your message reaches the group’s members and the academy.')} /></View>}
      {head?.stopped ? (
        <View style={{ paddingTop: 14, paddingHorizontal: 20, paddingBottom: Math.max(bottom, 14), borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg }}><T v="sm" c="ink2" center>{t('أوقفت الأكاديمية الكتابة لك في هذه المجموعة. تواصل معنا للاستفسار.', 'The academy has stopped you from writing in this group. Contact us to ask why.')}</T></View>
      ) : head ? (
        <View style={{ paddingTop: 10, paddingHorizontal: 14, paddingBottom: Math.max(bottom, 10), borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg }}>
          {reply ? <Rw g={9} style={{ marginBottom: 8, paddingStart: 12, borderRadius: 12, backgroundColor: c.fld }}><Icon n="reply" s={18} c="brt" /><F1><T size={14} lh={22} lines={1}><T f="b" size={14}>{reply.name} </T>{reply.text || reply.poll?.question || reply.file?.name}</T></F1><Ib n="x" s={18} label={t('إلغاء الرد', 'Cancel the reply')} onPress={() => setReply(null)} /></Rw> : null}
          <Rw g={8} style={{ alignItems: 'flex-end' }}>
            <Ib n="plus" s={23} kind="f" box={46} label={t('إرفاق', 'Attach')} onPress={() => setClip(true)} />
            <TextInput value={text} onChangeText={setText} multiline maxLength={2000} placeholder={t('اكتب رسالة', 'Write a message')} placeholderTextColor={c.ink3} accessibilityLabel={t('اكتب رسالة', 'Write a message')} selectionColor={c.gold} style={[{ flex: 1, minWidth: 0, minHeight: 46, maxHeight: 130, paddingHorizontal: 15, paddingVertical: 11, borderRadius: 15, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, color: c.ink, fontSize: 16, fontFamily: 'Cairo_500Medium', outlineWidth: 0, textAlign: align } as any]} />
            <Tap onPress={() => send()} disabled={sending || !text.trim()} accessibilityLabel={t('إرسال', 'Send')} style={{ width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.br, opacity: sending || !text.trim() ? 0.45 : 1 }}>{sending ? <ActivityIndicator color="#fff" /> : <View style={{ transform: [{ scaleX: lang === 'ar' ? -1 : 1 }] }}><Icon n="send-horizontal" s={21} c="#fff" /></View>}</Tap>
          </Rw>
        </View>
      ) : null}

      <Sheet open={!!on} onClose={() => setOn(null)}>
        {on ? (
          <>
            <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, marginBottom: 8, backgroundColor: c.fld }}><T v="sm" c="ink2" lines={2}>{on.text || on.poll?.question || on.file?.name}</T></View>
            {on.mine ? null : <Row icon="heart" t={on.liked ? t('إلغاء الإعجاب', 'Unlike') : t('أعجبني', 'Like')} arrow={false} onPress={() => { act(`/api/v2/my/messages/${on._id}/like`); setOn(null); }} />}
            <Row icon="reply" t={t('رد', 'Reply')} arrow={false} onPress={() => { setReply(on); setOn(null); }} />
            {on.text ? <Row icon="copy" t={t('نسخ النص', 'Copy the text')} arrow={false} onPress={() => { copy(on.text!, t('نُسخ النص', 'Copied')); setOn(null); }} /> : null}
            {on.mine || head?.canManage ? null : <Row icon="message-circle-warning" t={t('أبلغ عن الرسالة', 'Report this message')} s={t('تراجعها إدارة الأكاديمية', 'The academy reviews it')} arrow={false} onPress={() => { act(`/api/v2/my/messages/${on._id}/report`, undefined, t('وصل البلاغ إلى الأكاديمية', 'The academy has been told')); setOn(null); }} />}
            {on.mine || on.staff || head?.canManage ? null : <Row icon="ban" k="bad" t={t(`حظر ${on.name}`, `Block ${on.name}`)} s={t('لا ترى رسائله بعد الآن', 'You no longer see their messages')} arrow={false} onPress={() => block(on)} />}
            {on.mine || on.staff || !head?.canManage ? null : <Row icon="ban" k="bad" t={`إيقاف ${on.name} عن الكتابة`} s="في المجموعة دي بس" arrow={false} onPress={() => stop(on)} />}
            {on.mine || head?.canManage ? <Row icon="trash-2" k="bad" badT t={t('حذف الرسالة', 'Delete the message')} arrow={false} onPress={() => remove(on)} /> : null}
          </>
        ) : null}
      </Sheet>
      <Sheet open={head?.rules === false} onClose={() => goBack(home)} t={t('قواعد المحادثة', 'Chat rules')} foot={<Btn t={t('أوافق', 'I agree')} onPress={agree} />}>
        <Cl g={12} style={{ paddingBottom: 6 }}>{RULES.map(([ic, ar, en]) => <Rw key={en} g={12} style={{ alignItems: 'flex-start' }}><Icon n={ic} s={21} c="brt" /><F1><T c="ink2">{t(ar, en)}</T></F1></Rw>)}</Cl>
      </Sheet>
      <Sheet open={clip} onClose={() => setClip(false)} t={t('إرفاق', 'Attach')}>
        <Rw g={12} style={{ paddingTop: 4 }}>
          {([['smartphone', t('الكاميرا', 'Camera'), () => attach('camera')], ['image', t('صورة', 'Photo'), () => attach('gallery')], ['file-text', t('ملف', 'File'), () => attach('file')], ['chart-column', t('تصويت', 'Poll'), () => { setClip(false); setPoll(['', '', '', '']); }]] as const).map(([ic, x, f]) => (
            <Tap key={x} onPress={f} style={{ flex: 1, alignItems: 'center', gap: 7 }}><View style={{ alignSelf: 'stretch', height: 76, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.rs }}><Icon n={ic} s={27} c="brt" /></View><T f="b" size={14}>{x}</T></Tap>
          ))}
        </Rw>
      </Sheet>
      <Sheet open={!!poll} onClose={() => setPoll(null)} t={t('تصويت جديد', 'New poll')} foot={<Btn t={t('أرسل التصويت', 'Send the poll')} loading={sending} onPress={sendPoll} />}>
        <Cl g={14}>{[t('السؤال', 'Question'), t('الخيار الأول', 'First option'), t('الخيار الثاني', 'Second option'), t('الخيار الثالث', 'Third option')].map((x, k) => <Field key={k} label={x} hint={k === 3 ? t('اختياري', 'optional') : undefined} value={poll?.[k] || ''} onChange={(v) => setPoll((o) => (o || ['', '', '', '']).map((y, j) => (j === k ? v : y)))} />)}</Cl>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

type Info = Group & { files: { _id: string; name: string; mimetype: string; size: number; at: string }[]; members: any; stopped?: { _id: string; name: string; at: string }[] };
export function GroupInfo({ id, home }: { id: string; home: string }) {
  const { t, lang } = useI18n();
  const q = useQuery<Info>(`/api/v2/my/groups/${id}`);
  const { me } = useSession();
  const mute = async (muted: boolean) => { if (q.data) q.set({ ...q.data, muted }); try { await api(`/api/v2/my/groups/${id}/mute`, { method: 'POST', body: { muted } }); touch('/api/v2/my/groups'); } catch (e) { toast(errorText(e, lang), true); q.reload(); } };
  const allow = async (p: { _id: string; name: string }) => { try { await api(`/api/v2/my/groups/${id}/allow`, { method: 'POST', body: { person: p._id } }); toast(`${p.name} يقدر يكتب تاني`); q.reload(); } catch (e) { toast(errorText(e, lang), true); } };
  return (
    <Page t={t('تفاصيل المجموعة', 'Group details')} home={home}>
      <Q q={q}>
        {(g) => {
          const who = (Array.isArray(g.members) ? g.members : []) as { name: string; me: boolean }[];
          return (
            <>
              <View style={{ alignItems: 'center', gap: 3, paddingTop: 10, paddingBottom: 22 }}><Sqi n="messages-square" k="br" box={96} s={44} /><T v="h1" size={22} lh={33} center style={{ marginTop: 12 }}>{t(g.nameAr, g.nameEn || g.nameAr)}</T><T c="ink2" center>{[g.program ? t(g.program.titleAr, g.program.titleEn || g.program.titleAr) : '', people(who.length, t)].filter(Boolean).join(' · ')}</T></View>
              <Row icon={g.muted ? 'bell-off' : 'bell'} t={t('إشعارات المجموعة', 'Group alerts')} s={g.muted ? t('مكتومة', 'Muted') : t('مفعّلة', 'On')} end={<Switch on={!g.muted} onChange={(v) => mute(!v)} label={t('إشعارات المجموعة', 'Group alerts')} />} />
              {g.instructor ? <Row icon="user-round" t={g.instructor} s={t('المحاضر', 'Lecturer')} /> : null}
              {(g as any).schedule ? <Row icon="calendar-days" t={(g as any).schedule} s={t('مواعيد المجموعة', 'The group’s times')} /> : null}
              {g.files.length ? <><T v="h2" style={{ marginTop: 26, marginBottom: 4 }}>{t('الملفات', 'Files')}</T>{g.files.map((f) => <Row key={f._id} lead={<View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7c1027' }}><N size={12.5} c="#fff">{kind(f)}</N></View>} t={f.name} s={`${size(f.size)} · ${near(f.at, lang)}`} arrow={false} end={<Icon n="download" s={21} c="ink3" />} onPress={() => openFile(`/api/v2/my/messages/${f._id}/file`, f.name, f.mimetype).catch((e) => toast(errorText(e, lang), true))} />)}</> : null}
              {g.stopped?.length ? <><T v="h2" style={{ marginTop: 26, marginBottom: 4 }}>متوقفين عن الكتابة</T>{g.stopped.map((p) => <Row key={p._id} lead={<Avatar name={p.name} />} t={p.name} s={near(p.at, lang)} arrow={false} end={<Btn k="s" t="رجّعه" onPress={() => allow(p)} />} />)}</> : null}
              {who.length ? <><T v="h2" style={{ marginTop: 26, marginBottom: 4 }}>{t('الأعضاء', 'Members')}</T>{who.map((m, i) => <Row key={i} lead={<Avatar name={m.name} />} t={m.me ? t('أنت', 'You') : m.name} />)}</> : null}
              {me?.user.isStaff ? null : <T v="sm" c="ink3" style={{ marginTop: 20 }}>{t('يرى الأعضاء أول اسمين منك فقط، ولا يظهر رقمك لأحد.', 'Members see only your first two names. Your number is not shown to anyone.')}</T>}
            </>
          );
        }}
      </Q>
    </Page>
  );
}

export function GroupRows({ items, to }: { items: Group[]; to: string }) {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  return (
    <>
      {items.map((g) => (
        <Tap key={g._id} onPress={() => router.push(`${to}/${g._id}` as any)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 84, paddingVertical: 9 }}>
          <Sqi n="messages-square" k="br" box={56} s={27} />
          <F1>
            <Rw g={6}><T f="b" size={15.5} lh={24} lines={1} style={{ flexShrink: 1 }}>{t(g.nameAr, g.nameEn || g.nameAr)}</T>{g.muted ? <Icon n="bell-off" s={15} c="ink3" /> : null}</Rw>
            <T size={13.5} lh={21.5} f={g.unread ? 'b' : 'm'} c={g.unread ? 'ink' : 'ink3'} lines={1}>{g.last ? `${g.last.mine ? t('أنت', 'You') : g.last.name}: ${g.last.text}` : people(g.members, t)}</T>
          </F1>
          <View style={{ alignItems: 'flex-end', gap: 5 }}>{g.last ? <T size={13} lh={19} c="ink3">{dayKey(g.last.at) === todayKey() ? time(g.last.at, lang) : near(g.last.at, lang)}</T> : null}{g.unread ? <View style={{ minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: c.gold }}><T f="d" size={12.5} lh={20} c="#3a0712">{g.unread > 98 ? '99+' : g.unread}</T></View> : null}</View>
        </Tap>
      ))}
    </>
  );
}

// Those this person blocked, to undo it
export function Blocks() {
  const { t, lang } = useI18n();
  const q = useQuery<{ items: { _id: string; name: string; at: string }[] }>('/api/v2/my/blocks');
  const undo = async (b: { _id: string; name: string }) => { try { await api(`/api/v2/my/blocks/${b._id}`, { method: 'DELETE' }); touch('/api/v2/my/'); toast(t(`ألغيت حظر ${b.name}`, `${b.name} is unblocked`)); q.reload(); } catch (e) { toast(errorText(e, lang), true); } };
  return (
    <Page t={t('الأشخاص المحظورون', 'Blocked people')} home="/settings">
      <Q q={q}>
        {(d) => (d.items.length ? (
          <>{d.items.map((b) => <Row key={b._id} lead={<Avatar name={b.name} />} t={b.name} s={near(b.at, lang)} arrow={false} end={<Btn k="s" t={t('إلغاء الحظر', 'Unblock')} onPress={() => undo(b)} />} />)}</>
        ) : <Empty icon="ban" t={t('لم تحظر أحداً', 'Nobody is blocked')} s={t('لحظر عضو، اضغط على رسالته في المجموعة واختر «حظر».', 'To block a member, press their message in the group and choose “Block”.')} />)}
      </Q>
    </Page>
  );
}
