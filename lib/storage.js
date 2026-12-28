const crypto = require('crypto');
const StoredFile = require('../models/StoredFile');
const grid = require('./gridStore');

// Where uploaded documents live: in the database. New files (9 Dec 2026) go to GridFS ("grid:<id>"),
// which has no size ceiling; older ones stay as one record each ("mongo:<id>", 4MB at most then).
// On the server the database is on the same disk, and Hostinger's weekly backup copies it.

const ALLOWED = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx'
};
// (23 Dec 2026) 50 MB: a file is held in memory while it is saved, and a few very large ones at once
// could restart the site. Every upload route uses this number; nginx allows a little more.
const MAX_BYTES = 50 * 1024 * 1024;

// File signatures, so a renamed file cannot pass as a PDF or image
function sniff(buf) {
    if (buf.subarray(0, 4).toString() === '%PDF') return 'application/pdf';
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
    if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    return null;
}

function validate(buffer, declaredType) {
    if (!buffer || !buffer.length) return 'The file is empty.';
    if (buffer.length > MAX_BYTES) return 'The file is too large.';
    const actual = sniff(buffer);
    if (!actual || !ALLOWED[actual]) return 'Only PDF, JPG, PNG, WEBP and DOCX files are allowed.';
    if (declaredType && ALLOWED[declaredType] && declaredType !== actual) return 'The file type does not match its content.';
    return null;
}

async function put(buffer, { filename } = {}) {
    const mimetype = sniff(buffer);
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const id = await grid.save(buffer, { filename: filename || `file.${ALLOWED[mimetype] || 'bin'}`, contentType: mimetype, metadata: { sha256, kind: 'document' } });
    return { key: `grid:${id}`, mimetype, size: buffer.length, sha256 };
}

async function get(key) {
    const [driver, id] = String(key).split(':');
    if (driver === 'grid') {
        const f = await grid.info(id);
        if (!f) return null;
        return { data: await grid.read(id), mimetype: (f.metadata && f.metadata.contentType) || f.contentType, size: f.length };
    }
    if (driver === 'mongo') {
        const doc = await StoredFile.findById(id).lean();
        if (!doc) return null;
        if (!doc.data) return null;
        return { data: Buffer.from(doc.data.buffer || doc.data), mimetype: doc.mimetype, size: doc.size };
    }
    throw new Error(`Unknown storage driver: ${driver}`);
}

// Deletes a stored file for good (a deleted account's documents)
async function remove(key) {
    const [driver, id] = String(key || '').split(':');
    if (!/^[a-f\d]{24}$/i.test(id || '')) return;
    if (driver === 'grid') { if (await grid.info(id)) await grid.remove(id); }
    else if (driver === 'mongo') await StoredFile.deleteOne({ _id: id });
}

module.exports = { put, get, remove, validate, sniff, ALLOWED, MAX_BYTES };
