// A report as a PDF on the academy's paper (29 Dec 2026): the band and the logo, the totals, and a
// table that goes on over as many A4 pages as it needs. Made at the moment of the download and sent;
// nothing is stored. The text is real text (it can be searched and copied), not a picture.
//
// Arabic is shaped by the font (fontkit, inside pdfkit); the order of a line that mixes Arabic,
// numbers and Latin is worked out here (bidi-js). No tax, signature or stamp (28 Dec 2026).

const path = require('path');
const PDFDocument = require('pdfkit');
const bidi = require('bidi-js')();

const FONT_DIR = path.join(__dirname, '../assets/fonts/pdf');
const LOGO = path.join(__dirname, '../assets/img/logo.png');
const FONTS = { ar: 'almarai-400.ttf', AR: 'almarai-700.ttf', la: 'figtree-400.ttf', LA: 'figtree-700.ttf' };
const C = { wine: '#5a020e', gold: '#c2933f', sand: '#ead9bb', ink: '#241a1c', mute: '#75676a', line: '#e6dcd0', soft: '#faf5ec', pale: '#ecd3a0' };
const M = 34;              // the side margin
const ARABIC = /[\u0590-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/;
const breathe = () => new Promise((r) => setImmediate(r));

// ---- text: runs of one font and one direction, placed from left to right ----
function writer(doc) {
    const fonts = {};
    for (const [k, file] of Object.entries(FONTS)) { doc.registerFont(k, path.join(FONT_DIR, file)); doc.font(k);
        const f = (fonts[k] = doc._font);
        // the same words come back on every row: each is shaped once
        const shape = f.layoutRun.bind(f);
        const seen = new Map();
        f.layoutRun = (s, features) => { let r = seen.get(s); if (!r) { r = shape(s, features); if (seen.size < 30000) seen.set(s, r); } return r; };
    }
    const has = (k, ch) => fonts[k].font.hasGlyphForCodePoint(ch.codePointAt(0));
    const widths = new Map();
    const runWidth = (k, s) => {
        const id = k + s;
        let w = widths.get(id);
        if (w === undefined) { w = fonts[k].widthOfString(s, 1000, []) / 1000; if (widths.size < 50000) widths.set(id, w); }
        return w;
    };
    // characters neither font can draw (emoji and the like) are left out
    const clean = (s) => [...String(s).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u061c\ufe0f]/g, '').replace(/\s+/g, ' ')].filter((ch) => ch.length === 1 && (has('ar', ch) || has('la', ch))).join('');
    const memo = new Map();
    function runs(text, bold, rtl) {
        const id = `${bold ? 1 : 0}${rtl ? 1 : 0}${text}`;
        if (memo.has(id)) return memo.get(id);
        const levels = bidi.getEmbeddingLevels(text, rtl ? 'rtl' : 'ltr');
        const order = bidi.getReorderedIndices(text, levels);
        const mirrored = bidi.getMirroredCharactersMap(text, levels.levels);
        const out = [];
        let run = null;
        for (const i of order) {
            const ch = mirrored.get(i) || text[i];
            const arabic = ARABIC.test(ch) && has('ar', ch);
            const font = arabic ? (bold ? 'AR' : 'ar') : (bold ? 'LA' : 'la');
            if (!run || run.font !== font) { run = { font, arabic, s: '' }; out.push(run); }
            run.s = arabic ? ch + run.s : run.s + ch;   // an Arabic run is given in reading order: the font reverses it
        }
        let w = 0;
        for (const r of out) { r.w = runWidth(r.font, r.s); w += r.w; }
        const line = { out, w };
        if (memo.size < 50000) memo.set(id, line);
        return line;
    }
    const dirOf = (text, base) => (ARABIC.test(text) ? true : /[A-Za-z0-9]/.test(text) ? false : base);
    const width = (text, size, bold) => runs(text, bold, dirOf(text, true)).w * size;
    function line(text, x, y, w, { size, bold, color = C.ink, align = 'right', ltr }) {
        const l = runs(text, bold, !ltr && dirOf(text, true));
        const wide = l.w * size;
        let at = align === 'right' ? x + w - wide : align === 'center' ? x + (w - wide) / 2 : x;
        doc.fillColor(color).fontSize(size);
        for (const r of l.out) {
            // one baseline for both fonts
            const f = fonts[r.font];
            doc.font(r.font).text(r.s, at, y + size * 0.95 - (f.ascender / 1000) * size, { lineBreak: false, features: [] });
            at += r.w * size;
        }
    }
    // Lines no wider than w, broken between words; a word that is wider than the column is cut
    function wrap(text, size, bold, w) {
        if (!text) return [];
        if (width(text, size, bold) <= w) return [text];
        const lines = [];
        let now = '';
        const put = (word) => {
            const next = now ? `${now} ${word}` : word;
            if (width(next, size, bold) <= w) { now = next; return; }
            if (now) { lines.push(now); now = ''; }
            let rest = word;
            while (rest.length > 1 && width(rest, size, bold) > w) {
                let n = rest.length - 1;
                while (n > 1 && width(rest.slice(0, n), size, bold) > w) n -= 1;
                lines.push(rest.slice(0, n));
                rest = rest.slice(n);
            }
            now = rest;
        };
        text.split(' ').forEach(put);
        if (now) lines.push(now);
        return lines;
    }
    return { clean, width, line, wrap };
}

