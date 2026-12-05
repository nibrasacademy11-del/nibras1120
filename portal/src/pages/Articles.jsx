// The website's articles (5 Dec 2026): written here, shown on the home page and at /articles.
// The star ("featured") puts an article first; then the newest.
import { useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Loading, Modal, Pill, useAction, useLoad } from '../components/ui.jsx';
import { ImagePick } from './Website.jsx';

const day = (v) => (v ? String(v).slice(0, 10) : '');

export default function Articles() {
  const { t, fmtDay } = useI18n();
  const [status, setStatus] = useState('');
  const state = useLoad(`/api/v2/website/articles${status ? `?status=${status}` : ''}`, [status]);
  const [editing, setEditing] = useState(null);
  const done = () => { setEditing(null); state.reload(); };
  const star = (a) => api(`/api/v2/website/articles/${a._id}`, { method: 'PUT', body: { featured: !a.featured } }).then(state.reload);
  const remove = (a) => window.confirm(t('ar_deleteConfirm').replace('{t}', a.titleAr)) && api(`/api/v2/website/articles/${a._id}`, { method: 'DELETE' }).then(state.reload);
  return (
    <section className="card">
      <div className="card-head">
        <p className="muted" style={{ margin: 0 }}><small>{t('ar_hint')}</small></p>
        <span className="grow" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('status')}>
          <option value="">{t('all')}</option><option value="published">{t('ar_published')}</option><option value="draft">{t('ar_draft')}</option>
        </select>
        <button type="button" className="btn btn--primary" onClick={() => setEditing({})}>+ {t('ar_new')}</button>
      </div>
      <Loading state={state}>
        {(d) => (!d.items.length ? <p className="empty">{t('ar_none')}</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th aria-label={t('ar_featured')}>★</th><th>{t('ar_title')}</th><th>{t('status')}</th><th>{t('date')}</th><th>{t('ar_views')}</th><th /></tr></thead>
              <tbody>{d.items.map((a) => (
                <tr key={a._id}>
                  <td><button type="button" className={`star-btn${a.featured ? ' on' : ''}`} aria-pressed={a.featured} title={t('ar_featuredHint')} onClick={() => star(a)}>{a.featured ? '★' : '☆'}</button></td>
                  <td><strong>{a.titleAr}</strong>{a.titleEn && <><br /><small className="muted" dir="ltr">{a.titleEn}</small></>}</td>
                  <td><Pill tone={a.status === 'published' ? 'ok' : 'muted'}>{t(a.status === 'published' ? 'ar_published' : 'ar_draft')}</Pill></td>
                  <td className="nowrap">{a.publishedAt ? fmtDay(a.publishedAt) : '—'}</td>
                  <td>{a.views || 0}</td>
                  <td className="nowrap">
                    {a.status === 'published' && <a className="btn btn--small btn--ghost" href={`/articles/${encodeURIComponent(a.slug)}`} target="_blank" rel="noreferrer">{t('ar_view')} ↗</a>}
                    <button type="button" className="btn btn--small" onClick={() => setEditing({ id: a._id })}>{t('edit')}</button>
                    <button type="button" className="btn btn--small btn--ghost" onClick={() => remove(a)}>{t('wsDelete')}</button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ))}
      </Loading>
      {editing && <ArticleDialog id={editing.id} onClose={() => setEditing(null)} onSaved={done} />}
    </section>
  );
}

function ArticleDialog({ id, onClose, onSaved }) {
  const state = useLoad(id ? `/api/v2/website/articles/${id}` : null, [id]);
  if (id && !state.data) return <Modal title="…" onClose={onClose}><Loading state={state}>{() => null}</Loading></Modal>;
  return <ArticleForm item={id ? state.data.item : null} onClose={onClose} onSaved={onSaved} />;
}

function ArticleForm({ item, onClose, onSaved }) {
  const { t } = useI18n();
  const [f, setF] = useState({
    titleAr: item?.titleAr || '', titleEn: item?.titleEn || '', slug: item?.slug || '', excerptAr: item?.excerptAr || '', excerptEn: item?.excerptEn || '',
    bodyAr: item?.bodyAr || '', bodyEn: item?.bodyEn || '', image: item?.image || '', featured: !!item?.featured, status: item?.status || 'draft',
    publishedAt: day(item?.publishedAt), seoTitleAr: item?.seoTitleAr || '', seoDescriptionAr: item?.seoDescriptionAr || '', seoTitleEn: item?.seoTitleEn || '', seoDescriptionEn: item?.seoDescriptionEn || ''
  });
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = (status) => (e) => {
    if (e) e.preventDefault();
    const body = { ...f, status: status || f.status, publishedAt: f.publishedAt || null };
    if (!body.slug) delete body.slug;
    run(() => api(item ? `/api/v2/website/articles/${item._id}` : '/api/v2/website/articles', { method: item ? 'PUT' : 'POST', body })).then(onSaved).catch(() => {});
  };
  return (
    <Modal title={item ? `${t('edit')}: ${item.titleAr}` : t('ar_new')} onClose={onClose} wide>
      <form className="form-grid" onSubmit={save()}>
        <Field label={`${t('ar_title')} *`}><input required maxLength={200} value={f.titleAr} onChange={set('titleAr')} /></Field>
        <Field label={`${t('ar_title')} (EN)`}><input dir="ltr" maxLength={200} value={f.titleEn} onChange={set('titleEn')} /></Field>
        <Field label={t('ar_excerpt')} hint={t('ar_excerptHint')} wide><textarea rows={2} maxLength={400} value={f.excerptAr} onChange={set('excerptAr')} /></Field>
        <Field label={`${t('ar_excerpt')} (EN)`} wide><textarea dir="ltr" rows={2} maxLength={400} value={f.excerptEn} onChange={set('excerptEn')} /></Field>
        <Field label={t('ar_body')} hint={t('ar_bodyHint')} wide><textarea rows={14} value={f.bodyAr} onChange={set('bodyAr')} /></Field>
        <Field label={`${t('ar_body')} (EN)`} wide><textarea dir="ltr" rows={8} value={f.bodyEn} onChange={set('bodyEn')} /></Field>
        <div className="field">{t('wsImage')}<ImagePick value={f.image} onChange={(image) => setF({ ...f, image })} /></div>
        <div className="stack">
          <label className="check"><input type="checkbox" checked={f.featured} onChange={set('featured')} /> ★ {t('ar_featured')}</label>
          <small className="muted">{t('ar_featuredHint')}</small>
          <Field label={t('status')}><select value={f.status} onChange={set('status')}><option value="draft">{t('ar_draft')}</option><option value="published">{t('ar_published')}</option></select></Field>
          <Field label={t('ar_date')} hint={t('ar_dateHint')}><input type="date" value={f.publishedAt} onChange={set('publishedAt')} /></Field>
        </div>
        <Field label={t('wsSlug')} hint={t('ar_slugHint')}><input dir="ltr" value={f.slug} onChange={set('slug')} placeholder="how-to-choose-a-diploma" /></Field>
        <Field label={t('wsSeoTitle')}><input value={f.seoTitleAr} onChange={set('seoTitleAr')} /></Field>
        <Field label={t('wsSeoDesc')} wide><input value={f.seoDescriptionAr} onChange={set('seoDescriptionAr')} /></Field>
        <Field label={`${t('wsSeoTitle')} (EN)`}><input dir="ltr" value={f.seoTitleEn} onChange={set('seoTitleEn')} /></Field>
        <Field label={`${t('wsSeoDesc')} (EN)`} wide><input dir="ltr" value={f.seoDescriptionEn} onChange={set('seoDescriptionEn')} /></Field>
        <div className="field--wide"><ErrorBox error={error} /></div>
        <div className="row field--wide">
          <button className="btn btn--primary" disabled={busy}>{t('save')}</button>
          {f.status !== 'published' && <button type="button" className="btn" disabled={busy} onClick={save('published')}>{t('ar_publishNow')}</button>}
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
