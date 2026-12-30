// The academy's paper documents (28 Dec 2026): the receipt, the payment statement («إفادة مالية»),
// the price quote, the customer's account statement, the payslip and the commission statement, in
// one design (certificates have their own, cert-nibras.js). One file for the website (the
// customer's page) and the staff portal, so both always show the same paper. Nothing is stored:
// a document is drawn from its data when it is opened, and the PDF is made at the moment of the
// download, always in the latest design. Plain script: window.NibrasDoc in a browser, require() in Node.
//
//   NibrasDoc.receipt(data) / issued / account / payslip / commission  -> what to write (a "spec")
//   NibrasDoc.mount(box, spec)      draws it in the page, fitted to the box
//   NibrasDoc.download(spec)        makes the PDF and saves it
//   NibrasDoc.print(spec)           prints it, A4

(function (root) {
    const V = '20261228b';
    const CSS = [`/assets/css/cert-fonts.css?v=20261121`, `/assets/css/doc-nibras.css?v=${V}`];
    const LOGO = '/assets/img/logo.png';
    const LIBS = {
        qr: 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js',
        image: 'https://cdnjs.cloudflare.com/ajax/libs/html-to-image/1.11.11/html-to-image.min.js',
        pdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
    };
    const ACADEMY = { nameAr: 'أكاديمية نبراس للتدريب والتأهيل المهني', nameEn: 'Nibras Academy for Training & Professional Development', website: 'www.nibras-ac.com' };

    // ---- words ----
    const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const day = (v) => {
        const d = v ? new Date(v) : null;
        return d && !Number.isNaN(+d) ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : '—';
    };
    const monthName = (m) => { const x = /^(\d{4})-(\d{2})$/.exec(String(m || '')); return x ? `${MONTHS[Number(x[2]) - 1]} ${x[1]}` : String(m || ''); };
    // [the short form in tables, the full name in words, decimals]
    const CURRENCY = {
        EGP: ['ج.م', 'جنيه مصري', 2], SAR: ['ر.س', 'ريال سعودي', 2], AED: ['د.إ', 'درهم إماراتي', 2], QAR: ['ر.ق', 'ريال قطري', 2],
        KWD: ['د.ك', 'دينار كويتي', 3], BHD: ['د.ب', 'دينار بحريني', 3], OMR: ['ر.ع', 'ريال عماني', 3], USD: ['$', 'دولار أمريكي', 2], 'US$': ['$', 'دولار أمريكي', 2], EUR: ['€', 'يورو', 2]
    };
    const figure = (n) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 3 });
    const money = (n, c) => `<span class="nd-m"><bdi dir="ltr">${figure(n)}</bdi> <i>${esc((CURRENCY[c] || [c])[0])}</i></span>`;
    const moneyList = (list) => (list && list.length ? list.map((x) => money(x.amount, x.currency)).join(' + ') : '<span class="nd-m">0</span>');
    const ltr = (v) => `<bdi dir="ltr">${esc(v)}</bdi>`;

    const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
    const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
    const HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
    function under1000(n) {
        const out = [];
        if (n >= 100) out.push(HUNDREDS[Math.floor(n / 100)]);
        const r = n % 100;
        if (r > 0 && r < 20) out.push(ONES[r]);
        else if (r >= 20) out.push([ONES[r % 10], TENS[Math.floor(r / 10)]].filter(Boolean).join(' و'));
        return out.join(' و');
    }
    function scale(n, one, two, few, many) {
        if (n === 1) return one;
        if (n === 2) return two;
        if (n === 200) return `مائتا ${one}`;
        const r = n % 100;
        return `${under1000(n)} ${r >= 3 && r <= 10 ? few : r >= 11 ? many : one}`;
    }
    // 11400 -> أحد عشر ألفاً وأربعمائة
    function words(value) {
        const n = Math.floor(Math.abs(Number(value) || 0));
        if (n === 0) return 'صفر';
        if (n >= 1e9) return '';
        const out = [];
        const millions = Math.floor(n / 1e6);
        const thousands = Math.floor((n % 1e6) / 1000);
        if (millions) out.push(scale(millions, 'مليون', 'مليونان', 'ملايين', 'مليوناً'));
        if (thousands) out.push(scale(thousands, 'ألف', 'ألفان', 'آلاف', 'ألفاً'));
        if (n % 1000) out.push(under1000(n % 1000));
        return out.join(' و');
    }
    function amountInWords(amount, currency) {
        const c = CURRENCY[currency];
        const text = words(amount);
        if (!c || !text) return '';
        const part = 10 ** c[2];
        const all = Math.round(Math.abs(Number(amount) || 0) * part);
        const rest = all % part;
        return `فقط ${words(Math.floor(all / part))} ${c[1]}${rest ? ` و${rest} من ${part}` : ''} لا غير`;
    }

    const METHOD = { cash: 'نقدي', bank_transfer: 'تحويل بنكي', card: 'بطاقة', wallet: 'محفظة إلكترونية', gateway: 'دفع إلكتروني', cheque: 'شيك', other: 'أخرى' };
    const INSTALMENT = { paid: ['مدفوع', 'ok'], partial: ['مدفوع جزئياً', 'mid'], due: ['مستحق', 'mid'], overdue: ['متأخر', 'bad'] };
    const PROGRAM = { course: 'دورة', diploma: 'دبلوم', master: 'ماجستير', phd: 'دكتوراه' };
    const tag = ([text, tone]) => `<span class="nd-tag nd-tag--${tone}">${esc(text)}</span>`;

    // ---- what each document says ----
    // A spec: { ar, en (the title), no, date, stamp, blocks, sign, qr, academy, file }

    function receipt({ item: p, verifyUrl, academy }) {
        const what = p.charge ? p.charge.description : p.enrollment ? p.enrollment.programTitleAr : 'دفعة مقدمة';
        const stamp = { pending: ['بانتظار التأكيد', 'mid'], voided: ['ملغى', 'bad'], rejected: ['مرفوض', 'bad'] }[p.status];
        return {
            ar: 'إيصال استلام', en: 'Payment Receipt',
            no: p.receiptNo, date: p.paidAt, stamp, verifyUrl, academy,
            file: `إيصال ${p.receiptNo} - ${p.customer.nameAr}`,
            blocks: [
                { party: ['استلمنا من', 'Received from', p.customer.nameAr, p.customer.customerNo] },
                { amount: ['المبلغ المستلم', 'Amount received', p.amount, p.currency] },
                { facts: [
                    ['وذلك عن', 'For', `${esc(what)}${p.installmentNo ? ` <small>(الدفعة رقم ${esc(p.installmentNo)})</small>` : ''}`, true],
                    ['طريقة الدفع', 'Method', esc(METHOD[p.method] || p.method)],
                    p.reference ? ['رقم العملية', 'Reference', ltr(p.reference)] : null,
                    ['الحساب المستلم', 'Received in', esc(p.account ? p.account.nameAr : '—')],
                    p.collectedBy ? ['المحصّل', 'Collected by', esc(p.collectedBy.name)] : null,
                    p.enrollment ? ['رقم التسجيل', 'Enrollment', ltr(p.enrollment.enrollmentNo)] : null,
                    p.charge && p.charge.chargeNo ? ['رقم المستحق', 'Charge', ltr(p.charge.chargeNo)] : null
                ] },
                p.refundedAmount > 0 ? { sums: [['مبلغ مسترد من هذه الدفعة', money(p.refundedAmount, p.currency), 'bad'], ['الصافي بعد الاسترداد', money(p.amount - p.refundedAmount, p.currency), 'main']] } : null,
                p.note ? { note: p.note } : null,
                p.voidReason && stamp ? { note: p.voidReason } : null
            ]
        };
    }

    // The two documents customer service issues: kind 'statement' or 'quote' (models/IssuedDocument.js)
    function issued({ item: d, verifyUrl, academy }) {
        const cancelled = d.status === 'cancelled' ? ['ملغى', 'bad'] : null;
        if (d.kind === 'quote') {
            const discount = d.discountPercent > 0;
            return {
                ar: 'عرض سعر', en: 'Price Quotation', no: d.no, date: d.createdAt, stamp: cancelled, verifyUrl, academy,
                file: `عرض سعر ${d.no} - ${d.name}`,
                blocks: [
                    { party: ['مقدم إلى', 'Prepared for', d.name, d.phone] },
                    { text: 'يسر أكاديمية نبراس أن تقدم لكم عرض السعر التالي، ونتطلع إلى انضمامكم إلى برامجنا.' },
                    { table: {
                        cols: [['م', 'n'], ['البرنامج', 'wide'], ['النوع'], ['السعر', 'num']],
                        rows: d.items.map((i, n) => [n + 1, `<b>${esc(i.titleAr)}</b>${i.titleEn ? `<small dir="ltr">${esc(i.titleEn)}</small>` : ''}`, esc(PROGRAM[i.type] || i.type), money(i.price, i.currency)])
                    } },
                    { sums: [discount ? ['نسبة الخصم', ltr(`${figure(d.discountPercent)}%`)] : null, ['الإجمالي المطلوب', moneyList(d.totals), 'main']] },
                    { facts: [['العرض سارٍ حتى', 'Valid until', `<b>${day(d.validUntil)}</b>`, true]] },
                    d.note ? { note: d.note } : null,
                    cancelled && d.cancelReason ? { note: `سبب الإلغاء: ${d.cancelReason}` } : null
                ]
            };
        }
        return {
            ar: 'إفادة مالية', en: 'Payment Statement', no: d.no, date: d.createdAt, stamp: cancelled, verifyUrl, academy,
            file: `إفادة مالية ${d.no} - ${d.name}`,
            blocks: [
                { heading: `السادة / ${d.addressedTo || 'إلى من يهمه الأمر'}`.replace('السادة / إلى من', 'إلى من') },
                { text: `تحية طيبة وبعد،<br>تفيد أكاديمية نبراس للتدريب والتأهيل المهني بأن المتدرب/ة <b>${esc(d.name)}</b>${d.customerNo ? ` (رقم الملف ${ltr(d.customerNo)})` : ''} ${d.programs && d.programs.length ? `مسجل/ة لديها في: <b>${d.programs.map(esc).join('، ')}</b>، و` : ''}قد سدد/ت المبالغ الموضحة أدناه حتى تاريخ هذه الإفادة.`, html: true },
                { table: {
                    cols: [['رقم الإيصال'], ['تاريخ الدفع'], ['البيان', 'wide'], ['المبلغ', 'num']],
                    rows: d.payments.map((p) => [ltr(p.receiptNo), day(p.paidAt), esc(p.forWhat || '—'), `${money(p.amount - (p.refunded || 0), p.currency)}${p.refunded > 0 ? `<small>بعد استرداد ${money(p.refunded, p.currency)}</small>` : ''}`])
                } },
                { sums: [['إجمالي المدفوع', moneyList(d.totals), 'main'], ['المتبقي', moneyList(d.remaining)]] },
                d.note ? { note: d.note } : null,
                cancelled && d.cancelReason ? { note: `سبب الإلغاء: ${d.cancelReason}` } : null,
                { small: 'صدرت هذه الإفادة بناءً على طلب صاحب الشأن، دون أدنى مسؤولية على الأكاديمية تجاه الغير.' }
            ]
        };
    }

    // Everything the customer owes and paid, today
    function account({ data: d, customer, academy }) {
        const now = new Date();
        return {
            ar: 'كشف حساب', en: 'Account Statement', no: customer.customerNo, noLabel: 'رقم الملف', date: now, academy,
            file: `كشف حساب ${customer.customerNo || ''} - ${customer.nameAr}`,
            blocks: [
                { party: ['كشف حساب', 'Account of', customer.nameAr, ''] },
                ...d.byCurrency.map((x) => ({ cards: [['إجمالي المستحق', money(x.charged, x.currency)], ['المدفوع', money(x.paid, x.currency), 'ok'], ['المتبقي', money(x.remaining, x.currency), x.remaining > 0 ? 'main' : 'ok']] })),
                d.charges.length ? { heading: 'الأقساط' } : null,
                d.charges.length ? { table: {
                    cols: [['البيان', 'wide'], ['موعد الاستحقاق'], ['القيمة', 'num'], ['المتبقي', 'num'], ['الحالة']],
                    rows: d.charges.flatMap((c) => (c.installmentStatus || []).map((i) => [esc(c.description), day(i.dueDate), money(i.amount, c.currency), money(i.remaining, c.currency), tag(INSTALMENT[i.status] || [i.status, 'mid'])]))
                } } : null,
                { heading: 'المدفوعات' },
                d.payments.length ? { table: {
                    cols: [['رقم الإيصال'], ['تاريخ الدفع'], ['طريقة الدفع', 'wide'], ['المبلغ', 'num']],
                    rows: d.payments.map((p) => [ltr(p.receiptNo), day(p.paidAt), esc(METHOD[p.method] || p.method), `${money(p.amount - (p.refundedAmount || 0), p.currency)}${p.refundedAmount > 0 ? `<small>بعد استرداد ${money(p.refundedAmount, p.currency)}</small>` : ''}`])
                } } : { text: 'لا توجد مدفوعات مؤكدة حتى تاريخه.' }
            ].filter(Boolean)
        };
    }

    function payslip({ month, line: l, academy }) {
        return {
            ar: 'قسيمة راتب', en: 'Payslip', no: month, noLabel: 'عن شهر', noText: monthName(month), date: new Date(), academy,
            file: `قسيمة راتب ${month} - ${l.name}`,
            blocks: [
                { party: ['الموظف', 'Employee', l.name, l.employeeNo] },
                { facts: [l.jobTitle ? ['المسمى الوظيفي', 'Job title', esc(l.jobTitle)] : null, l.teamName ? ['الفريق', 'Team', esc(l.teamName)] : null,
                    l.attendance ? ['الحضور', 'Attendance', `${ltr(`${l.attendance.present} / ${l.attendance.workingDays}`)} يوم`] : null,
                    l.attendance ? ['الغياب والإجازات والتأخير', 'Absence, leave, late', `غياب ${ltr(l.attendance.absent)} · إجازات ${ltr(l.attendance.leave)} · تأخير ${ltr(l.attendance.lateMinutes)} دقيقة`, true] : null] },
                { table: {
                    cols: [['البند', 'wide'], ['ملاحظات'], ['المبلغ', 'num']],
                    rows: [
                        ['الراتب الأساسي', '', money(l.basic, l.currency)],
                        ['العمولة', '', money(l.commission, l.currency)],
                        ...(l.otherCommissions || []).map((o) => ['عمولة بعملة أخرى', 'تُصرف منفصلة', money(o.amount, o.currency)]),
                        l.bonus ? ['مكافأة', esc(l.bonusNote), money(l.bonus, l.currency)] : null,
                        l.advanceDeduction ? ['خصم سلفة', '', money(-l.advanceDeduction, l.currency)] : null,
                        l.deduction ? ['خصومات', esc(l.deductionNote), money(-l.deduction, l.currency)] : null
                    ].filter(Boolean)
                } },
                { amount: ['صافي الراتب', 'Net salary', l.net, l.currency] }
            ]
        };
    }

    const COMMISSION = { due: ['مستحقة', 'mid'], approved: ['معتمدة', 'mid'], paid: ['مصروفة', 'ok'], cancelled: ['ملغاة', 'bad'] };
    function commission({ data: d, academy }) {
        return {
            ar: 'كشف عمولات', en: 'Commission Statement', no: d.period, noLabel: 'عن شهر', noText: monthName(d.period), date: new Date(), academy,
            file: `كشف عمولات ${d.period} - ${d.user.name}`,
            blocks: [
                { party: ['صاحب العمولة', 'Name', d.user.name, ''] },
                ...d.totals.map((x) => ({ cards: [['إجمالي العمولات', money(x.earned, x.currency)], ['المصروف', money(x.paid, x.currency), 'ok'], ['الصافي', money(x.net, x.currency), 'main']] })),
                d.lines.length ? { table: {
                    cols: [['التاريخ'], ['الإيصال'], ['العميل', 'wide'], ['المحصّل', 'num'], ['النسبة'], ['العمولة', 'num'], ['الحالة']],
                    rows: d.lines.map((l) => [day(l.date), l.receiptNo ? ltr(l.receiptNo) : '—', `${esc(l.customer ? l.customer.nameAr : l.note || '—')}${l.enrollment ? `<small>${esc(l.enrollment.programTitleAr)}</small>` : ''}`,
                        money(l.commissionable, l.currency), l.role === 'adjustment' ? '—' : ltr(`${figure(l.rate)}%`), money(l.amount, l.currency), tag(COMMISSION[l.status] || [l.status, 'mid'])])
                } } : { text: 'لا توجد عمولات في هذا الشهر.' }
            ]
        };
    }

    // ---- the sheet ----
    // the squares that rise from the book in the logo
    const SQUARES = [[30, 26, 22, 'g'], [60, 14, 12, 'w'], [62, 38, 16, 'r'], [88, 26, 9, 'g'], [92, 50, 11, 'w'], [112, 16, 13, 'r'], [116, 42, 7, 'g'], [136, 30, 6, 'w'], [150, 18, 5, 'g']]
        .map(([x, y, s, c]) => `<rect class="${c}" x="${x}" y="${y}" width="${s}" height="${s}"/>`).join('');
    const label = (ar, en) => `<span class="nd-l">${esc(ar)}${en ? ` <em dir="ltr">${esc(en)}</em>` : ''}</span>`;

    function head(s, opts) {
        const a = s.academy || ACADEMY;
        return `<header class="nd-head">
  <svg viewBox="0 0 794 168" preserveAspectRatio="none" aria-hidden="true"><path class="r2" d="M0 0H794V146C640 176 470 100 0 128Z"/><path class="g" d="M0 0H794V138C640 168 470 94 0 121Z"/><path class="p" d="M0 0H794V133C640 163 470 90 0 116Z"/>${SQUARES}</svg>
  <img class="nd-logo" src="${esc(opts.logo || LOGO)}" alt="">
  <div class="nd-names"><strong>${esc(a.nameAr || ACADEMY.nameAr)}</strong><span dir="ltr">${esc(a.nameEn || ACADEMY.nameEn)}</span></div>
</header>
<div class="nd-title"><div><h1>${esc(s.ar)}</h1><p dir="ltr">${esc(s.en)}</p></div>
  <dl><div><dt>${esc(s.noLabel || 'رقم المستند')}</dt><dd>${s.noText ? esc(s.noText) : ltr(s.no)}</dd></div><div><dt>التاريخ</dt><dd>${day(s.date)}</dd></div></dl>
</div>`;
    }
    const smallHead = (s, opts) => `<header class="nd-head2"><img src="${esc(opts.logo || LOGO)}" alt=""><b>${esc(s.ar)}</b><span>${s.noText ? esc(s.noText) : ltr(s.no)}</span></header>`;

    function foot(s) {
        const a = s.academy || ACADEMY;
        const parts = [a.address, a.phone, a.email, a.website].filter(Boolean).map((c) => `<bdi>${esc(c)}</bdi>`);
        const reg = [a.commercialRegister ? `السجل التجاري: ${ltr(a.commercialRegister)}` : ''].filter(Boolean);
        return `<footer class="nd-foot"><div>${parts.join('<i></i>')}</div>${reg.length ? `<div>${reg.join('<i></i>')}</div>` : ''}<span class="nd-page"></span></footer>`;
    }

    // The end of the document: nobody signs or stamps it (28 Dec 2026); the code proves it is genuine
    function closing(s, opts) {
        const qr = opts.qr ? `<div class="nd-qr"><img src="${esc(opts.qr)}" alt="QR"><span>امسح الرمز<br>للتحقق من المستند</span></div>` : '';
        return `<div class="nd-end"><p class="nd-elec"><b>مستند إلكتروني</b>صادر من نظام أكاديمية نبراس، ولا يحتاج إلى توقيع أو ختم.</p>${qr}</div>`;
    }

    function block(b) {
        if (b.party) return `<div class="nd-party">${label(b.party[0], b.party[1])}<strong>${esc(b.party[2])}</strong>${b.party[3] ? `<small>${ltr(b.party[3])}</small>` : ''}</div>`;
        if (b.amount) return `<div class="nd-amount"><div>${label(b.amount[0], b.amount[1])}<p>${esc(amountInWords(b.amount[2], b.amount[3]))}</p></div><strong>${money(b.amount[2], b.amount[3])}</strong></div>`;
        if (b.facts) { const f = b.facts.filter(Boolean); return f.length ? `<div class="nd-facts">${f.map(([ar, en, v, wide]) => `<div${wide ? ' class="nd-wide"' : ''}>${label(ar, en)}<span>${v}</span></div>`).join('')}</div>` : ''; }
        if (b.sums) return `<div class="nd-sums">${b.sums.filter(Boolean).map(([t, v, tone]) => `<div class="${tone ? `nd-${tone}` : ''}"><span>${esc(t)}</span><b>${v}</b></div>`).join('')}</div>`;
        if (b.cards) return `<div class="nd-cards">${b.cards.map(([t, v, tone]) => `<div class="${tone ? `nd-${tone}` : ''}"><span>${esc(t)}</span><b>${v}</b></div>`).join('')}</div>`;
        if (b.heading) return `<h2 class="nd-h">${esc(b.heading)}</h2>`;
        if (b.text) return `<p class="nd-text">${b.html ? b.text : esc(b.text)}</p>`;
        if (b.note) return `<div class="nd-note">${label('ملاحظات', 'Notes')}<span>${esc(b.note)}</span></div>`;
        if (b.small) return `<p class="nd-small">${esc(b.small)}</p>`;
        return '';
    }

    // Lays the document on as many A4 sheets as it needs, a table going on to the next one with its
    // headings. The box must be in the page: heights are measured.
    function lay(box, s, opts = {}) {
        box.innerHTML = '';
        const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
        const sheets = [];
        let body;
        const next = () => {
            const first = !sheets.length;
            const sheet = el(`<section class="nd" dir="rtl" lang="ar"><img class="nd-mark" src="${esc(opts.logo || LOGO)}" alt="">${first ? head(s, opts) : smallHead(s, opts)}<div class="nd-body"></div>${foot(s)}${s.stamp && first ? `<div class="nd-stamp nd-stamp--${s.stamp[1]}">${esc(s.stamp[0])}</div>` : ''}</section>`);
            box.appendChild(sheet);
            sheets.push(sheet);
            body = sheet.querySelector('.nd-body');
        };
        const over = () => body.scrollHeight > body.clientHeight + 1;
        const add = (node) => {
            body.appendChild(node);
            if (!over() || body.children.length === 1) return;
            const before = node.previousElementSibling;
            node.remove();
            next();
            if (before && before.matches('.nd-h')) body.appendChild(before);   // a heading stays with what it heads
            body.appendChild(node);
        };
        next();
        for (const b of s.blocks.filter(Boolean)) {
            if (!b.table) { const html = block(b); if (html) add(el(html)); continue; }
            const { cols, rows } = b.table;
            const open = () => el(`<table class="nd-table${cols.length > 5 ? ' nd-table--dense' : ''}"><thead><tr>${cols.map(([t, k]) => `<th class="${k ? `nd-${k}` : ''}">${esc(t)}</th>`).join('')}</tr></thead><tbody></tbody></table>`);
            let table = null;
            rows.forEach((r) => {
                const tr = el(`<table><tbody><tr>${r.map((v, i) => `<td class="${cols[i][1] ? `nd-${cols[i][1]}` : ''}">${v}</td>`).join('')}</tr></tbody></table>`).querySelector('tr');
                if (!table) { table = open(); table.tBodies[0].appendChild(tr); add(table); return; }
                table.tBodies[0].appendChild(tr);
                if (over()) { tr.remove(); next(); table = open(); table.tBodies[0].appendChild(tr); body.appendChild(table); }
            });
        }
        const end = el(closing(s, opts));
        add(end);
        sheets.forEach((x, i) => { x.querySelector('.nd-page').textContent = sheets.length > 1 ? `صفحة ${i + 1} من ${sheets.length}` : ''; });
        return sheets;
    }

    // ---- in the browser ----
    const loaded = {};
    const load = (src) => (loaded[src] = loaded[src] || new Promise((resolve, reject) => {
        const x = document.createElement('script');
        Object.assign(x, { src, async: true, onload: resolve, onerror: () => { delete loaded[src]; x.remove(); reject(new Error(`Could not load ${src}`)); } });
        document.head.appendChild(x);
    }));
    let ready;
    // the styles, the fonts and the logo (as data, so the picture of the sheet never misses it)
    function prepare() {
        ready = ready || (async () => {
            await Promise.all(CSS.map((href) => new Promise((done) => {
                if (document.querySelector(`link[href="${href}"]`)) { done(); return; }
                const l = document.createElement('link');
                Object.assign(l, { rel: 'stylesheet', href, onload: done, onerror: done });
                document.head.appendChild(l);
            })));
            if (document.fonts) await Promise.race([Promise.all(['400', '700'].flatMap((w) => [document.fonts.load(`${w} 16px Almarai`, 'نبراس'), document.fonts.load(`${w} 16px Figtree`, '123')])), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
            return fetch(LOGO).then((r) => r.blob()).then((b) => new Promise((done, fail) => { const f = new FileReader(); f.onload = () => done(f.result); f.onerror = fail; f.readAsDataURL(b); })).catch(() => LOGO);
        })();
        return ready;
    }
    async function qrOf(url) {
        if (!url) return '';
        try {
            await load(LIBS.qr);
            const q = root.qrcode(0, 'M');
            q.addData(url);
            q.make();
            const n = q.getModuleCount();
            const c = document.createElement('canvas');
            c.width = c.height = n * 8;
            const x = c.getContext('2d');
            x.fillStyle = '#5a020e';
            for (let r = 0; r < n; r += 1) for (let k = 0; k < n; k += 1) if (q.isDark(r, k)) x.fillRect(k * 8, r * 8, 8, 8);
            return c.toDataURL('image/png');
        } catch { return ''; }
    }
    // The sheets at their real size, off screen; done(holder, sheets) and they are gone
    async function offscreen(s, opts, use) {
        const [logo, qr] = await Promise.all([prepare(), qrOf(s.verifyUrl)]);
        const holder = document.createElement('div');
        holder.className = 'nd-holder';
        document.body.appendChild(holder);
        try {
            const sheets = lay(holder, s, { ...opts, logo, qr });
            await Promise.all([...holder.querySelectorAll('img')].map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
            return await use(sheets, holder);
        } finally { holder.remove(); }
    }

    // Draws the document in the page. Sheets keep their real size and are scaled to the box.
    async function mount(box, s, opts = {}) {
        const [logo, qr] = await Promise.all([prepare(), qrOf(s.verifyUrl)]);
        box.classList.add('nd-view');
        const inner = document.createElement('div');
        inner.className = 'nd-scale';
        box.replaceChildren(inner);
        lay(inner, s, { ...opts, logo, qr });
        const fit = () => {
            if (!box.isConnected) { root.removeEventListener('resize', fit); return; }
            const k = Math.min(1, box.clientWidth / 794);
            inner.style.transform = `scale(${k})`;
            box.style.height = `${inner.offsetHeight * k}px`;
        };
        fit();
        root.addEventListener('resize', fit);
    }

    const clean = (n) => String(n || 'Nibras').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    async function toPdf(s, opts = {}) {
        await Promise.all([load(LIBS.image), load(LIBS.pdf)]);
        return offscreen(s, opts, async (sheets) => {
            const pdf = new root.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
            const safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
            for (let i = 0; i < sheets.length; i += 1) {
                const o = { pixelRatio: 2.5, backgroundColor: '#ffffff' };
                if (safari) await root.htmlToImage.toCanvas(sheets[i], { ...o, pixelRatio: 1 });   // Safari draws the pictures only from the second time
                const c = await root.htmlToImage.toCanvas(sheets[i], o);
                if (i) pdf.addPage('a4', 'portrait');
                pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
            }
            pdf.setProperties({ title: s.en, author: 'Nibras Academy' });
            return pdf;
        });
    }
    async function download(s, opts) {
        const pdf = await toPdf(s, opts), file = `${clean(s.file)}.pdf`;
        if (root.NibrasSavePdf) root.NibrasSavePdf(pdf, file); else pdf.save(file);
    }

    async function print(s, opts = {}) {
        await offscreen(s, opts, async (sheets, holder) => {
            const f = document.createElement('iframe');
            f.style.cssText = 'position:fixed;inset-inline-start:-10000px;top:0;width:794px;height:1123px;border:0';
            document.body.appendChild(f);
            const d = f.contentDocument;
            d.title = clean(s.file);
            d.head.innerHTML = `${CSS.map((href) => `<link rel="stylesheet" href="${href}">`).join('')}<style>@page{size:A4 portrait;margin:0}body{margin:0;background:#fff}</style>`;
            d.body.innerHTML = holder.innerHTML;
            await Promise.all([...d.querySelectorAll('link')].map((l) => (l.sheet ? null : new Promise((r) => { l.onload = r; l.onerror = r; }))));
            await Promise.race([d.fonts ? d.fonts.ready : null, new Promise((r) => setTimeout(r, 3000))]);
            const title = document.title;
            document.title = clean(s.file);     // the name "Save as PDF" offers
            f.contentWindow.focus();
            f.contentWindow.print();
            document.title = title;
            setTimeout(() => f.remove(), 60000);
        });
    }

    const api = { receipt, issued, account, payslip, commission, words, amountInWords, mount, download, print, toPdf, _lay: lay };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.NibrasDoc = api;
})(typeof window !== 'undefined' ? window : globalThis);
