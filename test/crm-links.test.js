// Every address the server writes in an alert, and every link inside the portal, leads to a page that
// exists (28 Dec 2026); and the phone app knows a screen for every alert of the team.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const walk = (dir, ext) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`, ext) : e.name.endsWith(ext) ? [`${dir}/${e.name}`] : []));

const routes = [...read('portal/src/App.jsx').matchAll(/<Route path="([^"*]+)"/g)].map((m) => new RegExp(`^${m[1].replace(/:\w+/g, '[^/]+')}$`));
const clean = (s) => s.replace(/\$\{[^}]*\}/g, '6'.repeat(24)).split('?')[0];
const known = (p) => routes.some((r) => r.test(p.endsWith('/') && p !== '/' ? `${p}6` : p));   // '/customers/' + id

const alerts = [...walk('modules', '.js'), ...walk('lib', '.js')].flatMap((f) => [...read(f).matchAll(/link: (?:[^'`,\n]*\? )?(['`])(\/[^'`]*)\1(?: : (['`])(\/[^'`]*)\3)?/g)].flatMap((m) => [m[2], m[4]].filter(Boolean).map((link) => ({ f, link }))));
const CUSTOMER = /^\/(my-payments|my-certificates|my-lectures|pages\/)/;

test('every alert opens a page of the portal', () => {
    assert.ok(alerts.length > 35, `found ${alerts.length}`);
    for (const { f, link } of alerts) if (!link.startsWith('/pages/')) assert.ok(known(clean(link)), `${f}: ${link}`);
});

test('every link inside the portal opens a page of the portal', () => {
    let n = 0;
    for (const f of walk('portal/src', '.jsx')) {
        for (const m of read(f).matchAll(/(?:\bto=\{?|navigate\(|\[)(['"`])(\/[^'"`]*)\1/g)) {
            if (f.endsWith('App.jsx') || /^\/(api|pages)\//.test(m[2])) continue;
            n++;
            assert.ok(known(clean(m[2])), `${f}: ${m[2]}`);
        }
    }
    assert.ok(n > 40, `found ${n}`);
});

test('the phone app has a screen for every alert of the team', () => {
    const src = read('mobile/src/lib/links.ts').split('const STAFF')[1].split('const CUSTOMER')[0];
    const staff = [...src.matchAll(/\[\/\^\\\/([a-z-]+)/g), ...src.matchAll(/`\^\/([a-z-]+)\//g)].map((m) => m[1]);
    for (const { f, link } of alerts) {
        if (CUSTOMER.test(link) || link === '/') continue;
        assert.ok(staff.includes(link.split(/[/?]/)[1]), `${f}: ${link}`);
    }
});
