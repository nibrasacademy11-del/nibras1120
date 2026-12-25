// Pages that search engines and AI assistants can read without running JavaScript (24 Nov 2026).
// Every program has a clean address (/programs/<slug>, /en/programs/<slug>) that the server fills
// with the program's title, description, objectives, modules and a few questions and answers, plus
// structured data (schema.org JSON-LD) describing the course, the academy and the page's place.
// The page's own script still runs afterwards (prices, cart, WhatsApp button).

const fs = require('fs');
const path = require('path');
const specialties = require('../assets/js/specialties');

const ROOT = path.join(__dirname, '..');
const SITE_URL = (process.env.SITE_URL || 'https://www.nibras-ac.com').replace(/\/$/, '');
const NAME = { ar: 'أكاديمية نبراس للتدريب والتأهيل المهني', en: 'Nibras Academy for Training & Professional Qualification' };
const TYPE = {
    ar: { course: 'دورة مهنية', diploma: 'دبلوم مهني', master: 'ماجستير مهني', phd: 'دكتوراه مهنية' },
    en: { course: 'Professional course', diploma: 'Professional diploma', master: 'Professional master\'s', phd: 'Professional doctorate' }
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// JSON inside <script>: "<" is written as \u003c so the text can never close the tag
const ldScript = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const short = (s, n = 160) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t; };

// Uploaded pictures are asked for in the width they are shown at (lib/mediaSizes.js), the same
// way the page's script writes them (picAttrs in assets/js/script.js)
const picAttrs = (url, sizes) => (/^\/api\/media\/[0-9a-f]{24}$/.test(url || '')
    ? `src="${url}?w=800" srcset="${[160, 480, 800, 1200, 1600].map((w) => `${url}?w=${w} ${w}w`).join(', ')}" sizes="${sizes}"`
    : `src="${esc(url)}"`);
// The program's own picture, or its specialty's cover (coverOf in assets/js/script.js)
const coverOf = (c, lang) => (c.image && !c.image.startsWith('/assets/img/specialties/') ? c.image
    : `/assets/img/covers/${lang}/${specialties.byKey(c.specialtyKey || specialties.keyFor(c.titleAr, c.specialty)).key}.webp?v=1`);

const programPath = (lang, slug) => `${lang === 'en' ? '/en' : ''}/programs/${encodeURIComponent(slug)}`;
const programUrl = (lang, slug) => SITE_URL + programPath(lang, slug);
const pick = (c, lang, field) => (lang === 'en' ? c[`${field}En`] || c[`${field}Ar`] : c[`${field}Ar`] || c[`${field}En`]);
const list = (c, lang, field) => { const v = lang === 'en' ? c[`${field}En`] : c[`${field}Ar`]; return (v && v.length ? v : c[`${field}${lang === 'en' ? 'Ar' : 'En'}`] || []).filter(Boolean); };
// Each program's price is in its own currency (set in the staff portal; "US$" means USD), and
// the structured data says the same thing the visitor reads
const currencyCode = (c) => { const v = String(c || 'USD').trim().toUpperCase(); return v === 'US$' || v === '$' ? 'USD' : v; };
// "4,000 ريال سعودي" in Arabic, "4,000 SAR" in English
const moneyText = (n, c, en) => { const code = currencyCode(c.currency); return `${n.toLocaleString('en-US')} ${!en && code === 'SAR' ? 'ريال سعودي' : code}`; };
const pdfPrice = (c) => finalPrice({ ...c, price: c.pdfPrice });
const finalPrice = (c) => Math.round((c.price || 0) * (100 - Math.min(Math.max(c.discountPercent || 0, 0), 90))) / 100;

