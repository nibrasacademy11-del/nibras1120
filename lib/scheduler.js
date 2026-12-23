// The hourly jobs on the server (Hostinger VPS): follow-up reminders, lecture reminders (the day
// before and an hour before), Zoom attendance and recordings, due certificates, and installment
// reminders. They run inside the app, at 5 minutes past every hour; every job sends each thing
// once, so a restart or a second run never repeats a message. JOBS=off turns them off.
// Every night after 3 (Cairo) the database is also copied to an encrypted file (lib/backup.js), by a
// separate program, so a large copy never slows the site.

const HOUR = 60 * 60 * 1000;
const state = { enabled: false, running: false, lastStart: null, lastEnd: null, lastResult: null, lastError: '' };
const BACKUP_HOUR = 3;
let backingUp = false;
let timer = null;

async function runOnce() {
    if (state.running) return null;
    state.running = true;
    state.lastStart = new Date();
    try {
        const mongoose = require('mongoose');
        if (mongoose.connection.readyState !== 1) await require('../config/db')();
        state.lastResult = await require('../modules/crm/homeController').runJobs();
        state.lastError = '';
        return state.lastResult;
    } catch (err) {
        state.lastError = String((err && err.message) || err).slice(0, 300);
        require('./errorLog').logError({ source: 'jobs', error: err, route: 'scheduler', status: 500 });
        return null;
    } finally {
        state.running = false;
        state.lastEnd = new Date();
    }
}

// The owner and the general manager are told when there is no backup: at most once for each subject
async function tellManagement(key, titleAr, bodyAr, titleEn, bodyEn) {
    const User = require('../models/User');
    const { notify } = require('../modules/crm/service');
    for (const u of await User.find({ role: { $in: require('./permissions').MANAGEMENT_ROLES }, status: 'active' }).select('_id').lean()) {
        await notify(u._id, { type: 'backup', titleAr, titleEn, bodyAr, bodyEn, link: '/system', dedupeKey: `${key}:${u._id}` });
    }
}

const passphraseSet = () => String(process.env.BACKUP_PASSPHRASE || '').length >= 16;

function runBackup() {
    return new Promise((resolve, reject) => {
        const { execFile } = require('child_process');
        const path = require('path');
        execFile(process.execPath, [path.join(__dirname, '..', 'tools', 'backup-now.js'), '--production', '--daily'],
            { cwd: path.join(__dirname, '..'), env: process.env, timeout: 60 * 60 * 1000, windowsHide: true },
            (err, stdout, stderr) => (err ? reject(new Error(String(stderr || err.message).trim().slice(0, 300))) : resolve(String(stdout).trim())));
    });
}

// One copy a day. Tried again every hour until the day has one.
async function dailyBackup(now = new Date()) {
    const backup = require('./backup');
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format(now));
    if (backingUp || hour < BACKUP_HOUR) return null;
    const day = backup.dayIn('Africa/Cairo', now);
    if (!passphraseSet()) {
        await tellManagement(`backup-off:${day.slice(0, 7)}`, 'النسخة الاحتياطية اليومية مش شغالة', 'محتاجة عبارة سر تتكتب في إعدادات السيرفر (BACKUP_PASSPHRASE). لحد ما تتكتب، النسخة الأسبوعية من Hostinger هي الوحيدة.',
            'The daily backup is off', 'It needs a passphrase in the server settings (BACKUP_PASSPHRASE). Until then the weekly Hostinger backup is the only one.');
        return null;
    }
    backingUp = true;
    try {
        if (backup.listDaily().some((f) => f.day === day)) return null;
        return await runBackup();
    } catch (err) {
        require('./errorLog').logError({ source: 'backup', error: err, route: 'scheduler', status: 500 });
        await tellManagement(`backup-failed:${day}`, 'النسخة الاحتياطية النهارده ما اتعملتش', `السبب: ${err.message}`.slice(0, 300), 'Today’s backup failed', `Reason: ${err.message}`.slice(0, 300));
        return null;
    } finally {
        backingUp = false;
    }
}

// What the system page shows about the copies
function backupStatus() {
    try {
        return { on: passphraseSet(), keep: require('./backup').KEEP, items: require('./backup').listDaily() };
    } catch (err) {
        return { on: false, keep: 0, items: [], error: err.message };
    }
}

// Milliseconds until the next hh:05
function untilNext(now = new Date()) {
    const next = new Date(now);
    next.setMinutes(5, 0, 0);
    if (next <= now) next.setTime(next.getTime() + HOUR);
    return next - now;
}

function start() {
    if (String(process.env.JOBS || '').toLowerCase() === 'off' || timer) return;
    state.enabled = true;
    const tick = () => {
        runOnce().then(() => dailyBackup()).catch((err) => require('./errorLog').logError({ source: 'backup', error: err, route: 'scheduler', status: 500 }));
        timer = setTimeout(tick, untilNext());
    };
    // the first run two minutes after a start (after a deploy, nothing waits a whole hour)
    timer = setTimeout(tick, Math.min(2 * 60 * 1000, untilNext()));
    timer.unref?.();
}

function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
    state.enabled = false;
}

const status = () => ({ ...state });

module.exports = { start, stop, runOnce, status, untilNext, dailyBackup, backupStatus };
