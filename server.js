// Local runs use .env.development (the test database) when it exists, so nothing written while
// developing reaches the live data in .env. The server (Hostinger VPS) has only .env.
const devEnv = require('path').join(__dirname, '.env.development');
if (process.env.NODE_ENV !== 'production' && require('fs').existsSync(devEnv)) {
    require('dotenv').config({ path: devEnv, quiet: true });
    console.log('Environment: .env.development');
} else {
    require('dotenv').config({ quiet: true });
}
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { getJwtSecret } = require('./middleware/auth');

// Global error handlers - prevent server crashes
process.on('unhandledRejection', (err) => {
    console.error('UNHANDLED REJECTION:', err?.message || err);
});
process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION:', err?.message || err);
});

// Connect Database
connectDB()
    // the website's first articles, added once (lib/starterArticles.js)
    .then(() => require('./lib/starterArticles').plant().catch((err) => console.error('Starter articles:', err.message)))
    .catch((err) => console.error('Initial MongoDB connection error:', err.message));

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';
const SITE_URL = (process.env.SITE_URL || 'https://www.nibras-ac.com').replace(/\/$/, '');

// nginx sits in front of the app on the server, so req.ip and req.protocol come from its headers
app.set('trust proxy', 1);
app.disable('x-powered-by');

// CORS - the site and API share an origin; only known origins may call with credentials
const allowedOrigins = [
    'https://nibras-ac.com',
    'https://www.nibras-ac.com',
    process.env.FRONTEND_URL
].filter(Boolean);
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.includes(origin) || !isProd)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

// Security headers. Pages still use inline scripts and handlers, so scripts allow 'unsafe-inline';
// the policy still blocks foreign script hosts, plugins, framing and form posts to other sites.
const CSP = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
    "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'"
].join('; ');
app.use((req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
});

// Init middleware
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use((req, res, next) => {
    // Express 5 leaves req.body undefined when a request has no body
    if (req.body === undefined) req.body = {};
    next();
});
// no database operators in any request (middleware/noOperators.js)
app.use(require('./middleware/noOperators').noOperators);
app.use(cookieParser());
// which advertisement a visitor came from (lib/adSource.js, 23 Dec 2026)
const adSource = require('./lib/adSource');
app.use(adSource.remember);

