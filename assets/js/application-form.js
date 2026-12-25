// The registration form (23 Dec 2026), drawn wherever a page has [data-application-form]: its own page
// and the home page, in both languages. Beside it a trainee card fills in as the visitor writes.
// ?ref=<code> (an employee's own link, /r/<code>/form) goes with it, so the customer becomes theirs.
(function () {
    const isEN = document.documentElement.lang === 'en';
    const T = isEN ? {
        title: 'Trainee details', sub: 'Eight details, about two minutes.', card: 'Trainee card', done: 'completed',
        namePh: 'Your name appears here', progPh: 'Your program',
        nameAr: 'Full name in Arabic', nameArH: 'Four names, as in your passport', nameEn: 'Full name in English', nameEnH: 'Four names, as in your passport',
        email: 'Email', phone: 'Mobile number', phoneH: 'With the country code', program: 'The program you will study', nationality: 'Nationality', job: 'Job', address: 'Full address', addressH: 'The national address code is preferred',
        types: { master: 'Master\'s', phd: 'Doctorate', diploma: 'Diploma', course: 'Course' }, choose: 'Choose the program', first: 'Choose the type first', loading: 'Loading…', undecided: 'Not decided yet, help me choose',
        chooseN: 'Choose the nationality', send: 'Send my registration', sending: 'Sending…', need: 'Fill in this field', full: 'Write the full name as in the passport',
        legal: 'By sending, you agree to the <a href="/pages/en/terms.html" target="_blank">Terms</a>, the <a href="/pages/en/refund.html" target="_blank">Refund Policy</a> and the <a href="/pages/en/privacy.html" target="_blank">Privacy Policy</a>.',
        okTitle: 'We have received your request', okText: 'Customer service will contact you as soon as possible.', pay: 'Ways to pay', more: 'Explore the programs', payUrl: '/pages/en/application.html#payment', moreUrl: '/pages/en/programs.html', fail: 'Could not send. Check your connection and try again.'
    } : {
        title: 'بيانات المتدرب', sub: '8 بيانات فقط، في دقيقتين تقريباً.', card: 'بطاقة المتدرب', done: 'مكتمل',
        namePh: 'اسمك يظهر هنا', progPh: 'تخصصك',
        nameAr: 'الاسم رباعي باللغة العربية', nameArH: 'كما في جواز السفر', nameEn: 'الاسم رباعي باللغة الإنجليزية', nameEnH: 'كما في جواز السفر',
        email: 'البريد الإلكتروني', phone: 'رقم الجوال', phoneH: 'مع كود الدولة', program: 'التخصص الذي ستدرسه', nationality: 'الجنسية', job: 'الوظيفة', address: 'العنوان بالتفصيل', addressH: 'يفضل كود العنوان الوطني',
        types: { master: 'ماجستير', phd: 'دكتوراه', diploma: 'دبلوم', course: 'دورة' }, choose: 'اختر التخصص', first: 'اختر نوع البرنامج أولاً', loading: 'جاري التحميل…', undecided: 'لم أحدد بعد، ساعدوني في الاختيار',
        chooseN: 'اختر الجنسية', send: 'إرسال الاستمارة', sending: 'جاري الإرسال…', need: 'أكمل هذه الخانة', full: 'اكتب الاسم كاملاً كما في جواز السفر',
        legal: 'بإرسال الاستمارة فأنت توافق على <a href="/pages/ar/terms.html" target="_blank">الشروط والأحكام</a> و<a href="/pages/ar/refund.html" target="_blank">سياسة الاسترداد</a> و<a href="/pages/ar/privacy.html" target="_blank">سياسة الخصوصية</a>.',
        okTitle: 'تم تلقي طلبك', okText: 'سيتم التواصل معك في أقرب وقت من خدمة العملاء.', pay: 'طرق الدفع', more: 'استكشف البرامج', payUrl: '/pages/ar/application.html#payment', moreUrl: '/pages/ar/programs.html', fail: 'تعذر الإرسال. تأكد من الاتصال وحاول مرة أخرى.'
    };
    const ICONS = { master: 'fa-user-graduate', phd: 'fa-graduation-cap', diploma: 'fa-award', course: 'fa-book-open' };
    // The same list as the staff portal (CountrySelect), saved in Arabic there too
    const COUNTRIES = [
        ['السعودية', 'Saudi Arabia'], ['مصر', 'Egypt'], ['الإمارات', 'United Arab Emirates'], ['الكويت', 'Kuwait'], ['قطر', 'Qatar'],
        ['البحرين', 'Bahrain'], ['عُمان', 'Oman'], ['الأردن', 'Jordan'], ['العراق', 'Iraq'], ['ليبيا', 'Libya'], ['السودان', 'Sudan'],
        ['اليمن', 'Yemen'], ['فلسطين', 'Palestine'], ['لبنان', 'Lebanon'], ['سوريا', 'Syria'], ['المغرب', 'Morocco'], ['الجزائر', 'Algeria'],
        ['تونس', 'Tunisia'], ['موريتانيا', 'Mauritania'], ['الصومال', 'Somalia'], ['جيبوتي', 'Djibouti'], ['جزر القمر', 'Comoros'],
        ['تركيا', 'Turkey'], ['إيران', 'Iran'], ['باكستان', 'Pakistan'], ['الهند', 'India'], ['ماليزيا', 'Malaysia'], ['إندونيسيا', 'Indonesia'],
        ['نيجيريا', 'Nigeria'], ['إثيوبيا', 'Ethiopia'], ['كينيا', 'Kenya'], ['جنوب أفريقيا', 'South Africa'],
        ['المملكة المتحدة', 'United Kingdom'], ['ألمانيا', 'Germany'], ['فرنسا', 'France'], ['إيطاليا', 'Italy'], ['إسبانيا', 'Spain'],
        ['هولندا', 'Netherlands'], ['السويد', 'Sweden'], ['الولايات المتحدة', 'United States'], ['كندا', 'Canada'], ['أستراليا', 'Australia'],
        ['دولة أخرى', 'Another country']
    ];
    const FIELDS = ['nameAr', 'nameEn', 'phone', 'email', 'courseId', 'nationality', 'job', 'address'];

    const field = (name, label, control, { hint = '', wide = false } = {}) => `
        <div class="af-field${wide ? ' af-field--wide' : ''}"><label for="af-${name}">${label}${hint ? ` <small>${hint}</small>` : ''}</label>${control}</div>`;
    const input = (name, attrs) => `<input id="af-${name}" name="${name}" required ${attrs} />`;

    function markup() {
        return `
        <div class="af">
            <aside class="af-card" aria-hidden="true">
                <div class="af-card__top"><img src="/assets/img/logo.png" alt="" width="52" height="52" /><span>${T.card}</span></div>
                <div class="af-card__name" data-show="nameAr">${T.namePh}</div>
                <div class="af-card__en" data-show="nameEn" dir="ltr"></div>
                <div class="af-card__prog"><i class="fas fa-graduation-cap"></i> <span data-show="courseId">${T.progPh}</span></div>
                <div class="af-card__meta"><span data-show="nationality"></span><span data-show="job"></span></div>
                <div class="af-progress"><div><i data-bar></i></div><small><b data-count dir="ltr">0/8</b> ${T.done}</small></div>
            </aside>
            <form class="af-form" novalidate>
                <h3>${T.title}</h3><p class="af-sub">${T.sub}</p>
                <div class="af-grid">
                    ${field('nameAr', T.nameAr, input('nameAr', 'type="text" data-rule="nameAr" autocomplete="name" maxlength="120" dir="rtl"'), { hint: T.nameArH })}
                    ${field('nameEn', T.nameEn, input('nameEn', 'type="text" data-rule="nameEn" autocomplete="off" maxlength="120" dir="ltr"'), { hint: T.nameEnH })}
                    ${field('phone', T.phone, input('phone', 'type="tel" inputmode="tel" data-rule="phone" autocomplete="tel" maxlength="30" dir="ltr" placeholder="+966"'), { hint: T.phoneH })}
                    ${field('email', T.email, input('email', 'type="email" data-rule="email" autocomplete="email" maxlength="160" dir="ltr" placeholder="name@example.com"'))}
                    <div class="af-field af-field--wide">
                        <label for="af-courseId">${T.program}</label>
                        <div class="af-types" role="group" aria-label="${T.program}">${Object.keys(T.types).map((k) => `<button type="button" data-type="${k}" aria-pressed="false"><i class="fas ${ICONS[k]}" aria-hidden="true"></i> ${T.types[k]}</button>`).join('')}</div>
                        <select id="af-courseId" name="courseId" required><option value="">${T.first}</option><option value="undecided">${T.undecided}</option></select>
                    </div>
                    ${field('nationality', T.nationality, `<select id="af-nationality" name="nationality" required><option value="">${T.chooseN}</option>${COUNTRIES.map(([ar, en]) => `<option value="${ar}">${isEN ? en : ar}</option>`).join('')}</select>`)}
                    ${field('job', T.job, input('job', 'type="text" autocomplete="organization-title" maxlength="120"'))}
                    ${field('address', T.address, '<textarea id="af-address" name="address" required rows="2" maxlength="400" autocomplete="street-address"></textarea>', { hint: T.addressH, wide: true })}
                </div>
                <div class="af-trap" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off" /></div>
                <p class="af-error" role="alert" hidden></p>
                <button type="submit" class="btn-primary af-send">${T.send} <i class="fas fa-paper-plane" aria-hidden="true"></i></button>
                <p class="af-legal">${T.legal}</p>
            </form>
        </div>`;
    }

    const cache = {};
    const programs = (type) => cache[type] || (cache[type] = apiFetch(`/api/courses?type=${type}&status=available&limit=200`).then((d) => (Array.isArray(d) ? d : d.courses || [])).catch((e) => { delete cache[type]; throw e; }));

    function mount(box) {
        box.innerHTML = markup();
        const form = box.querySelector('form');
        const el = (name) => form.elements[name];
        const errorBox = box.querySelector('.af-error');
        const show = {};
        box.querySelectorAll('[data-show]').forEach((x) => { show[x.dataset.show] = x; });

        function paint() {
            const text = (name) => { const x = el(name); return x.tagName === 'SELECT' ? (x.value && x.value !== 'undecided' ? x.options[x.selectedIndex].text : '') : x.value.trim(); };
            show.nameAr.textContent = text('nameAr') || T.namePh;
            show.nameEn.textContent = text('nameEn');
            show.courseId.textContent = text('courseId') || T.progPh;
            show.nationality.textContent = text('nationality');
            show.job.textContent = text('job');
            const n = FIELDS.filter((f) => el(f).value.trim()).length;
            box.querySelector('[data-bar]').style.width = `${(n / FIELDS.length) * 100}%`;
            box.querySelector('[data-count]').textContent = `${n}/${FIELDS.length}`;
        }
        form.addEventListener('input', paint);
        form.addEventListener('change', (e) => { ruleMessageOf(e.target, ''); paint(); });

        const select = el('courseId');
        async function pickType(type) {
            box.querySelectorAll('[data-type]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === type)));
            select.innerHTML = `<option value="">${T.loading}</option>`;
            let list = [];
            try { list = await programs(type); } catch { list = []; }
            if (!box.querySelector(`[data-type="${type}"][aria-pressed="true"]`)) return;   // another type was pressed meanwhile
            const name = (c) => (isEN && c.titleEn) || c.titleAr || c.title;
            select.innerHTML = `<option value="">${T.choose}</option>${list.map((c) => `<option value="${esc(c._id || c.id)}">${esc(name(c))}</option>`).join('')}<option value="undecided">${T.undecided}</option>`;
            paint();
        }
        box.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => pickType(b.dataset.type)));

        function firstMissing() {
            let first = null;
            for (const f of FIELDS) {
                const x = el(f);
                const words = x.value.trim().split(/\s+/).length;
                const bad = !x.value.trim() ? T.need : (f === 'nameAr' || f === 'nameEn') && words < 3 ? T.full : '';
                if (bad) { ruleMessageOf(x, bad); first = first || x; }
            }
            return first;
        }
        const fail = (text) => { errorBox.textContent = text; errorBox.hidden = !text; };

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            fail('');
            const missing = firstMissing();
            if (missing) { missing.focus(); return; }
            if (!window.checkRules(form)) return;
            const btn = form.querySelector('.af-send');
            const label = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> ${T.sending}`;
            const body = { lang: isEN ? 'en' : 'ar', website: el('website').value, ref: new URLSearchParams(window.location.search).get('ref') || '' };
            for (const f of FIELDS) body[f] = el(f).value.trim();
            try {
                await apiFetch('/api/inquiries/application', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
                success();
            } catch (err) {
                const x = err.payload && err.payload.field && el(err.payload.field);
                if (x) { ruleMessageOf(x, err.message); x.focus(); } else fail(err.status ? err.message : T.fail);
                btn.disabled = false;
                btn.innerHTML = label;
            }
        });

        // The thanks take the form's place; the page stays where it is and the visitor scrolls on
        function success() {
            const done = document.createElement('div');
            done.className = 'af-done';
            done.setAttribute('role', 'status');
            done.tabIndex = -1;
            done.innerHTML = `<div class="af-done__seal"><i class="fas fa-check" aria-hidden="true"></i></div><h3>${T.okTitle}</h3><p>${T.okText}</p>
                <div class="btn-row btn-row--center"><a class="btn-primary" href="${T.moreUrl}">${T.more}</a><a class="btn-outline" href="${T.payUrl}">${T.pay}</a></div>`;
            form.replaceWith(done);
            const y = box.getBoundingClientRect().top;
            if (y < 80 || y > window.innerHeight / 2) window.scrollTo({ top: window.scrollY + done.getBoundingClientRect().top - 110, behavior: 'smooth' });
            done.focus({ preventScroll: true });
        }
        paint();
    }
    // script.js writes the message under a field; an empty text removes it
    const ruleMessageOf = (x, text) => { if (typeof ruleMessage === 'function' && x && x.name) ruleMessage(x, text); };

    document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-application-form]').forEach(mount));
})();
