// A module's "test yourself" quiz (written by the owner or the assistant) and the customers'
// ratings of each lecture (1 Dec 2026). Neither counts toward attendance or certificates.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Loading, Modal, Pill, useAction, useLoad } from '../components/ui.jsx';

const blankQuestion = () => ({ q: '', options: ['', ''], answer: 0 });

export const starsText = (avg) => {
  const n = Math.round(Number(avg) || 0);
  return '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));
};

export function QuizEditor({ module: m, canEdit, onClose, onSaved }) {
  const { t, label } = useI18n();
  const state = useLoad(`/api/v2/modules/${m._id}/quiz`, [m._id]);
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState('');
  const { busy, error, run } = useAction();
  const questions = list || (state.data ? (state.data.questions.length ? state.data.questions : [blankQuestion()]) : []);
  const change = (fn) => { setMsg(''); setList(fn(questions.map((q) => ({ ...q, options: [...q.options] })))); };
  const save = () => run(() => api(`/api/v2/modules/${m._id}/quiz`, {
    method: 'PUT',
    body: { questions: questions.filter((q) => q.q.trim() || q.options.some((o) => o.trim())).map((q) => ({ ...q, options: q.options.map((o) => o.trim()) })) }
  })).then((r) => { setList(r.questions.length ? r.questions : [blankQuestion()]); setMsg(t('qz_saved')); if (onSaved) onSaved(); }).catch(() => {});

  return (
    <Modal title={`${t('qz_title')}: ${label({ ar: m.titleAr, en: m.titleEn })}`} onClose={onClose} wide>
      <p className="muted"><small>{t('qz_hint')}</small></p>
      <Loading state={state}>
        {(d) => (
          <>
            {d.stats.takers > 0 && <p><Pill tone="gold">{t('qz_stats').replace('{takers}', d.stats.takers).replace('{avg}', d.stats.average ?? 0)}</Pill></p>}
            {!canEdit && !d.questions.length && <p className="empty">{t('qz_none')}</p>}
            {questions.map((q, i) => (
              <fieldset key={i} className="quiz-q" disabled={!canEdit}>
                <div className="quiz-q__head">
                  <strong>{i + 1}.</strong>
                  <textarea aria-label={`${t('qz_question')} ${i + 1}`} placeholder={t('qz_question')} maxLength={500} value={q.q} onChange={(e) => change((l) => { l[i].q = e.target.value; return l; })} />
                  {canEdit && <button type="button" className="btn btn--small btn--ghost" onClick={() => change((l) => l.filter((_, k) => k !== i))}>{t('qz_remove')}</button>}
                </div>
                {q.options.map((o, j) => (
                  <div key={j} className="quiz-opt">
                    <label><input type="radio" name={`right-${i}`} checked={q.answer === j} onChange={() => change((l) => { l[i].answer = j; return l; })} /> {t('qz_right')}</label>
                    <input type="text" aria-label={`${t('qz_option')} ${j + 1}`} placeholder={`${t('qz_option')} ${j + 1}`} maxLength={200} value={o} onChange={(e) => change((l) => { l[i].options[j] = e.target.value; return l; })} />
                    {canEdit && q.options.length > 2 && (
                      <button type="button" className="btn btn--small btn--ghost" aria-label={t('qz_remove')} onClick={() => change((l) => {
                        l[i].options = l[i].options.filter((_, k) => k !== j);
                        if (l[i].answer >= l[i].options.length) l[i].answer = 0;
                        else if (l[i].answer > j) l[i].answer -= 1;
                        return l;
                      })}>✕</button>
                    )}
                  </div>
                ))}
                {canEdit && q.options.length < 6 && <div><button type="button" className="btn btn--small btn--ghost" onClick={() => change((l) => { l[i].options.push(''); return l; })}>{t('qz_addOption')}</button></div>}
              </fieldset>
            ))}
            {canEdit && (
              <div className="row">
                {questions.length < 30 && <button type="button" className="btn btn--ghost" onClick={() => change((l) => [...l, blankQuestion()])}>{t('qz_addQuestion')}</button>}
                <span className="grow" />
                <button type="button" className="btn btn--primary" disabled={busy} onClick={save}>{t('qz_save')}</button>
              </div>
            )}
            {msg && <div className="alert alert--ok">{msg}</div>}
            <ErrorBox error={error} />
          </>
        )}
      </Loading>
    </Modal>
  );
}

export function LectureRatings({ lecture, onClose }) {
  const { t, fmtDate } = useI18n();
  const state = useLoad(`/api/v2/lectures/${lecture._id}/ratings`, [lecture._id]);
  return (
    <Modal title={`${t('lr_title')}: ${lecture.titleAr}`} onClose={onClose} wide>
      <p className="muted"><small>{t('lr_hint')}</small></p>
      <Loading state={state}>
        {(d) => (
          <>
            <div className="info-grid">
              <div className="info"><small>{t('lr_avg')}</small><div>{d.average === null ? '—' : <><span className="stars-inline">{starsText(d.average)}</span> <strong>{d.percent}%</strong></>}</div></div>
              <div className="info"><small>{t('lr_count')}</small><div><strong>{d.count}</strong></div></div>
            </div>
            {!d.items.length ? <p className="empty">{t('lr_none')}</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>{t('customer')}</th><th>{t('lr_avg')}</th><th>{t('lr_notes')}</th><th>{t('date')}</th></tr></thead>
                  <tbody>{d.items.map((r) => (
                    <tr key={r._id}>
                      <td>{r.customer ? <Link to={`/customers/${r.customer._id}`}>{r.customer.nameAr}</Link> : '—'}{r.customer && <><br /><small className="muted" dir="ltr">{r.customer.customerNo}</small></>}</td>
                      <td className="nowrap"><span className="stars-inline">{starsText(r.score)}</span> {r.percent}%</td>
                      <td>{r.comment || <span className="muted">—</span>}</td>
                      <td className="nowrap">{fmtDate(r.at)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Loading>
    </Modal>
  );
}
