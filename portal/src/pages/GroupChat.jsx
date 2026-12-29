// The conversation of a training group, for whoever runs the groups (28 Dec 2026): the alerts about
// a new or a reported message open here. The members write from the phone app.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Pill, useAction } from '../components/ui.jsx';

export default function GroupChat({ id }) {
  const { t, fmtDate } = useI18n();
  const [items, setItems] = useState(null);
  const [more, setMore] = useState(false);
  const [text, setText] = useState('');
  const [reported, setReported] = useState(false);
  const [stopped, setStopped] = useState([]);   // the members who may not write here
  const { busy, error, run } = useAction();
  const path = `/api/v2/my/groups/${id}/messages`;
  const put = (list, m) => list.map((x) => (x._id === m._id ? m : x));

  // the newest messages, kept with the older ones already opened
  const load = useCallback(() => api(path).then((d) => {
    setItems((old) => {
      const fresh = new Set(d.items.map((m) => m._id));
      const first = d.items[0]?._id;
      const before = (old || []).filter((m) => !fresh.has(m._id) && first && m._id < first);
      if (!before.length) setMore(d.more);
      return [...before, ...d.items];
    });
  }), [path]);
  const people = useCallback(() => api(`/api/v2/my/groups/${id}`).then((d) => setStopped(d.stopped || [])), [id]);
  useEffect(() => {
    run(load).catch(() => {});
    people().catch(() => {});
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load().catch(() => {}); }, 20000);
    return () => clearInterval(timer);
  }, [load, people, run]);

  const older = () => run(async () => { const d = await api(`${path}?before=${items[0]._id}`); setItems([...d.items, ...items]); setMore(d.more); }).catch(() => {});
  const send = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    run(async () => { const m = await api(path, { method: 'POST', body: { text } }); setItems((l) => [...(l || []).filter((x) => x._id !== m._id), m]); setText(''); }).catch(() => {});
  };
  const remove = (m) => window.confirm(t('gc_removeAsk')) && run(async () => { const r = await api(`/api/v2/my/messages/${m._id}`, { method: 'DELETE' }); setItems((l) => put(l, r)); }).catch(() => {});

  const stop = (m) => window.confirm(t('gc_stopAsk').replace('{name}', m.name)) && run(async () => { await api(`/api/v2/my/messages/${m._id}/stop`, { method: 'POST' }); await people(); }).catch(() => {});
  const allow = (p) => run(async () => { await api(`/api/v2/my/groups/${id}/allow`, { method: 'POST', body: { person: p._id } }); await people(); }).catch(() => {});

  const shown = (items || []).filter((m) => !reported || (m.reports > 0 && !m.deleted));
  return (
    <section className="card gchat">
      <label className="check"><input type="checkbox" checked={reported} onChange={(e) => setReported(e.target.checked)} /> {t('gc_onlyReported')}</label>
      {stopped.length > 0 && (
        <div className="gchat__stopped"><strong>{t('gc_stopped')}</strong>
          {stopped.map((p) => <span key={p._id}>{p.name} <button type="button" className="link" disabled={busy} onClick={() => allow(p)}>{t('gc_allow')}</button></span>)}
        </div>
      )}
      <ErrorBox error={error} />
      {more && <button type="button" className="btn btn--small btn--ghost" disabled={busy} onClick={older}>{t('gc_older')}</button>}
      {!items ? !error && <p className="muted">{t('loading')}</p> : !shown.length ? <p className="muted">{t('gc_empty')}</p> : (
        <ul className="gchat__list">
          {shown.map((m) => (
            <li key={m._id} className={`${m.mine ? 'is-mine' : ''}${m.reports > 0 && !m.deleted ? ' is-reported' : ''}`}>
              <div className="row"><strong>{m.name}</strong><small className="muted">{fmtDate(m.at)}</small>{m.reports > 0 && !m.deleted && <Pill tone="warn">{t('gc_reported')} ({m.reports})</Pill>}</div>
              {m.deleted ? <p className="muted">{t('gc_removed')}</p> : (
                <>
                  {m.replyTo && <q className="muted">{m.replyTo.name}: {m.replyTo.text}</q>}
                  {m.text && <p dir="auto">{m.text}</p>}
                  {m.file && <p><a href={`/api/v2/my/messages/${m._id}/file`}>{m.file.name}</a></p>}
                  {m.poll && <><p><strong>{m.poll.question}</strong></p><ul className="plain-list">{m.poll.options.map((o, i) => <li key={i}><span>{o.text}</span><b>{o.n} {t('gc_votes')}</b></li>)}</ul></>}
                  <button type="button" className="link" disabled={busy} onClick={() => remove(m)}>{t('gc_remove')}</button>
                  {!m.mine && !m.staff && <button type="button" className="link gchat__stop" disabled={busy} onClick={() => stop(m)}>{t('gc_stop')}</button>}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="row" onSubmit={send}>
        <input value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder={t('gc_write')} aria-label={t('gc_write')} style={{ flex: 1 }} />
        <button className="btn btn--primary" disabled={busy || !text.trim()}>{t('send')}</button>
      </form>
    </section>
  );
}
