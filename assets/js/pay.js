// The page a payment link opens (what is being paid, and the button), and the one the customer comes back
// to after paying online (28 Dec 2026). What the address says (r=ok, no or wait; nothing on a link) only
// chooses the words while we wait: "paid" is shown only when the server, which asks the gateway itself,
// says so.
(function () {
    const box = document.getElementById('payResult');
    if (!box) return;
    const isEN = document.documentElement.lang === 'en';
    const L = isEN ? 'en' : 'ar';
    const T = isEN ? {
        askTitle: 'Your payment link', askText: 'Check the details, then press “Pay now” to enter your card on the secure payment page.',
        payNow: 'Pay now', name: 'Name', phone: 'Mobile', email: 'Email', until: 'Valid until',
        safe: 'You pay through Fawaterak. Your card details never reach the academy.', wrong: 'Something is not right? Contact us',
        paidTitle: 'Payment complete', paidText: 'We have received your payment. Thank you for choosing Nibras.',
        amount: 'Amount', receipt: 'Receipt', openReceipt: 'Open the receipt',
        emailed: 'We are sending the receipt to your email.',
        next: 'Our team will contact you with your group and start date.', nextCharge: 'You can see your payments any time on your page.',
        waitTitle: 'Checking your payment', waitText: 'This takes a few seconds. Please keep this page open.',
        lateTitle: 'The payment has not been confirmed yet', lateText: 'If you have already paid, do not pay again: we record it as soon as the confirmation arrives. You can check again in a minute.',
        codeTitle: 'Waiting for your payment', codeText: 'If you chose Fawry or a mobile wallet, complete the payment with the number you were given. We record it as soon as it arrives.',
        noTitle: 'The payment was not completed', noText: 'We have not received any amount. Check the card details, or try another card.',
        oldTitle: 'This payment link has ended', oldText: 'Ask our team for a new link, or send your order again.',
        badTitle: 'This payment link is not valid', badText: 'Open the link again exactly as you received it, or contact us.',
        netTitle: 'We could not check the payment', netText: 'Check your internet connection, then try again. If you have paid, your payment is safe.',
        retry: 'Try the payment again', finish: 'Complete the payment', again: 'Check again', other: 'Pay another way',
        help: 'Contact customer service', mine: 'My page', programs: 'Browse the programs', app: 'Back to the app',
        test: 'Test mode: no real money is taken.', wa: 'Hello, I need help with an online payment.'
    } : {
        askTitle: 'رابط الدفع الخاص بك', askText: 'راجع التفاصيل، ثم اضغط «ادفع الآن» لإدخال بيانات بطاقتك على صفحة الدفع الآمنة.',
        payNow: 'ادفع الآن', name: 'الاسم', phone: 'الجوال', email: 'البريد الإلكتروني', until: 'صالح حتى',
        safe: 'يتم الدفع عبر فواتيرك، ولا تصل بيانات بطاقتك إلى الأكاديمية.', wrong: 'التفاصيل غير صحيحة؟ تواصل معنا',
        paidTitle: 'تم الدفع بنجاح', paidText: 'استلمنا دفعتك. شكراً لاختيارك نبراس.',
        amount: 'المبلغ', receipt: 'الإيصال', openReceipt: 'عرض الإيصال',
        emailed: 'نرسل الإيصال إلى بريدك الإلكتروني.',
        next: 'سيتواصل معك فريقنا لإبلاغك بمجموعتك وموعد البدء.', nextCharge: 'يمكنك متابعة مدفوعاتك من صفحتك في أي وقت.',
        waitTitle: 'نتأكد من الدفع', waitText: 'يستغرق ذلك ثواني. أبقِ هذه الصفحة مفتوحة.',
        lateTitle: 'لم يصلنا تأكيد الدفع بعد', lateText: 'إن كنت قد دفعت فلا تدفع مرة أخرى: نسجّل الدفعة فور وصول التأكيد. يمكنك التحقق مرة أخرى بعد دقيقة.',
        codeTitle: 'في انتظار الدفع', codeText: 'إن اخترت فوري أو المحفظة، فأكمل الدفع بالرقم الذي ظهر لك. نسجّل الدفعة فور وصولها.',
        noTitle: 'لم تكتمل عملية الدفع', noText: 'لم يصلنا أي مبلغ. راجع بيانات البطاقة أو جرّب بطاقة أخرى.',
        oldTitle: 'انتهت صلاحية رابط الدفع', oldText: 'اطلب من فريقنا رابطاً جديداً، أو أرسل طلبك مرة أخرى.',
        badTitle: 'رابط الدفع غير صحيح', badText: 'افتح الرابط كما وصلك بالضبط، أو تواصل معنا.',
        netTitle: 'تعذر التأكد من الدفع', netText: 'تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى. إن كنت قد دفعت فدفعتك محفوظة.',
        retry: 'إعادة محاولة الدفع', finish: 'إكمال الدفع', again: 'التحقق مرة أخرى', other: 'الدفع بطريقة أخرى',
        help: 'التواصل مع خدمة العملاء', mine: 'صفحتي', programs: 'تصفح البرامج', app: 'العودة إلى التطبيق',
        test: 'وضع التجربة: لا يُخصم أي مبلغ حقيقي.', wa: 'السلام عليكم، أحتاج مساعدة في الدفع الإلكتروني.'
    };

    // The gateway may add its own words to the address, so the two values are looked for, not parsed
    const key = (window.location.search.match(/[?&]p=([a-f0-9]{40})/) || [])[1] || '';
    const hint = (window.location.search.match(/[?&]r=(ok|no|wait)/) || [])[1] || '';
    document.querySelectorAll('[data-keep-query]').forEach((a) => { if (key) a.href += `?p=${key}${hint ? `&r=${hint}` : ''}`; });
    const fromApp = (() => { try { return sessionStorage.getItem('nibras_from_app') === '1'; } catch (e) { return false; } })();

    const link = (href, text, kind = '', out = false) => `<a class="btn-primary${kind}" href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ''}>${esc(text)}</a>`;
    const plain = (href, text, out = false) => `<a href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ''}>${esc(text)}</a>`;
    const help = () => plain(whatsappLink(T.wa), T.help, true);
    const back = () => (fromApp ? link('nibras://orders?sent=1', T.app) : '');

    function show(tone, icon, title, text, body = '', main = '', more = []) {
        box.className = `checkout-box pay-result pay-result--${tone}`;
        box.innerHTML = `<i class="fas ${icon} pay-result__icon" aria-hidden="true"></i><h2 tabindex="-1">${esc(title)}</h2><p>${esc(text)}</p>${body}
            ${main ? `<div class="pay-result__main">${main}</div>` : ''}${more.length ? `<p class="pay-result__more">${more.join('')}</p>` : ''}`;
    }
    const facts = (d, rows = []) => `<dl class="pay-result__facts">
        ${d.items.map((i) => `<div><dt>${esc(i.title)}</dt><dd>${esc(formatPrice(i.amount, d.currency))}</dd></div>`).join('')}
        ${d.items.length > 1 ? `<div class="is-total"><dt>${T.amount}</dt><dd>${esc(formatPrice(d.amount, d.currency))}</dd></div>` : ''}
        ${rows.map(([k, v, ltr]) => `<div><dt>${k}</dt><dd>${ltr ? `<bdi dir="ltr">${esc(v)}</bdi>` : esc(v)}</dd></div>`).join('')}
        ${(d.receipts || []).map((r) => `<div><dt>${T.receipt} <bdi dir="ltr">${esc(r.no)}</bdi></dt><dd><a href="${esc(r.link)}">${T.openReceipt}</a></dd></div>`).join('')}
    </dl>${d.test ? `<p class="pay-result__test">${T.test}</p>` : ''}`;

    function wireAgain() {
        const b = box.querySelector('[data-again]');
        if (b) b.addEventListener('click', () => { tries = 0; b.disabled = true; look(true); });
    }
    const againButton = () => `<button type="button" class="btn-primary" data-again>${T.again}</button>`;

    // Opened from a link we sent: whose it is, for what, how much, and the button to the gateway
    function ask(d) {
        const p = d.payer || {};
        const day = new Date(d.dueAt).toLocaleDateString(isEN ? 'en-GB' : 'ar-EG-u-nu-latn', { dateStyle: 'long' });
        const rows = [[T.name, p.name], [T.phone, p.phone, true], [T.email, p.email, true], [T.until, day]].filter((r) => r[1]);
        const cards = `<span class="pay-logos" aria-hidden="true"><i class="fab fa-cc-visa"></i><i class="fab fa-cc-mastercard"></i>${d.applePay ? '<i class="fab fa-cc-apple-pay"></i>' : ''}<img src="/assets/img/payments/fawaterak.webp" alt="" width="90" height="24" /></span>`;
        show('ask', 'fa-lock', T.askTitle, T.askText, facts(d, rows), `${link(d.url, `${T.payNow} · ${formatPrice(d.amount, d.currency)}`)}<div class="pay-result__safe">${cards}<small>${T.safe}</small></div>`,
            [plain(whatsappLink(T.wa), T.wrong, true)]);
    }

    // Asked every few seconds for about a minute, then only when the customer asks
    let tries = 0;
    const GAPS = [2, 3, 3, 4, 5, 6, 8, 10, 12];
    async function look(pressed = false) {
        let d;
        try { d = await apiFetch(`/api/pay/status/${key}`); } catch (err) {
            if (err.status === 404) return show('bad', 'fa-link-slash', T.badTitle, T.badText, '', '', [help()]);
            if (tries < 3) { tries += 1; return setTimeout(look, 3000); }
            show('wait', 'fa-wifi', T.netTitle, T.netText, '', againButton(), [help()]);
            return wireAgain();
        }
        if (d.status === 'paid') {
            // What was paid for leaves the cart
            if (d.purpose === 'order') { saveCart([]); updateCartBadge(); }
            show('ok', 'fa-circle-check', T.paidTitle, T.paidText, `${facts(d)}<p>${d.emailed ? `${T.emailed} ` : ''}${d.purpose === 'charge' ? T.nextCharge : T.next}</p>`,
                back() || link(d.purpose === 'charge' ? `/pages/${L}/profile.html` : `/pages/${L}/programs.html`, d.purpose === 'charge' ? T.mine : T.programs), [help()]);
            return box.querySelector('h2').focus();
        }
        if (d.status === 'expired' || d.status === 'cancelled') return show('bad', 'fa-hourglass-end', T.oldTitle, T.oldText, facts(d), back(), [help()]);
        if (!hint && d.status === 'open') return ask(d);
        // Not paid yet. Straight after a failure or a Fawry code nobody is kept waiting
        const soon = d.status === 'recording' || (hint !== 'no' && hint !== 'wait');
        if (soon && tries < GAPS.length) {
            show('wait', 'fa-spinner fa-spin', T.waitTitle, T.waitText, facts(d));
            tries += 1;
            return setTimeout(look, GAPS[tries - 1] * 1000);
        }
        const other = d.purpose === 'order' ? [plain(`/pages/${L}/checkout.html`, T.other)] : [];
        if (d.status === 'recording') show('wait', 'fa-clock', T.waitTitle, T.lateText, facts(d), againButton(), [help()]);
        else if (hint === 'no') show('bad', 'fa-circle-exclamation', T.noTitle, T.noText, facts(d), link(d.url, T.retry), [...other, help()]);
        else if (hint === 'wait') show('wait', 'fa-clock', T.codeTitle, T.codeText, facts(d), againButton(), [plain(d.url, T.finish), help()]);
        else show('wait', 'fa-clock', T.lateTitle, T.lateText, facts(d), againButton(), [plain(d.url, T.finish), help()]);
        wireAgain();
        if (pressed) box.querySelector('h2').focus();
        return undefined;
    }
    if (key) look(); else show('bad', 'fa-link-slash', T.badTitle, T.badText, '', '', [help()]);
})();
