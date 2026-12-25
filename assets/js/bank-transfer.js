// Paying by bank transfer (23 Dec 2026): the academy's two official accounts, shown wherever a page
// has [data-bank-transfer] (the registration form's page and checkout). The numbers are kept here,
// in the site's own code, and not in the control panel: a changed account number would send
// customers' money to someone else.
(function () {
    const BANKS = [
        {
            key: 'adib', logo: '/assets/img/payments/adib.webp', w: 640, h: 130,
            ar: 'مصرف أبوظبي الإسلامي', en: 'Abu Dhabi Islamic Bank (ADIB)',
            holder: 'نبراس للتدريب والتعاون المهني',
            account: '100001356985', iban: 'EG470030075000000100001356985'
        },
        {
            key: 'qnb', logo: '/assets/img/payments/qnb.webp', w: 640, h: 200,
            ar: 'بنك QNB', en: 'QNB', currency: { ar: 'بالجنيه المصري', en: 'Egyptian pounds (EGP)' },
            holder: 'Nibras Business Training and Collaboration',
            account: '00035-20338356206-14', iban: 'EG600037003508182033835620614', swift: 'QNBAEGCXXXX'
        }
    ];
    const isEN = document.documentElement.lang === 'en';
    const T = isEN ? {
        holder: 'Account name', account: 'Account number', iban: 'IBAN', swift: 'SWIFT', copy: 'Copy', copied: 'Copied',
        s1: 'Agree the amount', s1b: 'Ask customer service for the amount in the account\'s currency.',
        s2: 'Transfer to either account', s2b: 'Copy the numbers with the button, so no digit goes wrong.',
        s3: 'Send us the receipt', s3b: 'Send a picture of the transfer to customer service to confirm it.',
        send: 'Send the receipt on WhatsApp', msg: 'Hello, I made a bank transfer to Nibras Academy. This is the receipt.\nName: '
    } : {
        holder: 'اسم الحساب', account: 'رقم الحساب', iban: 'الآيبان (IBAN)', swift: 'السويفت (SWIFT)', copy: 'نسخ', copied: 'تم النسخ',
        s1: 'أكّد المبلغ', s1b: 'اسأل خدمة العملاء عن المبلغ بعملة الحساب.',
        s2: 'حوّل على أي حساب', s2b: 'انسخ الأرقام بالزر حتى لا يحدث خطأ في أي رقم.',
        s3: 'أرسل الإيصال', s3b: 'أرسل صورة التحويل إلى خدمة العملاء لتأكيد الدفع.',
        send: 'إرسال الإيصال عبر واتساب', msg: 'السلام عليكم، حوّلت مبلغاً إلى حساب أكاديمية نبراس، وهذا إيصال التحويل.\nالاسم: '
    };

    const row = (label, value, copy = value) => `
        <div class="bank-row"><dt>${label}</dt><dd><bdi>${esc(value)}</bdi>${copy ? `<button type="button" class="bank-copy" data-copy="${esc(copy)}" aria-label="${T.copy}: ${label}"><i class="far fa-copy" aria-hidden="true"></i> <span>${T.copy}</span></button>` : ''}</dd></div>`;
    const card = (b) => `
        <article class="bank-card bank-card--${b.key}">
            <div class="bank-logo"><img src="${b.logo}" alt="${esc(isEN ? b.en : b.ar)}" width="${b.w}" height="${b.h}" loading="lazy" /></div>
            <h3>${esc(isEN ? b.en : b.ar)}${b.currency ? ` <small>${isEN ? b.currency.en : b.currency.ar}</small>` : ''}</h3>
            <dl>${row(T.holder, b.holder, '')}${row(T.account, b.account)}${row(T.iban, b.iban)}${b.swift ? row(T.swift, b.swift) : ''}</dl>
        </article>`;

    // The receipt always goes to customer service, also for a visitor who came through an employee's
    // link (data-service: script.js does not change this button to the employee's number)
    const receiptLink = (text) => `https://wa.me/${ACADEMY_WHATSAPP}?text=${encodeURIComponent(text || T.msg)}`;

    function render(box, { receiptText = '' } = {}) {
        const step = (n, a, b) => `<li><span>${n}</span><div><strong>${a}</strong><small>${b}</small></div></li>`;
        box.innerHTML = `
            <ol class="bank-steps">${step(1, T.s1, T.s1b)}${step(2, T.s2, T.s2b)}${step(3, T.s3, T.s3b)}</ol>
            <div class="bank-cards">${BANKS.map(card).join('')}</div>
            <div class="bank-send"><a class="btn-primary" data-service href="${esc(receiptLink(receiptText))}" target="_blank" rel="noopener">${T.send} <i class="fab fa-whatsapp" aria-hidden="true"></i></a></div>`;
    }

    document.addEventListener('click', async (e) => {
        const b = e.target.closest && e.target.closest('.bank-copy');
        if (!b) return;
        try { await navigator.clipboard.writeText(b.dataset.copy); } catch { return; }   // the number stays there to copy by hand
        const span = b.querySelector('span');
        b.classList.add('is-done'); span.textContent = T.copied;
        setTimeout(() => { b.classList.remove('is-done'); span.textContent = T.copy; }, 1800);
    });
    document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-bank-transfer]').forEach((box) => render(box)));
    window.NibrasBank = { render, BANKS };
})();
