// The academy's paper documents in the portal. The design is the website's own file
// (/assets/js/doc-nibras.js), so staff and customers always see the same paper; nothing is stored,
// the PDF is made when it is downloaded.
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { academyProfile } from './Print.jsx';

let kit = null;
export function loadDocKit() {
  if (window.NibrasDoc) return Promise.resolve(window.NibrasDoc);
  kit = kit || new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/assets/js/doc-nibras.js?v=20261228b';
    s.onload = () => resolve(window.NibrasDoc);
    s.onerror = () => { kit = null; s.remove(); reject(new Error('The document design could not be loaded.')); };
    document.head.appendChild(s);
  });
  return kit;
}
// kind: receipt | issued | account | payslip | commission (the functions of doc-nibras.js)
async function specOf(kind, data) {
  const [K, academy] = await Promise.all([loadDocKit(), academyProfile()]);
  return [K, K[kind]({ ...data, academy: data.academy || academy || undefined })];
}

export function Paper({ kind, data }) {
  const box = useRef(null);
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const key = JSON.stringify(data);
  useEffect(() => {
    let on = true;
    setFailed(false);
    specOf(kind, data).then(([K, s]) => on && box.current && K.mount(box.current, s)).catch(() => on && setFailed(true));
    return () => { on = false; };
  }, [kind, key]);
  return failed ? <p className="card empty">{t('paperFailed')}</p> : <div className="paper" ref={box} />;
}

export function PaperButtons({ kind, data, small, label, onlyDownload }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(false);
  const act = async (how) => {
    setBusy(how); setError(false);
    try {
      const [K, s] = await specOf(kind, data);
      await K[how](s);
      api('/api/v2/reports/printed', { method: 'POST', body: { what: `paper:${kind}`, title: s.file } }).catch(() => {});
    } catch (e) { console.error(e); setError(true); } finally { setBusy(''); }
  };
  const size = small ? ' btn--small' : '';
  return (
    <>
      <button type="button" className={`btn ${onlyDownload ? 'btn--ghost' : 'btn--primary'}${size} no-print`} disabled={!!busy} onClick={() => act('download')}>{busy === 'download' ? t('paperMaking') : label || t('paperDownload')}</button>
      {!onlyDownload && <button type="button" className={`btn btn--ghost${size} no-print`} disabled={!!busy} onClick={() => act('print')}>{t('print')}</button>}
      {error && <small className="late no-print">{t('paperFailed')}</small>}
    </>
  );
}
