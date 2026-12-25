// Program pages filled on the server (lib/seo): readable without JavaScript, structured data, safe text
const test = require('node:test');
const assert = require('node:assert');
const seo = require('../lib/seo');

const course = {
    slug: 'pm-diploma', type: 'diploma', status: 'available', titleAr: 'دبلوم إدارة المشاريع', titleEn: 'Project Management Diploma',
    descriptionAr: 'برنامج تطبيقي في إدارة المشاريع.', descriptionEn: 'An applied program in project management.',
    topicsAr: ['التخطيط', 'المخاطر'], topicsEn: ['Planning', 'Risk'], audienceAr: ['مديرو المشاريع'], objectivesAr: [], outcomesAr: [],
    duration: '4 شهور', price: 1000, discountPercent: 10, currency: 'US$', certificateType: 'دبلوم مهني'
};
const ldOf = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);

test('the Arabic page carries its own title, canonical, both languages and the content', () => {
    const html = seo.renderProgram(course, 'ar');
    assert.match(html, /<title>دبلوم إدارة المشاريع \| أكاديمية نبراس<\/title>/);
    assert.match(html, new RegExp(`<link rel="canonical" href="${seo.SITE_URL}/programs/pm-diploma" />`));
    assert.match(html, /hreflang="en" href="[^"]*\/en\/programs\/pm-diploma"/);
    assert.match(html, /<base href="\/pages\/ar\/" \/>/);
    assert.match(html, /<ul id="progTopics" class="topic-grid"><li>التخطيط<\/li><li>المخاطر<\/li><\/ul>/);
    assert.match(html, /برنامج تطبيقي في إدارة المشاريع/);
    assert.match(html, /href="\/en\/programs\/pm-diploma" class="lang-switch-btn"/);
    assert.match(html, /window.__PROGRAM_SLUG = "pm-diploma"/);
});

test('structured data: the academy, the course with its price, the breadcrumb and the questions', () => {
    const ld = ldOf(seo.renderProgram(course, 'en'));
    const types = ld['@graph'].map((x) => x['@type']);
    assert.deepEqual(types, ['EducationalOrganization', 'Course', 'BreadcrumbList', 'FAQPage']);
    const c = ld['@graph'][1];
    assert.equal(c.name, 'Project Management Diploma');
    assert.equal(c.offers.price, 900, 'the price after the discount');
    assert.equal(c.offers.priceCurrency, 'USD');
    assert.deepEqual(c.teaches, ['Planning', 'Risk']);
    const faq = ld['@graph'][3].mainEntity;
    assert.ok(faq.some((q) => /How long/.test(q.name) && /4 شهور/.test(q.acceptedAnswer.text)));
});

test('a program that is not open for enrollment shows no price', () => {
    const ld = ldOf(seo.renderProgram({ ...course, status: 'coming_soon' }, 'ar'));
    assert.equal(ld['@graph'][1].offers, undefined);
    assert.ok(!ld['@graph'][3].mainEntity.some((q) => /رسوم/.test(q.name)));
});

test('text from the program can never become markup or close the structured data', () => {
    const bad = { ...course, titleAr: '</script><script>alert(1)</script>', descriptionAr: '<img src=x onerror=alert(1)>' };
    const html = seo.renderProgram(bad, 'ar');
    assert.ok(!html.includes('<script>alert(1)'));
    assert.ok(!html.includes('<img src=x'));
    assert.equal(ldOf(html)['@graph'][1].name, bad.titleAr, 'still readable inside the data');
});

test('llms.txt lists the programs by level with their clean addresses', () => {
    const txt = seo.llmsTxt([course, { ...course, slug: 'mba', type: 'master', titleAr: 'ماجستير الإدارة', titleEn: '' }]);
    assert.match(txt, /## الدبلومات المهنية/);
    assert.match(txt, /\[دبلوم إدارة المشاريع \(Project Management Diploma\)\]\([^)]*\/programs\/pm-diploma\)/);
    assert.match(txt, /## الماجستير المهني[\s\S]*\/programs\/mba/);
    assert.ok(!/## الدكتوراه المهنية/.test(txt), 'empty levels are left out');
});

test('a course with two certificates names both prices, in riyals', () => {
    const { PRICES } = require('../tools/set-prices');
    assert.deepEqual([PRICES.master.price, PRICES.phd.price, PRICES.diploma.price, PRICES.course.price, PRICES.course.pdfPrice], [4000, 6500, 2500, 1200, 800]);
    assert.ok(Object.values(PRICES).every((p) => p.currency === 'SAR'));
    const faq = JSON.stringify(seo._programFaq({ ...course, discountPercent: 0, ...PRICES.course }, 'ar'));
    assert.match(faq, /1,200 ريال سعودي مع توصيل الشهادة المطبوعة إلى باب بيتك، أو 800 ريال سعودي بشهادة PDF فقط/);
    assert.match(JSON.stringify(seo._programFaq({ ...course, discountPercent: 0, ...PRICES.master }, 'en')), /"4,000 SAR\. Contact/);
});
