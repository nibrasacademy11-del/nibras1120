// Lighter copies of the website's pictures (23 Dec 2026). What was uploaded is never changed: a
// page asks for the width it shows (/api/media/<id>?w=800) and gets a WebP of that width, which
// looks the same and weighs a tenth. Each copy is made once and kept on the server's disk; if it
// cannot be made, or comes out heavier than the original, the original is sent.
const fs = require('fs');
const path = require('path');

const WIDTHS = [160, 480, 800, 1200, 1600];
const RESIZABLE = ['image/jpeg', 'image/png', 'image/webp'];
const DIR = process.env.MEDIA_CACHE_DIR || path.join(__dirname, '..', '.cache', 'media');
const QUALITY = 82;
const MAX_PIXELS = 100e6;

let sharp = null;
try {
    sharp = require('sharp');
    sharp.concurrency(1);   // the server has one processor: pictures wait their turn
    sharp.cache(false);
} catch (err) {
    console.error('Picture resizing is off:', err.message);
}

// The smallest kept width that covers the one asked for (0: send the original)
function widthFor(asked) {
    const n = Number(asked);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return WIDTHS.find((w) => w >= n) || WIDTHS[WIDTHS.length - 1];
}

const canResize = (mimetype) => Boolean(sharp) && RESIZABLE.includes(mimetype);
const fileOf = (id, width) => path.join(DIR, `${String(id).replace(/[^0-9a-f]/gi, '')}-${width}.webp`);

async function readCopy(id, width) {
    try { return await fs.promises.readFile(fileOf(id, width)); } catch (e) { return null; }
}

async function keepCopy(id, width, bytes) {
    try {
        await fs.promises.mkdir(DIR, { recursive: true });
        const tmp = `${fileOf(id, width)}.${process.pid}.${Math.random().toString(36).slice(2)}`;
        await fs.promises.writeFile(tmp, bytes);
        await fs.promises.rename(tmp, fileOf(id, width));
    } catch (e) { /* the disk refused it: the copy is still sent, and made again next time */ }
}

const making = new Map();
let queue = Promise.resolve();

// The copy's bytes, or null when the original should be sent. load() gives the original's bytes.
async function copy(id, width, load) {
    if (!sharp || !WIDTHS.includes(width)) return null;
    const kept = await readCopy(id, width);
    if (kept) return kept.length ? kept : null;   // an empty file marks «the original is lighter»
    const key = `${id}-${width}`;
    if (!making.has(key)) {
        const job = queue.then(async () => {
            const original = await load();
            if (!original || !original.length) return null;
            const out = await sharp(original, { limitInputPixels: MAX_PIXELS })
                .rotate()   // phones store the turn beside the picture; WebP copies lose that note
                .resize({ width, withoutEnlargement: true })
                .webp({ quality: QUALITY, smartSubsample: true })
                .toBuffer();
            const lighter = out.length < original.length;
            await keepCopy(id, width, lighter ? out : Buffer.alloc(0));
            return lighter ? out : null;
        }).catch((err) => {
            console.error(`Picture ${id} could not be resized:`, err.message);
            return null;
        }).finally(() => making.delete(key));
        making.set(key, job);
        queue = job;
    }
    return making.get(key);
}

// A deleted picture takes its copies with it
async function forget(id) {
    await Promise.all(WIDTHS.map((w) => fs.promises.unlink(fileOf(id, w)).catch(() => {})));
}

module.exports = { WIDTHS, widthFor, canResize, copy, forget, DIR };