// How wide each column is: what its words need, then the rest shared by the columns with long text
function columnWidths(t, columns, rows, avail, size, pad) {
    const sample = rows.length > 600 ? rows.filter((_, i) => i % Math.ceil(rows.length / 600) === 0) : rows;
    const need = columns.map((c, i) => {
        const head = c.label.split(' ').reduce((a, w) => Math.max(a, t.width(w, size, true)), 0);
        let full = Math.max(head, Math.min(t.width(c.label, size, true), 70));
        let least = head;
        for (const r of sample) {
            const v = r[i];
            if (!v) continue;
            const w = t.width(v, size, false) * (c.num ? 1.06 : 1);
            full = Math.max(full, w);
            least = Math.max(least, c.solid ? w : v.split(' ').reduce((a, x) => Math.max(a, t.width(x, size, false)), 0));
        }
        return { full: full + pad * 2 + 0.5, least: Math.min(least, c.solid ? 200 : 130) + pad * 2 + 0.5 };
    });
    const sum = (k) => need.reduce((a, n) => a + n[k], 0);
    if (sum('least') > avail) return size > 6 ? null : need.map((n) => (n.least * avail) / sum('least'));
    if (sum('full') <= avail) { const extra = avail - sum('full'); return need.map((n) => n.full + (extra * n.full) / sum('full')); }
    // give every column its least, then share what is left by how much more each one wants
    const left = avail - sum('least');
    const want = need.map((n) => Math.sqrt(n.full - n.least));
    const all = want.reduce((a, b) => a + b, 0) || 1;
    const out = need.map((n, i) => n.least + Math.min((left * want[i]) / all, n.full - n.least));
    const spare = avail - out.reduce((a, b) => a + b, 0);
    return out.map((w, i) => w + (spare * want[i]) / all);
}

/* spec: { lang, landscape, title, subtitle (the other language), facts: [[label, value]], cards: [{ label, value, unit, main }],
           columns: [{ label, num, solid }], rows: [[text]], empty, academy, footer } -> Promise<Buffer> */
