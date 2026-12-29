// The customer's own papers on the website (28 Dec 2026): receipts, payment statements, price quotes
// and the account statement. The design is doc-nibras.js (shared with the staff portal), loaded only
// when a paper is opened. Nothing is stored: the PDF is made in the browser at the download.
// Uses apiFetch, esc and showToast from script.js.
(function () {
    const L = document.documentElement.lang === 'en' ? 'en' : 'ar';
    const T = L === 'en'
        ? { loading: 'Loading the document…', missing: 'This document is not available.', back: 'My payments', download: 'Download PDF', print: 'Print', making: 'Preparing the PDF…', failed: 'The PDF could not be made. Try again.' }
        : { loading: 'جارٍ تحميل المستند…', missing: 'هذا المستند غير متاح.', back: 'مدفوعاتي', download: 'تنزيل PDF', print: 'طباعة', making: 'جارٍ تجهيز ملف PDF…', failed: 'تعذّر تجهيز الملف. حاول مرة أخرى.' };
    let kit;
    const loadKit = () => (kit = kit || new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = '/assets/js/doc-nibras.js?v=20261228b';
        s.onload = () => resolve(window.NibrasDoc);
        s.onerror = () => { kit = null; s.remove(); reject(new Error('The document design could not be loaded.')); };
        document.head.appendChild(s);
    }));

    // type: receipt | issued | account
    async function specOf(type, id) {
        const url = type === 'receipt' ? `/api/v2/my/payments/${encodeURIComponent(id)}` : type === 'issued' ? `/api/v2/my/documents/${encodeURIComponent(id)}` : '/api/v2/my/finance';
        const [K, d] = await Promise.all([loadKit(), apiFetch(url)]);
        if (type === 'account') { if (!d.customer) throw Object.assign(new Error('No file'), { status: 404 }); return [K, K.account({ data: d, customer: d.customer, academy: d.academy })]; }
        return [K, K[type](d)];
    }
    async function act(btn, type, id, how, text) {
        const label = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = `<span class="pf-spinner" aria-hidden="true"></span> ${esc(text.making)}`;
        try {
            const [K, s] = await specOf(type, id);
            await K[how](s);
        } catch (e) {
            console.error('The document could not be made:', String((e && (e.message || e.type)) || e));
            showToast(text.failed, true);
        } finally { btn.disabled = false; btn.innerHTML = label; }
    }

    async function boot(page) {
        const q = new URLSearchParams(window.location.search);
        const type = ['receipt', 'issued', 'account'].includes(q.get('type')) ? q.get('type') : 'account';
        const id = q.get('id') || '';
        // Opened from the phone app: no menu, cart or links, only the paper
        const bare = q.get('bare') === '1';
        if (bare) document.querySelectorAll('.navbar, .mobile-menu, .footer, .cart-sidebar, .cart-overlay, .floating-cart, .whatsapp-float').forEach((el) => el.style.setProperty('display', 'none', 'important'));
        const back = bare ? '' : `<a class="pf-btn pf-btn--ghost" href="/pages/${L}/profile.html#payments"><i class="fas fa-arrow-${L === 'en' ? 'left' : 'right'}" aria-hidden="true"></i> ${esc(T.back)}</a>`;
        document.querySelectorAll('.lang-switch-btn').forEach((el) => { el.href = `${el.getAttribute('href').split('?')[0]}${window.location.search}`; });
        page.innerHTML = `<div class="pf-loading"><span class="pf-spinner" aria-hidden="true"></span>${esc(T.loading)}</div>`;
        try {
            const [K, s] = await specOf(type, id);
            page.innerHTML = `<div class="cert-toolbar">${back}<span class="cert-toolbar__gap"></span>
                <button type="button" class="pf-btn pf-btn--ghost" data-how="print"><i class="fas fa-print" aria-hidden="true"></i> ${esc(T.print)}</button>
                <button type="button" class="pf-btn" data-how="download"><i class="fas fa-file-arrow-down" aria-hidden="true"></i> ${esc(T.download)}</button></div><div id="docBox"></div>`;
            page.querySelectorAll('[data-how]').forEach((b) => b.addEventListener('click', () => act(b, type, id, b.dataset.how, T)));
            await K.mount(document.getElementById('docBox'), s);
        } catch (e) {
            if (e.status === 401) { window.location.replace(`/pages/${L}/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`); return; }
            page.innerHTML = `<div class="pf-empty"><i class="fas fa-file-lines" aria-hidden="true"></i><p>${esc(T.missing)}</p>${back}</div>`;
        }
    }
    window.NibrasPaper = { act };
    document.addEventListener('DOMContentLoaded', () => { const page = document.getElementById('docPage'); if (page) boot(page); });
})();