// ---- www / staff / cms: one deployment, three addresses (lib/zones.js) ----
const zones = require('./lib/zones');
app.use((req, res, next) => {
    const zone = zones.zoneOf(req);
    req.zone = zone;
    if (zone !== 'staff' && zone !== 'cms') return next();
    const p = req.path;
    if (p === '/' || p === '/index.html') return res.redirect(302, zone === 'cms' ? '/portal/website' : '/portal/');
    // The public site lives on www; the forgot/reset-password pages stay, so staff reset on staff.*
    const publicPage = (/^\/(pages|en|programs|r|a|articles|pay)\//.test(p) || p === '/articles') && !/(forgot|reset)-password\.html$/.test(p) && p !== '/pages/404.html';
    if (publicPage || p === '/sitemap.xml' || p === '/llms.txt') return res.redirect(301, zones.urls(req).site + req.originalUrl);
    next();
});
app.use('/api', (req, res, next) => {
    if (zones.apiAllowed(req.zone, req.method, req.originalUrl.split('?')[0])) return next();
    res.status(403).json({ message: 'العملية دي مش متاحة من العنوان ده. / Not available on this address.', code: 'WRONG_PORTAL' });
});

// ---- Articles (5 Dec 2026): the list at /articles, each one at /articles/<name>, filled on the server ----
app.get(['/articles', '/en/articles'], (req, res) => res.sendFile(path.join(__dirname, 'pages', req.path.startsWith('/en/') ? 'en' : 'ar', 'articles.html')));
app.get(['/pages/ar/articles.html', '/pages/en/articles.html'], (req, res) => res.redirect(301, req.path.startsWith('/pages/en/') ? '/en/articles' : '/articles'));
// the empty frame an article is filled into is not a page of its own
app.get(['/pages/ar/article.html', '/pages/en/article.html'], (req, res) => res.redirect(301, req.path.startsWith('/pages/en/') ? '/en/articles' : '/articles'));
app.get(['/articles/:slug', '/en/articles/:slug'], async (req, res) => {
    const lang = req.path.startsWith('/en/') ? 'en' : 'ar';
    try {
        await connectDB();
        const a = await require('./controllers/articleController').published(req.params.slug);
        if (!a) return res.status(404).sendFile(path.join(__dirname, 'pages', '404.html'));
        const Article = require('./models/Article');
        Article.updateOne({ _id: a._id }, { $inc: { views: 1 } }).catch(() => {});
        const related = await Article.find({ status: 'published', _id: { $ne: a._id } }).select('titleAr titleEn slug excerptAr excerptEn image featured').sort({ featured: -1, publishedAt: -1 }).limit(3).lean();
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=120');
        res.type('html').send(seo.renderArticle(a, lang, related));
    } catch (err) {
        console.error('Article page failed:', err.message);
        res.status(503).type('text').send('Please try again shortly.');
    }
});

// ---- The programs page opened on one track (lib/catalogPages.js) ----
app.get(/^\/pages\/(ar|en)\/(masters|phd|diploma|pro_courses)\.html$/, async (req, res) => {
    const [lang, page] = [req.params[0], req.params[1]];
    let pathways;
    try {
        await connectDB();
        pathways = (await require('./controllers/siteController').content()).pathways;
    } catch (err) {
        console.error('Track page uses the built-in texts:', err.message);
    }
    res.setHeader('Cache-Control', 'public, max-age=0');
    res.type('html').send(require('./lib/catalogPages').render(lang, page, pathways));
});
// Two older pages that only pointed to the programs
app.get(/^\/pages\/(ar|en)\/(start|vocational)\.html$/, (req, res) => res.redirect(301, `/pages/${req.params[0]}/${req.params[1] === 'start' ? 'programs' : 'pro_courses'}.html`));

// ---- Programs at clean addresses, filled on the server (lib/seo.js, 24 Nov 2026) ----
const seo = require('./lib/seo');
async function visibleProgram(key) {
    const Course = require('./models/Course');
    await connectDB();
    const k = String(key || '').slice(0, 200);
    const byId = mongoose.Types.ObjectId.isValid(k) ? await Course.findById(k).lean() : null;
    const c = byId || await Course.findOne({ slug: k }).lean();
    return c && c.status !== 'hidden' ? c : null;
}
// The old address (program-detail.html?slug=...) moves to the clean one for good
app.get(['/pages/ar/program-detail.html', '/pages/en/program-detail.html'], async (req, res, next) => {
    const key = typeof req.query.slug === 'string' ? req.query.slug : typeof req.query.id === 'string' ? req.query.id : '';
    if (!key) return next();
    try {
        const c = await visibleProgram(key);
        if (!c) return next();
        res.redirect(301, seo.programPath(req.path.startsWith('/pages/en/') ? 'en' : 'ar', c.slug));
    } catch (err) {
        next();
    }
});
app.get(['/programs/:slug', '/en/programs/:slug'], async (req, res) => {
    const lang = req.path.startsWith('/en/') ? 'en' : 'ar';
    try {
        const c = await visibleProgram(req.params.slug);
        if (!c) return res.status(404).sendFile(path.join(__dirname, 'pages', '404.html'));
        if (c.slug !== req.params.slug) return res.redirect(301, seo.programPath(lang, c.slug));
        res.setHeader('Cache-Control', 'public, max-age=300');
        const plan = await require('./controllers/courseController').publicPlan(c).catch(() => null);
        res.type('html').send(seo.renderProgram(c, lang, plan));
    } catch (err) {
        console.error('Program page failed:', err.message);
        res.status(503).type('text').send('Please try again shortly.');
    }
});
// a staff member's personal sign-up link (lib/referral.js)
// the WhatsApp number of the staff member whose link the visitor came through (empty: the academy's)
app.get('/api/ref/contact', (req, res, next) => require('./modules/crm/staffContact').refContact(req, res).catch(next));
app.get(['/r/:code', '/r/:code/:where'], (req, res, next) => require('./lib/referral').landing(req, res).catch(next));
// the link of an advertisement
app.get('/a/:code', (req, res, next) => connectDB().then(() => adSource.landing(req, res)).catch(next));

// A payment link the team sent to a customer (29 Dec 2026): opens the payment page on that link
app.get(['/pay/:key', '/en/pay/:key'], (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.redirect(302, `/pages/${req.path.startsWith('/en/') ? 'en' : 'ar'}/payment.html?p=${/^[a-f0-9]{40}$/.test(req.params.key) ? req.params.key : ''}`);
});

// The phone app (29 Dec 2026): a short address to share, and the Android file itself
app.get(['/app', '/app/'], (req, res) => res.redirect(302, `/pages/${/^en\b/i.test(req.get('accept-language') || '') ? 'en' : 'ar'}/app.html`));
app.get('/download/nibras.apk', require('./lib/appFile').send);

app.get('/llms.txt', async (req, res) => {
    let courses = [];
    try {
        await connectDB();
        courses = await require('./models/Course').find({ status: { $ne: 'hidden' } }).select('slug titleAr titleEn type duration descriptionAr').sort({ type: 1, titleAr: 1 }).lean();
    } catch (err) {
        console.error('llms.txt programs skipped:', err.message);
    }
    res.type('text/plain; charset=utf-8').setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
    res.send(seo.llmsTxt(courses));
});

// Static Files (Explicit paths help Vercel include them in the build)
// Only public folders are served: never expose the project root, it holds the server code.
// Scripts are sent as application/javascript: that is the name nginx compresses on the server
const setHeaders = (res, file) => { if (/\.m?js$/.test(file)) res.setHeader('Content-Type', 'application/javascript; charset=utf-8'); };
const staticOptions = { maxAge: '1h', setHeaders };
app.use('/assets', express.static(path.join(__dirname, 'assets'), staticOptions));
app.use('/pages', express.static(path.join(__dirname, 'pages')));
app.use('/en', express.static(path.join(__dirname, 'en')));

// Management portals (React build in portal/dist). Hashed assets are cached, index.html never is,
// and every portal path returns index.html so the app's own router can show the page.
const portalDist = path.join(__dirname, 'portal', 'dist');
app.use('/portal/assets', express.static(path.join(portalDist, 'assets'), { maxAge: '365d', immutable: true, setHeaders }));
app.get(['/portal', '/portal/{*rest}'], (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(path.join(portalDist, 'index.html'), (err) => {
        if (err) res.status(503).type('text').send('The portal has not been built yet. Run: npm run build:portal');
    });
});

// Ensure Database is connected for all API requests
app.use('/api', async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (err) {
        console.error('API Database Connection Error:', err.message);
        return res.status(503).json({
            message: 'Database connection failed. Please try again shortly.',
            error: isProd ? undefined : err.message
        });
    }
});