async function buildReportPdf(spec) {
    const rtl = spec.lang !== 'en';
    const start = rtl ? 'right' : 'left';
    const end = rtl ? 'left' : 'right';
    const a = spec.academy || {};
    const doc = new PDFDocument({ size: 'A4', layout: spec.landscape ? 'landscape' : 'portrait', margin: 0, bufferPages: true, autoFirstPage: false, lang: rtl ? 'ar' : 'en', displayTitle: true, info: { Title: spec.title, Author: a.nameAr || 'Nibras Academy', Creator: 'Nibras Academy' } });
    const chunks = [];
    const finished = new Promise((resolve, reject) => { doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
    const W = spec.landscape ? 841.89 : 595.28;
    const H = spec.landscape ? 595.28 : 841.89;
    doc.addPage();
    const t = writer(doc);
    const side = (x, w) => (rtl ? W - x - w : x);       // x counted from where reading starts
    const clean = (v) => t.clean(v == null ? '' : v);
    const inner = W - M * 2;
    const tall = !spec.landscape;    // an upright page writes its foot on two lines
    const foot = tall ? 47 : 35;
    const low = H - 27 + (tall ? 3 : 0);
    const bottom = H - foot - 9;

    // ---- first page: the band of the logo, its lines and the squares that rise from the book ----
    const k = 0.62;
    doc.save();
    if (rtl) doc.scale(W / 794, k); else doc.translate(W, 0).scale(-W / 794, k);
    doc.path('M0 0H794V146C640 176 470 100 0 128Z').fill(C.sand);
    doc.path('M0 0H794V138C640 168 470 94 0 121Z').fill(C.gold);
    doc.path('M0 0H794V133C640 163 470 90 0 116Z').fill(C.wine);
    doc.restore();
    for (const [x, y, s, c] of [[30, 26, 22, C.gold], [60, 14, 12, '#f6ead4'], [62, 38, 16, '#a03444'], [88, 26, 9, C.gold], [92, 50, 11, '#f6ead4'], [112, 16, 13, '#a03444'], [116, 42, 7, C.gold], [136, 30, 6, '#f6ead4'], [150, 18, 5, C.gold]]) {
        const q = s * 0.75;
        doc.rect(rtl ? x * 0.75 : W - x * 0.75 - q, y * 0.75, q, q).fill(c);
    }
    const logo = doc.openImage(LOGO);
    doc.circle(side(M, 62) + 31, 43, 31).fill('#fff');
    doc.image(logo, side(M + 2.5, 57), 14.5, { width: 57, height: 57 });
    const names = [[clean(a.nameAr), 15, '#fff', true], [clean(a.nameEn), 8.6, C.pale, false]];
    if (!rtl) names.reverse().forEach((n, i) => { n[1] = i ? 10 : 13; n[2] = i ? C.pale : '#fff'; n[3] = !i; });
    names.forEach(([s, size, color, bold], i) => t.line(s, side(M + 76, 330), 24 + i * 23, 330, { size, bold, color, align: start }));

    let y = 112;
    // the title, and at the other side what the report covers
    const facts = (spec.facts || []).map(([l, v]) => [clean(l), clean(v)]).filter(([, v]) => v);
    const boxW = facts.map(([l, v]) => Math.min(Math.max(t.width(l, 7.6, false), t.width(v, 9.6, true)) + 22, inner * 0.36));
    let at = inner - boxW.reduce((s, w) => s + w, 0);
    const oneRow = at > t.width(clean(spec.title), 21, true) + 16;
    t.line(clean(spec.title), side(M, inner), y, inner, { size: 21, bold: true, color: C.wine, align: start });
    t.line(clean(spec.subtitle), side(M, inner), y + 27, inner, { size: 9.5, color: C.gold, align: start });
    if (facts.length) {
        const top = oneRow ? y + 1 : y + 48;
        if (!oneRow) at = 0;
        const all = boxW.reduce((s, w) => s + w, 0);
        const fit = Math.min(1, inner / all);
        doc.roundedRect(side(M + at, all * fit), top, all * fit, 36, 7).lineWidth(1).strokeColor(C.gold).stroke();
        facts.forEach(([l, v], i) => {
            const w = boxW[i] * fit;
            const x = side(M + at, w);
            t.line(l, x, top + 6, w, { size: 7.6, color: C.mute, align: 'center' });
            let size = 9.6;
            while (size > 6 && t.width(v, size, true) > w - 8) size -= 0.4;
            t.line(v, x, top + 18, w, { size, bold: true, color: i ? C.ink : C.wine, align: 'center' });
            if (i) { const edge = rtl ? x + w : x; doc.moveTo(edge, top).lineTo(edge, top + 36).lineWidth(0.6).strokeColor(C.line).stroke(); }
            at += w;
        });
        y = oneRow ? y : top - 1;
    }
    y += 50;

    // the totals
    const cards = spec.cards || [];
    if (cards.length) {
        const per = Math.min(cards.length, spec.landscape ? 5 : 4);
        const w = Math.min((inner - (per - 1) * 9) / per, 190);
        cards.forEach((c, i) => {
            const row = Math.floor(i / per);
            const x = side(M + (i % per) * (w + 9), w);
            const top = y + row * 53;
            doc.roundedRect(x, top, w, 45, 8).lineWidth(0.8).fillAndStroke(c.main ? C.wine : '#fff', c.main ? C.wine : C.line);
            t.line(clean(c.label), x + 12, top + 8, w - 24, { size: 8.2, color: c.main ? C.pale : C.mute, align: start });
            const color = c.main ? '#fff' : C.ink;
            const unit = clean(c.unit || '');
            let size = 15;
            while (size > 8 && t.width(c.value, size, true) + (unit ? t.width(unit, size * 0.62, false) + 4 : 0) > w - 24) size -= 0.5;
            const vw = t.width(c.value, size, true);
            t.line(c.value, x + 12, top + 21, w - 24, { size, bold: true, color, align: start });
            if (unit) { const uw = t.width(unit, size * 0.62, false); t.line(unit, rtl ? x + w - 12 - vw - 4 - uw : x + 12 + vw + 4, top + 21 + size * 0.36, uw, { size: size * 0.62, color, align: 'left' }); }
        });
        y += Math.ceil(cards.length / per) * 53 + 6;
    }

    // ---- the table ----
    const columns = spec.columns.map((c) => ({ ...c, label: clean(c.label) }));
    const rows = [];
    for (let i = 0; i < spec.rows.length; i += 1) { rows.push(spec.rows[i].map(clean)); if (i % 500 === 499) await breathe(); }
    if (!rows.length) {
        doc.roundedRect(M, y + 4, inner, 64, 10).fill(C.soft);
        t.line(clean(spec.empty), M, y + 28, inner, { size: 12, color: C.mute, align: 'center' });
    } else {
        const pad = 5;
        let size = columns.length > 8 ? 8 : columns.length > 6 ? 8.6 : 9.6;
        let widths = null;
        while (!widths) { widths = columnWidths(t, columns, rows, inner, size, pad); if (!widths) size -= 0.3; }
        const lh = size * 1.62;
        const xs = [];
        widths.reduce((x, w, i) => { xs[i] = side(M + x, w); return x + w; }, 0);
        const heads = columns.map((c, i) => t.wrap(c.label, size, true, widths[i] - pad * 2));
        const headH = Math.max(...heads.map((h) => h.length)) * lh + 11;
        const put = (lines, i, top, h, opts) => lines.forEach((s, n) => t.line(s, xs[i] + pad, top + (h - lines.length * lh) / 2 + n * lh + size * 0.2, widths[i] - pad * 2, { size, align: columns[i].num ? 'center' : start, ...opts }));
        const head = () => {
            doc.path(`M${M} ${y + headH}V${y + 7}Q${M} ${y} ${M + 7} ${y}H${M + inner - 7}Q${M + inner} ${y} ${M + inner} ${y + 7}V${y + headH}Z`).fill(C.wine);
            heads.forEach((h, i) => put(h, i, y, headH, { bold: true, color: '#fff' }));
            y += headH;
        };
        const nextPage = () => {
            doc.addPage();
            doc.rect(0, 0, W, 40).fill(C.wine);
            doc.rect(0, 40, W, 2.6).fill(C.gold);
            doc.circle(side(M, 28) + 14, 20, 14).fill('#fff');
            doc.image(logo, side(M + 1, 26), 7, { width: 26, height: 26 });
            t.line(clean(spec.title), side(M + 38, inner - 38), 13, inner - 38, { size: 11.5, bold: true, color: '#fff', align: start });
            if (facts[0]) t.line(facts[0][1], M, 14, inner, { size: 9, color: C.pale, align: end });
            y = 58;
        };
        head();
        for (let n = 0; n < rows.length; n += 1) {
            const cells = rows[n].map((v, i) => t.wrap(v, size, false, widths[i] - pad * 2));
            const h = Math.max(1, ...cells.map((c) => c.length)) * lh + 7;
            if (y + h > bottom) { nextPage(); head(); await breathe(); }
            if (n % 2) doc.rect(M, y, inner, h).fill(C.soft);
            cells.forEach((c, i) => put(c, i, y, h, { bold: !!columns[i].strong }));
            y += h;
            doc.moveTo(M, y).lineTo(M + inner, y).lineWidth(0.5).strokeColor(C.line).stroke();
            if (n % 40 === 39) await breathe();
        }
    }

    // ---- the foot of every page ----
    const contacts = [a.address, a.phone, a.email, a.website].map(clean).filter(Boolean);
    const pages = doc.bufferedPageRange().count;
    for (let p = 0; p < pages; p += 1) {
        doc.switchToPage(p);
        doc.moveTo(M, H - foot).lineTo(W - M, H - foot).lineWidth(0.6).strokeColor(C.line).stroke();
        doc.rect(0, H - 8, W, 8).fill(C.wine);
        doc.rect(0, H - 8, W, 2.2).fill(C.gold);
        t.line(clean(spec.footer), M, low, inner, { size: 7.6, color: C.mute, align: start, ltr: !rtl });
        t.line(rtl ? `صفحة ${p + 1} من ${pages}` : `Page ${p + 1} of ${pages}`, M, low, inner, { size: 7.6, color: C.mute, align: end });
        const ws = contacts.map((c) => t.width(c, 7.6, false));
        let x = (W - ws.reduce((s, w) => s + w, 0) - (contacts.length - 1) * 14) / 2;
        const list = rtl ? contacts.map((c, i) => [c, ws[i]]).reverse() : contacts.map((c, i) => [c, ws[i]]);
        list.forEach(([c, w], i) => { t.line(c, x, H - foot + 8, w, { size: 7.6, color: C.mute, align: 'left' }); x += w; if (i < list.length - 1) doc.rect(x + 5.5, H - foot + 13, 3, 3).fill(C.gold); x += 14; });
    }
    doc.end();
    return finished;
}

module.exports = { buildReportPdf };
