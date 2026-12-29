// The Android app, downloaded from the website itself (29 Dec 2026). The file is on the server and not
// in the code (APP_APK_FILE); without it the website offers no download.
const fs = require('fs');

let seen = { at: 0, file: null };
function info() {
    const file = process.env.APP_APK_FILE;
    if (!file) return null;
    if (Date.now() - seen.at > 60e3) {
        let size = 0;
        try { size = fs.statSync(file).size; } catch { size = 0; }
        seen = { at: Date.now(), file: size ? { url: '/download/nibras.apk', version: process.env.APP_LATEST_VERSION || '', mb: Math.round(size / 1048576) } : null };
    }
    return seen.file;
}

function send(req, res, next) {
    const f = info();
    if (!f) return next();
    res.sendFile(process.env.APP_APK_FILE, { headers: {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': `attachment; filename="nibras-${f.version || 'app'}.apk"`,
        'Cache-Control': 'public, max-age=0, must-revalidate'
    } }, (err) => { if (err && !res.headersSent) next(err); });
}

module.exports = { info, send };
