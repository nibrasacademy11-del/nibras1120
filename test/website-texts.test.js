// The website's lighter pictures, stray dashes, English texts and the four track addresses
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.MEDIA_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nibras-media-'));
const sizes = require('../lib/mediaSizes');
const { cleanText, cleanList } = require('../lib/cleanText');
const { missing } = require('../tools/english-texts');
const { render } = require('../lib/catalogPages');
const content = require('../assets/js/site-content');

test('a picture is sent at the width asked for, made once, and never enlarged', async () => {
    const sharp = require('sharp');
    const original = await sharp({ create: { width: 2000, height: 1200, channels: 3, background: '#8a1020', noise: { type: 'gaussian', mean: 120, sigma: 30 } } }).jpeg({ quality: 95 }).toBuffer();
    let reads = 0;
    const load = async () => { reads += 1; return original; };
    assert.equal(sizes.widthFor('700'), 800);
    assert.equal(sizes.widthFor('9999'), 1600);
    assert.equal(sizes.widthFor('x'), 0);
    const id = 'a'.repeat(24);
    const [one, two] = await Promise.all([sizes.copy(id, 480, load), sizes.copy(id, 480, load)]);
    const m = await sharp(one).metadata();
    assert.equal(m.width, 480);
    assert.equal(m.format, 'webp');
    assert.ok(one.length < original.length / 5);
    assert.deepEqual(one, two);
    await sizes.copy(id, 480, load);
    assert.equal(reads, 1, 'the second request comes from the disk');
});

test('rows of dashes go, real text and ranges stay', () => {
    assert.equal(cleanText('برنامج متخصص. -- --- ---'), 'برنامج متخصص.');
    assert.equal(cleanText('-- ---'), '');
    assert.equal(cleanText('ISO 9001 - 2015'), 'ISO 9001 - 2015');
    assert.equal(cleanText('المهتمين بالالتحول الرقمي'), 'المهتمين بالتحول الرقمي');
    assert.deepEqual(cleanList(['أ', '--', '- ---', 'ب']), ['أ', 'ب']);
});

test('English fills only what is empty, and a list only when every line has its English', () => {
    const c = { titleAr: 'الماجستير المهني في إدارة الجودة', titleEn: 'Mine', descriptionAr: 'x', topicsAr: ['إدارة الجودة', '---'], audienceAr: ['سطر جديد'], duration: '6 أشهر' };
    const { set, unknown } = missing(c);
    assert.equal(set.titleEn, undefined);
    assert.match(set.descriptionEn, /quality systems/);
    assert.deepEqual(set.topicsEn, ['Quality management']);
    assert.equal(set.audienceEn, undefined);
    assert.deepEqual(unknown, ['سطر جديد']);
    assert.equal(set.durationEn, '6 months');
});

test('each track address opens the one programs page on its own track', () => {
    for (const lang of ['ar', 'en']) for (const [type, file] of Object.entries(content.trackPages)) {
        const page = file.replace('.html', '');
        const html = render(lang, page);
        const head = html.slice(0, html.indexOf('</head>'));
        assert.ok(head.includes(`<link rel="canonical" href="https://www.nibras-ac.com/pages/${lang}/${file}"`), file);
        assert.ok(!head.includes('/programs.html'));
        assert.ok(html.includes(`data-catalog data-type="${type}"`));
        assert.equal((html.match(/<nav class="catalog-types"[\s\S]*?<\/nav>/)[0].match(/aria-current/g) || []).length, 1);
        assert.ok(html.includes(`href="/pages/${lang === 'ar' ? 'en' : 'ar'}/${file}" class="lang-switch-btn"`));
        const view = content.pathways.find((p) => p.key === type);
        assert.ok(html.includes(`<h1 data-view="title">${view[lang === 'ar' ? 'titleAr' : 'titleEn'].replace(/'/g, '&#39;')}</h1>`), file);
        assert.equal(/data-only="master" hidden/.test(html), type !== 'master');
    }
});

test('a saved heading reaches the page as text, never as markup', () => {
    const html = render('ar', 'masters', [{ key: 'master', titleAr: '<b>$& ماجستير</b>' }]);
    assert.ok(html.includes('&lt;b&gt;$&amp; ماجستير&lt;/b&gt;'));
});

test('the menu keeps the registration form, and no page links to a page that is gone', () => {
    const root = path.join(__dirname, '..');
    const files = ['index.html', 'en/index.html', ...['ar', 'en'].flatMap((l) => fs.readdirSync(path.join(root, 'pages', l)).filter((f) => f.endsWith('.html')).map((f) => `pages/${l}/${f}`))];
    const served = new Set(Object.values(content.trackPages));
    for (const f of files) {
        const html = fs.readFileSync(path.join(root, f), 'utf8');
        const lang = /(^|\/)en\//.test(f) ? 'en' : 'ar';
        if (html.includes('id="mobileMenu"')) assert.ok(html.includes(`/pages/${lang}/application.html`) || html.includes('application.html'), `${f}: the form's link`);
        for (const [, href] of html.matchAll(/href="([^"#?]+\.html)(?:[?#][^"]*)?"/g)) {
            if (/^https?:/.test(href)) continue;
            const target = href.startsWith('/') ? path.join(root, href) : path.join(root, path.dirname(f), href);
            assert.ok(fs.existsSync(target) || served.has(path.basename(target)), `${f} → ${href}`);
        }
    }
});