function socialLinks() {
    try { return require('../assets/js/site-content').links.map((l) => l.url).filter((u) => /^https:\/\//.test(u)); } catch { return []; }
}

// The academy itself (on the home pages and inside every course)
function organization(lang = 'ar') {
    return {
        '@type': 'EducationalOrganization',
        '@id': `${SITE_URL}/#organization`,
        name: NAME[lang],
        alternateName: lang === 'en' ? NAME.ar : NAME.en,
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/assets/img/logo.png`,
        sameAs: socialLinks()
    };
}

// Questions and answers for one program, from its own data only (nothing invented)
function programFaq(c, lang) {
    const en = lang === 'en';
    const title = pick(c, lang, 'title');
    const out = [];
    if (c.duration) out.push([en ? `How long is ${title}?` : `ما مدة ${title}؟`, en ? `The program runs for ${c.durationEn || c.duration}.` : `مدة البرنامج ${c.duration}.`]);
    out.push([en ? 'How is it studied?' : 'كيف تتم الدراسة؟', en ? 'Remotely, with live and recorded lectures, and a personal learner account to follow your progress.' : `${c.deliveryMethod || 'عن بُعد'}، بمحاضرات مباشرة ومسجلة، مع حساب متدرب خاص لمتابعة تقدمك.`]);
    out.push([en ? 'What certificate do I get?' : 'ما الشهادة التي أحصل عليها؟', en
        ? 'A digital certificate with its own verification number, which anyone can check on the academy\'s certificate verification page. It is issued once the program\'s requirements are met and the fees are paid in full.'
        : `${c.certificateType || 'شهادة مهنية معتمدة'} رقمية برقم تحقق إلكتروني، يمكن لأي جهة التأكد منها من صفحة التحقق من الشهادات. تصدر الشهادة بعد إتمام متطلبات البرنامج وسداد الرسوم كاملة.`]);
    const audience = list(c, lang, 'audience');
    if (audience.length) out.push([en ? 'Who is it for?' : 'لمن هذا البرنامج؟', audience.slice(0, 6).join(en ? '; ' : '، ') + (en ? '.' : '.')]);
    if (c.price > 0 && c.status === 'available') out.push([en ? 'How much does it cost?' : 'كم رسوم البرنامج؟', en ? `${moneyText(finalPrice(c), c, en)}${c.pdfPrice > 0 ? ` with the printed certificate delivered to your door, or ${moneyText(pdfPrice(c), c, en)} with a PDF certificate only` : ''}. Contact us for payment in installments.` : `${moneyText(finalPrice(c), c, en)}${c.pdfPrice > 0 ? ` مع توصيل الشهادة المطبوعة إلى باب بيتك، أو ${moneyText(pdfPrice(c), c, en)} بشهادة PDF فقط` : ''}. تواصل معنا للاستفسار عن التقسيط.`]);
    out.push([en ? 'How do I enroll?' : 'كيف أسجل في البرنامج؟', en
        ? 'Fill in the registration form on the website, or add the program to your cart and choose how to pay: bank transfer or with customer service on WhatsApp.'
        : 'املأ استمارة التسجيل على الموقع، أو أضف البرنامج إلى السلة واختر طريقة الدفع: التحويل البنكي أو مع خدمة العملاء عبر واتساب.']);
    return out;
}

const faqLd = (faq) => ({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

function programLd(c, lang) {
    const en = lang === 'en';
    const url = programUrl(lang, c.slug);
    const course = {
        '@type': 'Course',
        '@id': `${url}#course`,
        name: pick(c, lang, 'title'),
        description: short(pick(c, lang, 'description') || pick(c, lang, 'title'), 500),
        url,
        inLanguage: en ? 'en' : 'ar',
        educationalCredentialAwarded: c.certificateType || TYPE[lang][c.type],
        courseCode: c.slug,
        provider: { '@id': `${SITE_URL}/#organization` },
        hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online' }
    };
    const topics = list(c, lang, 'topics');
    if (topics.length) course.teaches = topics.slice(0, 20);
    if (c.price > 0 && c.status === 'available') {
        course.offers = { '@type': 'Offer', category: 'Paid', price: finalPrice(c), priceCurrency: currencyCode(c.currency), availability: 'https://schema.org/InStock', url };
    }
    const crumbs = {
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: en ? 'Home' : 'الرئيسية', item: en ? `${SITE_URL}/en/index.html` : `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: en ? 'Programs' : 'البرامج', item: `${SITE_URL}/pages/${lang}/programs.html` },
            { '@type': 'ListItem', position: 3, name: pick(c, lang, 'title'), item: url }
        ]
    };
    return { '@context': 'https://schema.org', '@graph': [organization(lang), course, crumbs, faqLd(programFaq(c, lang))] };
}

const templates = {};
function template(lang) {
    if (!templates[lang] || process.env.NODE_ENV !== 'production') {
        templates[lang] = fs.readFileSync(path.join(ROOT, 'pages', lang, 'program-detail.html'), 'utf8');
    }
    return templates[lang];
}

// Replaces the inside of the element with this id (the first one), keeping its opening tag
function fillId(html, id, inner) {
    const rx = new RegExp(`(<([a-z0-9]+)[^>]*\\bid="${id}"[^>]*>)[\\s\\S]*?(</\\2>)`);
    return html.replace(rx, (m, open, tag, close) => open + inner + close);
}

function renderProgram(c, lang, plan = null) {
    const en = lang === 'en';
    const other = en ? 'ar' : 'en';
    const title = pick(c, lang, 'title');
    const seoTitle = pick(c, lang, 'seoTitle') || `${title} | ${en ? 'Nibras Academy' : 'أكاديمية نبراس'}`;
    const desc = short(pick(c, lang, 'seoDescription') || pick(c, lang, 'description') || `${TYPE[lang][c.type] || ''} ${title}`);
    const url = programUrl(lang, c.slug);
    let html = template(lang);

    // the head: one title, description and canonical per program, both languages linked
    const head = [
        `<base href="/pages/${lang}/" />`,
        `<link rel="alternate" hreflang="ar" href="${esc(programUrl('ar', c.slug))}" />`,
        `<link rel="alternate" hreflang="en" href="${esc(programUrl('en', c.slug))}" />`,
        `<link rel="alternate" hreflang="x-default" href="${esc(programUrl('ar', c.slug))}" />`,
        ldScript(programLd(c, lang))
    ].join('\n  ');
    html = html.replace(/<meta charset="UTF-8" \/>/, (m) => `${m}\n  ${head}`)
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(seoTitle)}</title>`)
        .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(desc)}" />`)
        .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${esc(url)}" />`)
        .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(seoTitle)}" />`)
        .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(desc)}" />`)
        .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${esc(url)}" />`)
        .replace(`href="/pages/${other}/program-detail.html" class="lang-switch-btn"`, `href="${esc(programPath(other, c.slug))}" class="lang-switch-btn"`);

    // the body, readable before any script runs
    const li = (items) => items.map((t) => `<li>${esc(t)}</li>`).join('');
    html = fillId(html, 'breadcrumbTitle', esc(title));
    html = fillId(html, 'progTitle', esc(title));
    html = html.replace(/<img id="progCover" src="[^"]*"/, () => `<img id="progCover" ${picAttrs(coverOf(c, lang), '(max-width: 960px) 94vw, 420px')}`);
    html = fillId(html, 'progTypeBadge', esc(TYPE[lang][c.type] || ''));
    html = fillId(html, 'progDesc', esc(pick(c, lang, 'description') || ''));
    const duration = en ? c.durationEn || c.duration : c.duration;
    if (duration) html = fillId(html, 'progDuration', esc(duration));
    for (const [id, field] of [['progObjectives', 'objectives'], ['progTopics', 'topics'], ['progAudience', 'audience'], ['progOutcomes', 'outcomes']]) {
        html = fillId(html, id, li(list(c, lang, field)));
    }
    // the modules from the staff portal replace the written list, as the page's script does
    const mods = (plan && plan.modules) || [];
    if (mods.length) html = fillId(html, 'progTopics', mods.map((m) => `<li><strong>${esc(en ? m.titleEn || m.titleAr : m.titleAr)}</strong>${m.hours ? ` <small class="muted">· ${m.hours} ${en ? 'hours' : 'ساعة'}</small>` : ''}</li>`).join(''));
    const faq = programFaq(c, lang);
    const faqHtml = `<!-- Questions -->
          <div id="faqSec" class="detail-section faq">
            <h3 style="margin-bottom: 15px"><i class="fas fa-circle-question"></i> ${en ? 'Questions and answers' : 'أسئلة شائعة'}</h3>
            ${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n            ')}
          </div>
          <div class="panel">`;
    html = html.replace('<div class="panel">', faqHtml);
    // the page's script reads the program from here (the address no longer has ?slug=)
    html = html.replace('<script src="/assets/js/site-content.js', `<script>window.__PROGRAM_SLUG = ${JSON.stringify(c.slug).replace(/</g, '\\u003c')};</script>\n  <script src="/assets/js/site-content.js`);
    return html;
}