// Health check endpoint for diagnostics and monitoring
app.get('/api/health', (req, res) => {
    const readyState = mongoose.connection.readyState;
    const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
    let authConfigured = true;
    try {
        getJwtSecret();
    } catch (e) {
        authConfigured = false;
    }
    res.json({
        status: readyState === 1 && authConfigured ? 'ok' : 'degraded',
        database: states[readyState] || 'unknown',
        authConfigured
    });
});

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api', require('./routes/certificateRoutes'));
app.use('/api', require('./routes/siteRoutes'));
app.use('/api/courses', require('./routes/courseRoutes'));
app.use('/api/articles', require('./routes/articleRoutes'));
app.use('/api/inquiries', require('./routes/inquiryRoutes'));
app.use('/api/pay', require('./routes/payRoutes'));
app.use('/api/v2', require('./routes/v2'));

// Unknown API paths answer in JSON
app.use('/api', (req, res) => {
    res.status(404).json({ message: 'Not found.' });
});

// Frontend entry points
app.get(['/', '/index.html'], (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/favicon.ico', (req, res) => res.sendFile(path.join(__dirname, 'assets/img/favicon.png')));
// The picture an iPhone puts on its home screen; it asks for these two names by itself
app.get(['/apple-touch-icon.png', '/apple-touch-icon-precomposed.png'], (req, res) => res.sendFile(path.join(__dirname, 'assets/img/apple-touch-icon.png'), { maxAge: '1d' }));
app.get('/logo.png', (req, res) => {
    res.sendFile(path.join(__dirname, 'assets/img/logo.png'));
});
app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nDisallow: /api/\nDisallow: /portal/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
});

