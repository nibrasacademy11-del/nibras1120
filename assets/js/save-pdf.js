// Saving a paper made in the browser (a receipt, a certificate). On an iPhone, inside the phone app's
// browser sheet, a plain download may open nothing (31 Dec 2026): there the phone's own "save or share"
// list is used instead. It has to be opened by a press, and making the paper takes a few seconds, so
// the page asks for one more press once the paper is ready.
(function () {
    const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const inApp = () => new URLSearchParams(window.location.search).get('bare') === '1';
    const words = () => (document.documentElement.lang === 'en'
        ? { t: 'Your document is ready', b: 'Save or share', x: 'Close' }
        : { t: 'مستندك جاهز', b: 'حفظ أو مشاركة', x: 'إغلاق' });

    function ready(file) {
        const w = words();
        const box = document.createElement('div');
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-label', w.t);
        box.style.cssText = 'position:fixed;inset:auto 0 0 0;z-index:9999;display:grid;gap:10px;padding:20px 20px calc(20px + env(safe-area-inset-bottom));background:#fff;border-radius:22px 22px 0 0;box-shadow:0 -10px 40px rgba(47,1,8,.25);text-align:center';
        const t = document.createElement('strong');
        t.textContent = w.t;
        const go = document.createElement('button');
        go.type = 'button'; go.className = 'pf-btn'; go.textContent = w.b; go.style.cssText = 'justify-content:center;min-height:50px';
        const no = document.createElement('button');
        no.type = 'button'; no.className = 'pf-btn pf-btn--ghost'; no.textContent = w.x; no.style.cssText = 'justify-content:center;min-height:46px';
        go.addEventListener('click', async () => {
            try { await navigator.share({ files: [file] }); box.remove(); } catch (e) {
                if (e && e.name === 'AbortError') return;                 // closed the list: the button stays
                window.location.href = URL.createObjectURL(file);         // shown in the page, with the browser's own share button
            }
        });
        no.addEventListener('click', () => box.remove());
        box.append(t, go, no);
        document.body.append(box);
        go.focus();
    }

    // pdf: a jsPDF document
    window.NibrasSavePdf = function (pdf, name) {
        if (iphone() && inApp()) {
            const file = new File([pdf.output('blob')], name, { type: 'application/pdf' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) { ready(file); return; }
        }
        pdf.save(name);
    };
})();