// ---- Articles (5 Dec 2026): /articles/<slug> and /en/articles/<slug>, filled here ----
const articlePath = (lang, slug) => `${lang === 'en' ? '/en' : ''}/articles/${encodeURIComponent(slug)}`;
const articleTemplates = {};
function articleTemplate(lang) {
    if (!articleTemplates[lang] || process.env.NODE_ENV !== 'production') {
        articleTemplates[lang] = fs.readFileSync(path.join(ROOT, 'pages', lang, 'article.html'), 'utf8');
    }
    return articleTemplates[lang];
}

// The article's text: an empty line starts a paragraph, "## " a heading, "### " a smaller one,
// lines starting "- " a list. Everything is escaped; nothing written there becomes HTML.
function articleBody(text) {
    const blocks = String(text || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    return blocks.map((b) => {
        if (/^###\s+/.test(b)) return `<h3>${esc(b.replace(/^###\s+/, ''))}</h3>`;
        if (/^##\s+/.test(b)) return `<h2>${esc(b.replace(/^##\s+/, ''))}</h2>`;
        const lines = b.split('\n');
        if (lines.every((l) => /^\s*[-•]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${esc(l.replace(/^\s*[-•]\s+/, ''))}</li>`).join('')}</ul>`;
        return `<p>${lines.map(esc).join('<br>')}</p>`;
    }).join('\n        ');
}

function renderArticle(a, lang, related = []) {
    const en = lang === 'en';
    const other = en ? 'ar' : 'en';
    const title = pick(a, lang, 'title');
    const seoTitle = pick(a, lang, 'seoTitle') || `${title} | ${en ? 'Nibras Academy' : 'أكاديمية نبراس'}`;
    const description = short(pick(a, lang, 'seoDescription') || pick(a, lang, 'excerpt') || pick(a, lang, 'body'));
    const url = SITE_URL + articlePath(lang, a.slug);
    const image = a.image ? (a.image.startsWith('http') ? a.image : SITE_URL + a.image) : `${SITE_URL}/assets/img/logo.png`;
    const date = a.publishedAt ? new Date(a.publishedAt) : null;
    const ld = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: title,
        description,
        image,
        datePublished: date ? date.toISOString() : undefined,
        dateModified: a.updatedAt ? new Date(a.updatedAt).toISOString() : undefined,
        inLanguage: lang,
        mainEntityOfPage: url,
        publisher: { '@type': 'EducationalOrganization', name: NAME[lang], logo: { '@type': 'ImageObject', url: `${SITE_URL}/assets/img/logo.png` } }
    };
    const body = pick(a, lang, 'body');
    const vars = {
        title: esc(seoTitle),
        description: esc(description),
        url: esc(url),
        image: esc(image),
        other: esc(articlePath(other, a.slug)),
        alternates: [`<link rel="alternate" hreflang="ar" href="${esc(SITE_URL + articlePath('ar', a.slug))}" />`, `<link rel="alternate" hreflang="en" href="${esc(SITE_URL + articlePath('en', a.slug))}" />`].join('\n  '),
        ld: ldScript(ld),
        h1: esc(title),
        date: date ? esc(date.toLocaleDateString(en ? 'en-GB' : 'ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })) : '',
        cover: a.image ? `<img class="article-cover" ${picAttrs(a.image, '(max-width: 900px) 94vw, 860px')} alt="" width="1200" height="630" />` : '',
        // an article written in one language only shows that text, in its own direction
        body: (() => {
            const html = body ? articleBody(body) : `<p>${esc(pick(a, lang, 'excerpt'))}</p>`;
            const own = en ? a.bodyEn || (!a.bodyAr && a.excerptEn) : a.bodyAr || (!a.bodyEn && a.excerptAr);
            if (own) return html;
            return en ? `<div dir="rtl" lang="ar">${html}</div>` : `<div dir="ltr" lang="en">${html}</div>`;
        })(),
        related: related.length ? `<h2 class="article-related-title">${en ? 'More articles' : 'مقالات أخرى'}</h2><div class="articles-grid">${related.map((r) => articleCard(r, lang)).join('')}</div>` : ''
    };
    return articleTemplate(lang).replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}

// One card (the home page and the list use the same in assets/js/script.js)
function articleCard(a, lang) {
    const en = lang === 'en';
    return `<a class="article-card${a.featured ? ' is-featured' : ''}" href="${esc(articlePath(lang, a.slug))}">`
        + `<span class="article-card__img">${a.image ? `<img ${picAttrs(a.image, '(max-width: 640px) 94vw, (max-width: 1100px) 46vw, 400px')} alt="" loading="lazy" width="800" height="420" />` : '<i class="fas fa-feather-pointed" aria-hidden="true"></i>'}</span>`
        + `<span class="article-card__body">${a.featured ? `<span class="article-star"><i class="fas fa-star" aria-hidden="true"></i> ${en ? 'Featured' : 'مميز'}</span>` : ''}`
        + `<strong>${esc(pick(a, lang, 'title'))}</strong><span class="article-card__excerpt">${esc(short(pick(a, lang, 'excerpt'), 180))}</span></span></a>`;
}

// For AI assistants: what the academy is, its main pages and every program, in plain text
function llmsTxt(courses) {
    const by = (t) => courses.filter((c) => c.type === t);
    const line = (c) => `- [${c.titleAr}${c.titleEn ? ` (${c.titleEn})` : ''}](${programUrl('ar', c.slug)})${c.duration ? `: ${c.duration}` : ''}${c.descriptionAr ? `. ${short(c.descriptionAr, 140)}` : ''}`;
    const section = (t, ar, en) => (by(t).length ? `\n## ${ar} / ${en}\n\n${by(t).map(line).join('\n')}\n` : '');
    return `# ${NAME.ar} (${NAME.en})

> أكاديمية تدريب وتأهيل مهني عن بُعد: دورات مهنية ودبلومات وماجستير ودكتوراه مهنية، بمحاضرات مباشرة ومسجلة وشهادات رقمية لها رقم تحقق إلكتروني. Remote professional training: courses, diplomas, professional master's and doctorates, with live and recorded lectures and digital certificates that can be verified online.

## الصفحات الرئيسية / Main pages

- [الرئيسية](${SITE_URL}/) / [Home](${SITE_URL}/en/index.html)
- [عن نبراس](${SITE_URL}/pages/ar/about.html) / [About](${SITE_URL}/pages/en/about.html)
- [كل البرامج](${SITE_URL}/pages/ar/programs.html) / [All programs](${SITE_URL}/pages/en/programs.html)
- [حلول الشركات](${SITE_URL}/pages/ar/corporate.html) / [Corporate solutions](${SITE_URL}/pages/en/corporate.html)
- [التحقق من الشهادات](${SITE_URL}/pages/ar/verify.html) / [Verify a certificate](${SITE_URL}/pages/en/verify.html)
- [تواصل معنا](${SITE_URL}/pages/ar/contact.html) / [Contact](${SITE_URL}/pages/en/contact.html)
${section('course', 'الدورات المهنية', 'Professional courses')}${section('diploma', 'الدبلومات المهنية', 'Professional diplomas')}${section('master', 'الماجستير المهني', 'Professional master\'s')}${section('phd', 'الدكتوراه المهنية', 'Professional doctorates')}
Each program also has an English page: ${SITE_URL}/en/programs/<slug>
`;
}

module.exports = { SITE_URL, programPath, programUrl, renderProgram, renderArticle, articlePath, articleBody, llmsTxt, organization, ldScript, esc, _programFaq: programFaq, _programLd: programLd };