// Public pages plus every visible program, in both languages
const SITEMAP_PAGES = ['about', 'programs', 'pro_courses', 'diploma', 'masters', 'phd', 'corporate', 'application', 'contact', 'verify', 'privacy', 'terms', 'refund', 'app', 'delete-account', 'accessibility'];
app.get('/sitemap.xml', async (req, res) => {
    const Course = require('./models/Course');
    // each page with its other language next to it (hreflang), programs with their last change
    const pairs = [['/', '/en/index.html'], ...SITEMAP_PAGES.map((p) => [`/pages/ar/${p}.html`, `/pages/en/${p}.html`])].map(([ar, en]) => ({ ar, en }));
    try {
        await connectDB();
        const courses = await Course.find({ status: { $ne: 'hidden' } }).select('slug updatedAt').lean();
        for (const c of courses) pairs.push({ ar: seo.programPath('ar', c.slug), en: seo.programPath('en', c.slug), lastmod: c.updatedAt });
        pairs.push({ ar: '/articles', en: '/en/articles' });
        const articles = await require('./models/Article').find({ status: 'published' }).select('slug updatedAt').lean();
        for (const a of articles) pairs.push({ ar: `/articles/${encodeURIComponent(a.slug)}`, en: `/en/articles/${encodeURIComponent(a.slug)}`, lastmod: a.updatedAt });
    } catch (err) {
        console.error('Sitemap programs skipped:', err.message);
    }
    const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const entry = (loc, p) => `  <url><loc>${x(SITE_URL + loc)}</loc>${p.lastmod ? `<lastmod>${new Date(p.lastmod).toISOString().slice(0, 10)}</lastmod>` : ''}<xhtml:link rel="alternate" hreflang="ar" href="${x(SITE_URL + p.ar)}"/><xhtml:link rel="alternate" hreflang="en" href="${x(SITE_URL + p.en)}"/></url>`;
    res.type('application/xml').setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${pairs.flatMap((p) => [entry(p.ar, p), entry(p.en, p)]).join('\n')}\n</urlset>\n`);
});

// Admin Initializer: creates the first admin only when credentials are provided by the environment
const User = require('./models/User');
const bcrypt = require('bcryptjs');
async function ensureAdmin() {
    try {
        const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
        const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
        if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;

        const existing = await User.findOne({ email: ADMIN_EMAIL });
        if (existing) return;

        const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
        const adminUser = new User({
            name: 'Admin',
            email: ADMIN_EMAIL,
            password: passwordHash,
            role: 'admin'
        });
        await adminUser.save();
        console.log('Default Admin created.');
    } catch (err) {
        console.error('Error creating default admin:', err.message);
    }
}
// Ensure admin is created once database connection is established
mongoose.connection.once('open', ensureAdmin);

// Everything else is a missing page
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, 'pages/404.html'));
});

// Global Error Handler - prevents crashes from uncaught errors in routes
app.use((err, req, res, next) => {
    console.error('Unhandled Error:', err?.message || err);
    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ message: 'الملف أكبر من المسموح (50 ميجا). / The file is larger than 50 MB.', code: 'TOO_LARGE' });
    }
    if (err.name === 'MulterError') {
        return res.status(400).json({ message: 'Invalid upload.' });
    }
    if (err.message === 'Only PDF files are allowed.') {
        return res.status(400).json({ message: 'Only PDF files are allowed.' });
    }
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
        return res.status(400).json({ message: 'Invalid request.' });
    }
    require('./lib/errorLog').logError({ source: 'server', error: err, route: `${req.method} ${req.originalUrl.split('?')[0]}`, status: 500, userAgent: req.get('user-agent') });
    res.status(500).json({ message: 'Internal server error.' });
});

// Tests import the app; the server starts it directly (npm start, pm2)
module.exports = app;

if (require.main === module) {
    // HOST=127.0.0.1 on the server: only nginx reaches the app
    app.listen(PORT, process.env.HOST || undefined, () => {
        console.log(`Nibras server running on http://localhost:${PORT}`);
    });
    // Reminders, Zoom attendance and due certificates, every hour (JOBS=off to stop them)
    require('./lib/scheduler').start();
}
