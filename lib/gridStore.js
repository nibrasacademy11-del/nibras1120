// Large files in the database (9 Dec 2026): MongoDB's GridFS keeps a file of any size in chunks,
// where a single record stops at 16 MB. Used for website media (images and brochures at their full
// quality) and for customer documents. The database sits on the server's disk and is in its backups.
const mongoose = require('mongoose');
const { Readable } = require('stream');

const BUCKET = 'uploads';

function bucket() {
    const db = mongoose.connection.db;
    if (!db) throw new Error('Database not connected');
    return new mongoose.mongo.GridFSBucket(db, { bucketName: BUCKET });
}

const toId = (id) => (id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(String(id)));

// Saves a buffer; resolves with the new file's id
function save(buffer, { filename = 'file', contentType = 'application/octet-stream', metadata = {} } = {}) {
    return new Promise((resolve, reject) => {
        const up = bucket().openUploadStream(filename, { contentType, metadata: { contentType, ...metadata } });
        Readable.from(buffer).pipe(up).on('error', reject).on('finish', () => resolve(up.id));
    });
}

async function info(id) {
    const files = await bucket().find({ _id: toId(id) }).limit(1).toArray();
    return files[0] || null;
}

// The whole file in memory (customer documents and receipts, which are small)
async function read(id) {
    const chunks = [];
    await new Promise((resolve, reject) => {
        bucket().openDownloadStream(toId(id)).on('data', (c) => chunks.push(c)).on('error', reject).on('end', resolve);
    });
    return Buffer.concat(chunks);
}

// Streams a file to the response, with Range support so big PDFs and videos open quickly
async function stream(id, req, res, { contentType, cache } = {}) {
    const f = await info(id);
    if (!f) return false;
    const size = f.length;
    res.setHeader('Content-Type', contentType || (f.metadata && f.metadata.contentType) || f.contentType || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    if (cache) res.setHeader('Cache-Control', cache);
    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    let start = 0;
    let end = size - 1;
    if (range && size > 0) {
        start = range[1] ? parseInt(range[1], 10) : Math.max(0, size - parseInt(range[2], 10));
        end = range[1] && range[2] ? Math.min(parseInt(range[2], 10), size - 1) : size - 1;
        if (start > end || start >= size) {
            res.status(416).setHeader('Content-Range', `bytes */${size}`);
            res.end();
            return true;
        }
        res.status(206).setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    }
    res.setHeader('Content-Length', size ? end - start + 1 : 0);
    if (req.method === 'HEAD' || size === 0) { res.end(); return true; }
    await new Promise((resolve) => {
        const s = bucket().openDownloadStream(toId(id), { start, end: end + 1 });
        s.on('error', () => { if (!res.headersSent) res.status(500); res.end(); resolve(); });
        s.on('end', resolve);
        s.pipe(res);
    });
    return true;
}

async function remove(id) {
    try { await bucket().delete(toId(id)); } catch (e) { /* already gone */ }
}

module.exports = { save, info, read, stream, remove, BUCKET };
