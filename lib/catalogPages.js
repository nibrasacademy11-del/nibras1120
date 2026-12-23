// The programs page (23 Dec 2026): one page with filters instead of five. The four track pages keep
// their addresses and open that same page on their own track, each with its own title, description
// and heading, so old links and search results keep working. The heading is the track's card from the
// home page, as the portal saved it.
const fs = require('fs');
const path = require('path');
const { SITE_URL, esc } = require('./seo');
const content = require('../assets/js/site-content');

const TRACK_OF = Object.fromEntries(Object.entries(content.trackPages).map(([type, file]) => [file.replace('.html', ''), type]));
const BRAND = { ar: 'أكاديمية نبراس للتدريب والتأهيل المهني', en: 'Nibras Academy for Training & Professional Development' };
const SEO = {
    ar: {
        pro_courses: ['الدورات التدريبية والمهنية', 'دورات تدريبية ومهنية متخصصة تساعدك على اكتساب مهارات عملية جديدة وتطوير معرفتك في مجالات القيادة، وإدارة المشاريع، ونظام العمل السعودي، والمحاسبة، وخدمة العملاء.'],
        diploma: ['الدبلومات المهنية', 'برامج دبلومات مهنية تساعدك على تطوير معرفتك ومهاراتك في تخصص محدد، وبناء أساس مهني يدعم تطورك وخطوتك القادمة.'],
        masters: ['الماجستير المهني', 'برامج ماجستير مهنية صممت لتمنحك معرفة متخصصة، وتدعم تطوير مهاراتك، وتساعدك على مواكبة متطلبات بيئة العمل الحديثة في المملكة العربية السعودية والخليج.'],
        phd: ['الدكتوراه المهنية', 'برامج دكتوراه مهنية صممت للمتخصصين وأصحاب الخبرات الراغبين في تعميق معارفهم وتعزيز قدراتهم القيادية والاستراتيجية.']
    },
    en: {
        pro_courses: ['Training & Professional Courses', 'Specialized professional training courses to master new practical skills in Leadership, PMP Project Management, Saudi Labor Law, Accounting, and Customer Experience.'],
        diploma: ['Professional Diplomas', 'Professional diploma programs providing applied specialized skills and comprehensive knowledge to accelerate your career growth.'],
        masters: ['Professional Master Programs', 'Professional Master programs designed to provide specialized knowledge, develop leadership capabilities, and prepare executives for the evolving Gulf job market.'],
        phd: ['Professional Doctorate Programs', 'Professional Doctorate programs designed for specialists, senior executives, and thought leaders aiming to deepen specialized knowledge and strategic impact.']
    }
};

const templates = {};
function template(lang) {
    if (!templates[lang] || process.env.NODE_ENV !== 'production') {
        templates[lang] = fs.readFileSync(path.join(__dirname, '..', 'pages', lang, 'programs.html'), 'utf8');
    }
    return templates[lang];
}

// page: masters, phd, diploma or pro_courses
function render(lang, page, pathways = content.pathways) {
    const type = TRACK_OF[page];
    const [name, description] = SEO[lang][page];
    const view = pathways.find((p) => p.key === type) || content.pathways.find((p) => p.key === type);
    const pick = (f) => (lang === 'en' && view[`${f}En`]) || view[`${f}Ar`] || '';
    const title = `${name} | ${BRAND[lang]}`;
    const url = `${SITE_URL}/pages/${lang}/${page}.html`;
    let html = template(lang);
    const cut = html.indexOf('</head>');
    const head = html.slice(0, cut)
        .replaceAll('/programs.html', `/${page}.html`)
        .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`)
        .replace(/(<meta name="description" content=")[^"]*/, (m, a) => a + esc(description))
        .replace(/(<meta property="og:title" content=")[^"]*/, (m, a) => a + esc(title))
        .replace(/(<meta property="og:description" content=")[^"]*/, (m, a) => a + esc(description))
        .replace(/(<meta property="og:url" content=")[^"]*/, (m, a) => a + esc(url));
    const fill = (body, key, text) => body.replace(new RegExp(`(data-view="${key}"[^>]*>)[^<]*`), (m, a) => a + esc(text));
    let body = html.slice(cut)
        .replace(/href="\/pages\/(ar|en)\/programs\.html" class="lang-switch-btn"/, (m, l) => `href="/pages/${l}/${page}.html" class="lang-switch-btn"`)
        .replace('data-hero="programs"', `data-hero="${page}"`)
        .replace('data-catalog data-type=""', `data-catalog data-type="${type}"`)
        .replace('data-crumb-all hidden', 'data-crumb-all')
        .replace(' data-type="" aria-current="true"', ' data-type=""')
        .replace(`/${page}.html" data-type="${type}"`, (m) => `${m} aria-current="true"`)
        .replace('data-only="all"', 'data-only="all" hidden');
    if (type === 'master') body = body.replace('data-only="master" hidden', 'data-only="master"');
    body = fill(body, 'crumb', pick('title'));
    body = fill(body, 'title', pick('title'));
    body = fill(body, 'tagline', pick('tagline'));
    body = fill(body, 'desc', pick('desc'));
    return head + body;
}

module.exports = { render, TRACK_OF };
