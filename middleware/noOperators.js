// Defence in depth (24 Nov 2026): no request may carry database operators. A key that starts
// with "$" (as in {"email": {"$ne": null}}) is dropped from the body and the query
// string before any route sees it, so a value meant to be text can never become a query.
function clean(value, depth = 0) {
    if (depth > 20 || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map((v) => clean(v, depth + 1));
    if (Buffer.isBuffer(value)) return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
        if (k.startsWith("$")) continue;
        out[k] = clean(v, depth + 1);
    }
    return out;
}

function noOperators(req, res, next) {
    if (req.body && typeof req.body === 'object') req.body = clean(req.body);
    if (req.query && typeof req.query === 'object') {
        const q = clean(req.query);
        // Express 5 makes req.query a getter; replace it so the cleaned copy is what routes read
        Object.defineProperty(req, 'query', { value: q, writable: true, configurable: true, enumerable: true });
    }
    next();
}

module.exports = { noOperators, clean };
