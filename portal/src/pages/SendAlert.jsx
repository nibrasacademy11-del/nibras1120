// Send an alert (29 Dec 2026): the owner and the general manager write a discount or a piece of news,
// choose who gets it, see how many people that is, and it reaches their phones.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Loading, Pill, useAction, useLoad } from '../components/ui.jsx';

const WHO = ['customers', 'studying', 'not_studying', 'program', 'staff', 'team'];
const EMPTY = { kind: 'offer', title: '', body: '', audience: 'customers', target: '' };
const inside = (f) => ['staff', 'team'].includes(f.audience);

export default function SendAlert() {
  const { t, label, fmtDate } = useI18n();
  const list = useLoad('/api/v2/broadcasts');
  const programs = useLoad('/api/courses?limit=500');
  const teams = useLoad('/api/v2/teams');
  const [f, setF] = useState(EMPTY);
  const [reach, setReach] = useState(null);
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  const needs = f.audience === 'program' || f.audience === 'team';
  const chosen = !needs || Boolean(f.target);
  const kind = inside(f) ? 'news' : f.kind;
  const put = (x) => { setSent(false); setF((old) => ({ ...old, ...x })); };

  useEffect(() => {
    setReach(null);
    if (!chosen) return undefined;
    let on = true;
    api(`/api/v2/broadcasts/reach?${new URLSearchParams({ audience: f.audience, target: f.target, kind })}`).then((r) => on && setReach(r)).catch(() => {});
    return () => { on = false; };
  }, [f.audience, f.target, kind, chosen]);

  const submit = (e) => {
    e.preventDefault();
    if (!window.confirm(t('bc_confirm').replace('{n}', reach.people))) return;
    run(() => api('/api/v2/broadcasts', { method: 'POST', body: { ...f, kind } })).then(() => { setF({ ...EMPTY, audience: f.audience, target: f.target }); setSent(true); list.reload(); }).catch(() => {});
  };
  const options = f.audience === 'program'
    ? (programs.data?.courses || []).map((c) => [c._id, label({ ar: c.titleAr, en: c.titleEn })])
    : (teams.data?.items || []).filter((x) => x.active !== false).map((x) => [x._id, label({ ar: x.nameAr, en: x.nameEn })]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('bc_title')}</h1>
          <p className="muted" style={{ margin: 0 }}>{t('bc_intro')}</p>
        </div>
      </div>
      <section className="card">
        <form className="form-grid" onSubmit={submit}>
          <Field label={t('bc_to')}>
            <select id="sa-to" value={f.audience} onChange={(e) => put({ audience: e.target.value, target: '' })}>{WHO.map((k) => <option key={k} value={k}>{t(`bc_to_${k}`)}</option>)}</select>
          </Field>
          {needs && (
            <Field label={`${t(f.audience === 'program' ? 'bc_program' : 'bc_team')} *`}>
              <select id="sa-target" required value={f.target} onChange={(e) => put({ target: e.target.value })}><option value="">{t('bc_choose')}</option>{options.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
            </Field>
          )}
          {!inside(f) && (
            <Field label={t('bc_kind')} hint={t(f.kind === 'offer' ? 'bc_offerHint' : 'bc_newsHint')}>
              <select id="sa-kind" value={f.kind} onChange={(e) => put({ kind: e.target.value })}><option value="offer">{t('bc_offer')}</option><option value="news">{t('bc_news')}</option></select>
            </Field>
          )}
          <Field wide label={`${t('bc_head')} *`} hint={`${f.title.length} / 80`}><input id="sa-head" required minLength={3} maxLength={80} value={f.title} onChange={(e) => put({ title: e.target.value })} /></Field>
          <Field wide label={t('bc_text')} hint={`${f.body.length} / 400`}><textarea id="sa-text" rows={3} maxLength={400} value={f.body} onChange={(e) => put({ body: e.target.value })} /></Field>
          <div className="field--wide" role="status">
            {chosen && reach && <p style={{ margin: 0 }}>{t('bc_reach').replace('{n}', reach.people).replace('{p}', reach.onPhone)}</p>}
            {sent && <p style={{ margin: 0 }}><Pill tone="ok">{t('bc_done')}</Pill></p>}
            <ErrorBox error={error} />
          </div>
          <div className="row field--wide"><button className="btn btn--primary" disabled={busy || !reach?.people || f.title.trim().length < 3}>{t('bc_send')}</button></div>
        </form>
      </section>
      <h2 className="section-title">{t('bc_past')}</h2>
      <Loading state={list}>
        {(d) => (d.items.length ? (
          <div className="table-wrap card">
            <table className="table">
              <thead><tr><th>{t('bc_head')}</th><th>{t('bc_toWas')}</th><th>{t('bc_people')}</th><th>{t('bc_phones')}</th><th>{t('bc_by')}</th></tr></thead>
              <tbody>{d.items.map((x) => (
                <tr key={x._id}>
                  <td style={{ minWidth: 190 }}><strong>{x.title}</strong>{x.body && <><br /><small className="muted">{x.body}</small></>}</td>
                  <td>{t(`bc_to_${x.audience}`)}{x.targetName ? `: ${x.targetName}` : ''}</td>
                  <td>{x.people}</td>
                  <td>{x.status === 'sending' ? t('bc_sending') : x.phones}</td>
                  <td>{x.byName}<br /><small className="muted">{fmtDate(x.createdAt)}</small></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <section className="card empty"><p>{t('bc_none')}</p></section>)}
      </Loading>
    </>
  );
}
