/* ============================================
   Nibras Academy - Frontend Script (API Version)
   ============================================ */

// Escapes anything from the database or the user before it enters innerHTML
function esc(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

// Only http(s) and same-site links may be placed in href attributes
function safeUrl(url) {
    const value = String(url || '').trim();
    return /^(https?:\/\/|\/)/i.test(value) ? esc(value) : '#';
}

// A picture uploaded from the portal is asked for in the width it is shown at: the server keeps
// lighter copies beside the original (lib/mediaSizes.js). The site's own pictures go as they are.
const MEDIA_WIDTHS = [160, 480, 800, 1200, 1600];
const isUpload = (url) => /^\/api\/media\/[0-9a-f]{24}$/.test(String(url || ''));
function picAttrs(url, sizes) {
    const src = safeUrl(url);
    if (!isUpload(url)) return `src="${src}"`;
    return `src="${src}?w=800" srcset="${MEDIA_WIDTHS.map((w) => `${src}?w=${w} ${w}w`).join(', ')}" sizes="${sizes}"`;
}
function setPic(img, url, sizes) {
    const t = document.createElement('template');
    t.innerHTML = `<img ${picAttrs(url, sizes)}>`;
    const next = t.content.firstElementChild;
    if (img.getAttribute('src') === next.getAttribute('src')) return;
    for (const a of ['sizes', 'srcset', 'src']) {
        if (next.hasAttribute(a)) img.setAttribute(a, next.getAttribute(a));
        else img.removeAttribute(a);
    }
}
const CARD_SIZES = '(max-width: 640px) 94vw, (max-width: 1100px) 46vw, 400px';

// Contact details for links the script builds; static pages carry the same values
const NIBRAS_CONTACT = { whatsapp: '201112220796', phone: '+20 111 222 0796', email: 'info@nibras-ac.com' };

function whatsappLink(text) {
    return `https://wa.me/${NIBRAS_CONTACT.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

// A visitor who came through a staff member's link (/r/<code>) reaches that person's own WhatsApp
// from every WhatsApp button on the site, when they have set one (9 Dec 2026). Otherwise the academy's.
const ACADEMY_WHATSAPP = NIBRAS_CONTACT.whatsapp;
function swapWhatsapp(a) {
    if (a.hasAttribute('data-service')) return;   // customer service itself (the bank transfer receipt)
    const href = a.getAttribute('href') || '';
    if (href.includes(`wa.me/${ACADEMY_WHATSAPP}`) && NIBRAS_CONTACT.whatsapp !== ACADEMY_WHATSAPP) {
        a.setAttribute('href', href.replace(`wa.me/${ACADEMY_WHATSAPP}`, `wa.me/${NIBRAS_CONTACT.whatsapp}`));
    }
}
(function initStaffWhatsapp() {
    if (!/(?:^|;\s*)nibras_ref_on=1/.test(document.cookie)) return;
    const apply = (number) => {
        if (!/^\d{10,15}$/.test(number || '')) return;
        NIBRAS_CONTACT.whatsapp = number;
        document.querySelectorAll('a[href*="wa.me/"]').forEach(swapWhatsapp);
    };
    // links the page builds later are fixed as they are clicked
    document.addEventListener('click', (e) => {
        const a = e.target && e.target.closest ? e.target.closest('a[href*="wa.me/"]') : null;
        if (a) swapWhatsapp(a);
    }, true);
    let cached = null;
    try { cached = JSON.parse(sessionStorage.getItem('nibras_ref_wa') || 'null'); } catch (e) { cached = null; }
    if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => apply(cached.n));
        else apply(cached.n);
        return;
    }
    fetch('/api/ref/contact', { credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : { whatsapp: '' }))
        .then((d) => {
            const n = String((d && d.whatsapp) || '');
            try { sessionStorage.setItem('nibras_ref_wa', JSON.stringify({ n, at: Date.now() })); } catch (e) { /* private mode */ }
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => apply(n));
            else apply(n);
        })
        .catch(() => {});
})();

document.addEventListener('DOMContentLoaded', () => {
    const isEN = document.documentElement.lang === 'en';
    cleanupDuplicateIds(['cartSidebar', 'cartOverlay', 'cartItems', 'cartTotal', 'cartBadge']);
    initLayout();
    initSiteContent(isEN);
    initCounters();
    initReveal();
    updateCartBadge();
    initContactPrefill();
    initFeaturedPrograms(isEN);
    initCheckout(isEN);
    initVerifyForm(isEN);
    initPublicAuth(isEN);
    updateNavAuth(isEN);
    initHeroVideo();
    initSpecialtyGallery();
});

// «Specialties» on the home page: each card shows the picture of the professional master's in
// that specialty, so changing the master's picture in the portal (Website → Programs) changes the
// card too. A master without its own picture keeps the specialty cover the card already shows.
// The card's link stays as it is. Several masters in one specialty: the one whose title names the
// card wins (MBA for Business Administration), then the featured one, then the first.
const SPECIALTY_CARD_TITLE = {
    business: 'إدارة الأعمال', leadership: 'القيادة', projects: 'المشروعات', finance: 'المحاسبة', ai: 'الذكاء الاصطناعي', health: 'الصحية'
};
async function initSpecialtyGallery() {
    const cards = [...document.querySelectorAll('.specialty-gallery .specialty-card')];
    if (!cards.length || typeof NIBRAS_SPECIALTIES === 'undefined') return;
    let masters;
    try { masters = (await apiFetch('/api/courses?type=master&limit=200&view=card')).courses || []; } catch (e) { return; }
    for (const card of cards) {
        const key = new URL(card.href, location.href).searchParams.get('specialty');
        const img = card.querySelector('img');
        if (!key || !img) continue;
        const mine = masters.filter((m) => specialtyOf(m).key === key);
        const named = SPECIALTY_CARD_TITLE[key];
        const pick = mine.find((m) => named && (m.titleAr || '').includes(named)) || mine.find((m) => m.featured) || mine[0];
        if (!pick) continue;
        setPic(img, coverOf(pick), '(max-width: 960px) 46vw, 400px');
    }
}

// The promo video at the top of the home page: plays silently on a loop (browsers only allow
// that), and one button starts it from the beginning with the voice-over.
function initHeroVideo() {
    const video = document.querySelector('[data-hero-video]');
    const button = document.querySelector('[data-hero-sound]');
    if (!video) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm) {
        video.preload = 'auto';
        video.play().catch(() => {});
    }
    if (!button) return;
    const label = button.querySelector('span');
    const icon = button.querySelector('i');
    const show = () => {
        const on = !video.muted && !video.paused;
        label.textContent = on ? button.dataset.on : button.dataset.off;
        icon.className = on ? 'fas fa-volume-high' : 'fas fa-volume-xmark';
        button.setAttribute('aria-pressed', String(on));
    };
    button.addEventListener('click', () => {
        if (!video.muted && !video.paused) {
            video.muted = true;
        } else {
            if (video.muted) video.currentTime = 0;
            video.muted = false;
            video.loop = false;
            video.play().catch(() => {});
        }
        show();
    });
    video.addEventListener('ended', () => {
        video.muted = true;
        video.loop = true;
        video.play().catch(() => {});
        show();
    });
    video.addEventListener('pause', show);
    video.addEventListener('play', show);
}



function initLayout() {
    const hamburger = document.getElementById('hamburger');
    const navLinks = document.getElementById('navLinks');
    const mobileMenu = document.getElementById('mobileMenu');
    const preloader = document.getElementById('preloader');

    if (preloader) {
        setTimeout(() => {
            preloader.style.opacity = '0';
            setTimeout(() => preloader.remove(), 500);
        }, 1000);
    }

    // Ensure mobile overlay backdrop exists in DOM
    let mobileOverlay = document.getElementById('mobileOverlay');
    if (!mobileOverlay) {
        mobileOverlay = document.createElement('div');
        mobileOverlay.id = 'mobileOverlay';
        mobileOverlay.className = 'mobile-overlay';
        document.body.appendChild(mobileOverlay);
    }

    function closeMobileMenu() {
        if (hamburger) hamburger.classList.remove('active');
        if (navLinks) navLinks.classList.remove('active');
        if (mobileMenu) mobileMenu.classList.remove('active');
        if (mobileOverlay) mobileOverlay.classList.remove('active');
        document.body.style.overflow = '';
    }

    function openMobileMenu() {
        if (hamburger) hamburger.classList.add('active');
        if (navLinks) navLinks.classList.add('active');
        if (mobileMenu) mobileMenu.classList.add('active');
        if (mobileOverlay) mobileOverlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function toggleMobileMenu() {
        if (mobileMenu && mobileMenu.classList.contains('active')) {
            closeMobileMenu();
        } else {
            openMobileMenu();
        }
    }

    if (hamburger) {
        hamburger.onclick = (e) => {
            e.stopPropagation();
            toggleMobileMenu();
        };
    }

    if (mobileOverlay) {
        mobileOverlay.onclick = () => {
            closeMobileMenu();
        };
    }

    if (mobileMenu) {
        // Prevent clicks inside drawer from bubbling to overlay
        mobileMenu.onclick = (e) => {
            e.stopPropagation();
        };

        // Add clean header with Close button (×) if not already present
        if (!mobileMenu.querySelector('.mobile-menu-header')) {
            const isEN = document.documentElement.lang === 'en';
            const brandTitle = isEN ? 'Nibras Academy' : 'أكاديمية نبراس';
            const logoImg = document.querySelector('.nav-logo img')?.getAttribute('src') || '/assets/img/logo-216.webp';
            const homeHref = isEN ? '/en/index.html' : '/index.html';

            const headerEl = document.createElement('div');
            headerEl.className = 'mobile-menu-header';
            headerEl.innerHTML = `
                <a href="${homeHref}" class="mobile-menu-brand">
                    <img src="${logoImg}" alt="${brandTitle}" />
                    <span>${brandTitle}</span>
                </a>
                <button class="mobile-close-btn" aria-label="إغلاق">&times;</button>
            `;
            mobileMenu.insertBefore(headerEl, mobileMenu.firstChild);

            const closeBtn = headerEl.querySelector('.mobile-close-btn');
            if (closeBtn) {
                closeBtn.onclick = (e) => {
                    e.stopPropagation();
                    closeMobileMenu();
                };
            }
        }

        // On a phone the language lives here, not in the top bar (29 Dec 2026)
        const barLang = document.querySelector('.nav-actions .lang-switch-btn');
        const menuList = mobileMenu.querySelector('ul');
        if (barLang && menuList && !menuList.querySelector('.lang-switch-btn')) {
            const item = document.createElement('li');
            item.className = 'mobile-lang';
            item.appendChild(barLang.cloneNode(true));
            menuList.insertBefore(item, document.getElementById('mobileNavAuth'));
        }

        // Close menu when any internal link or button is clicked
        mobileMenu.querySelectorAll('a').forEach(a => {
            a.addEventListener('click', () => {
                const href = a.getAttribute('href');
                if (!href || href.startsWith('#') || a.getAttribute('onclick')) {
                    closeMobileMenu();
                }
            });
        });
    }

    // Close mobile menu on Escape key press
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && mobileMenu && mobileMenu.classList.contains('active')) {
            closeMobileMenu();
        }
    });

    window.addEventListener('scroll', () => {
        const scrollTopBtn = document.getElementById('scrollTop');
        if (scrollTopBtn) scrollTopBtn.classList.toggle('show', window.scrollY > 400);
    }, { passive: true });

    const scrollTopBtn = document.getElementById('scrollTop');
    if (scrollTopBtn) {
        scrollTopBtn.onclick = () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        };
    }
}

// Counts each .counter up to its data-target once it scrolls into view
function initCounters(root = document) {
    const statNumbers = root.querySelectorAll('.counter');
    const format = (n) => n.toLocaleString('en-US');
    const animateCounter = (el) => {
        const target = parseInt(el.getAttribute('data-target'), 10);
        if (Number.isNaN(target)) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            el.textContent = format(target);
            return;
        }
        const duration = 1600;
        const startTime = performance.now();
        function update(now) {
            const progress = Math.min((now - startTime) / duration, 1);
            // Ease out so the last digits settle gently
            el.textContent = format(Math.round((1 - (1 - progress) ** 3) * target));
            if (progress < 1) requestAnimationFrame(update);
        }
        requestAnimationFrame(update);
    };

    const counterObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                animateCounter(entry.target);
                counterObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.5 });
    statNumbers.forEach((num) => counterObserver.observe(num));
}

function initReveal() {
    const items = document.querySelectorAll('.why-feature-card, .why-card, .step-card, .experience-pillar, .feature, .step, .specialty-card');
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('in');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12 });
    items.forEach((item) => {
        item.classList.add('reveal-on');
        observer.observe(item);
    });
}

function cleanupDuplicateIds(ids) {
    ids.forEach((id) => {
        const nodes = document.querySelectorAll(`#${id}`);
        if (nodes.length <= 1) return;
        nodes.forEach((node, index) => {
            if (index > 0) node.remove();
        });
    });
}

async function apiFetch(url, options = {}) {
    const response = await fetch(url, {
        credentials: 'include',
        ...options
    });
    let payload = {};
    try {
        payload = await response.json();
    } catch (e) {
        payload = {};
    }
    if (!response.ok) {
        const error = new Error(payload.message || 'Request failed');
        error.status = response.status;
        error.payload = payload;
        throw error;
    }
    return payload;
}

function formatAuthError(msg, isEN) {
    if (isEN) return msg || 'An unexpected error occurred.';
    if (!msg) return 'حدث خطأ غير متوقع، يرجى المحاولة مرة أخرى.';
    if (msg.includes('Invalid email or password')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    if (msg.includes('Server error during login')) return 'حدث خطأ في الخادم أثناء تسجيل الدخول. يرجى المحاولة لاحقاً.';
    if (msg.includes('Server error during registration')) return 'حدث خطأ في الخادم أثناء إنشاء الحساب. يرجى المحاولة لاحقاً.';
    if (msg.includes('Database connection')) return 'تعذر الاتصال بقاعدة البيانات حالياً، يرجى المحاولة بعد قليل.';
    if (msg.includes('This email is already registered')) return 'هذا البريد الإلكتروني مسجل بالفعل.';
    if (msg.includes('Email and password are required')) return 'البريد الإلكتروني وكلمة المرور مطلوبان.';
    if (msg.includes('Name, email and password are required')) return 'الاسم، البريد الإلكتروني وكلمة المرور مطلوبة.';
    if (msg.includes('Password must be at least')) return 'يجب ألا تقل كلمة المرور عن 8 أحرف.';
    if (msg.includes('valid email')) return 'يرجى إدخال بريد إلكتروني صحيح.';
    return msg;
}

// The customer's own page on the website
const profilePage = (isEN) => (isEN ? '/pages/en/profile.html' : '/pages/ar/profile.html');

// Where to go after signing in: a same-site ?next= link if one was given, otherwise the
// customer's profile (staff work in the management portal)
function afterLoginUrl(user, isEN) {
    const next = new URLSearchParams(window.location.search).get('next') || '';
    if (next.startsWith('/') && !next.startsWith('//')) return next;
    if (user && user.isStaff) return '/portal/';
    return profilePage(isEN);
}

// ---- the input rules (21 Nov 2026, assets/js/input-rules.js) ----
// Any field with data-rule="nameAr|nameEn|phone|nationalId|passport|email|digits": a wrong letter
// shows a message under it while typing, and leaving the field cleans it (Arabic digits become
// 0-9, extra spaces go, an English name gets its capitals). checkRules(form) before sending.
function ruleMessage(el, text) {
    let box = el.parentElement.querySelector(':scope > .rule-msg');
    if (!text) { if (box) box.remove(); el.removeAttribute('aria-invalid'); return; }
    if (!box) {
        box = document.createElement('small');
        box.className = 'rule-msg';
        el.insertAdjacentElement('afterend', box);
    }
    box.textContent = text;
    el.setAttribute('aria-invalid', 'true');
}
function ruleText(msg) { return document.documentElement.lang === 'en' ? msg.en : msg.ar; }
document.addEventListener('input', (e) => {
    const el = e.target;
    const kind = el && el.dataset && el.dataset.rule;
    if (!kind || !window.NibrasRules) return;
    const block = window.NibrasRules.blocks[kind];
    ruleMessage(el, block && block.test(el.value) ? ruleText(window.NibrasRules.MESSAGES[kind]) : '');
});
document.addEventListener('focusout', (e) => {
    const el = e.target;
    const kind = el && el.dataset && el.dataset.rule;
    if (!kind || !window.NibrasRules || !el.value) return;
    const r = window.NibrasRules.check(kind, el.value);
    if (r.ok) el.value = r.value;
    ruleMessage(el, r.ok ? '' : ruleText(r.message));
});
// true when every rule field of the form is right; otherwise shows the message and focuses it
function checkRules(form) {
    if (!window.NibrasRules || !form) return true;
    let first = null;
    form.querySelectorAll('[data-rule]').forEach((el) => {
        if (!el.value) return;
        const r = window.NibrasRules.check(el.dataset.rule, el.value);
        if (r.ok) { el.value = r.value; ruleMessage(el, ''); } else { ruleMessage(el, ruleText(r.message)); first = first || el; }
    });
    if (first) { first.focus(); return false; }
    return true;
}
window.checkRules = checkRules;

function initPublicAuth(isEN) {
    const registerForm = document.getElementById('registerForm');
    const loginForm = document.getElementById('loginForm');
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!checkRules(registerForm)) return;
            const name = (document.getElementById('regNameAr') || document.getElementById('regName'))?.value.trim();
            const nameEn = document.getElementById('regNameEn')?.value.trim() || '';
            const email = document.getElementById('regEmail')?.value.trim();
            const phone = document.getElementById('regPhone')?.value.trim();
            const password = document.getElementById('regPassword')?.value;
            const confirmPassword = document.getElementById('regConfirmPassword')?.value;
            if (password !== confirmPassword) {
                showToast(isEN ? 'Passwords do not match.' : 'كلمتا المرور غير متطابقتين.', true);
                return;
            }
            if (password.length < 8) {
                showToast(formatAuthError('Password must be at least', isEN) && (isEN ? 'Password must be at least 8 characters.' : 'يجب ألا تقل كلمة المرور عن 8 أحرف.'), true);
                return;
            }
            try {
                const data = await apiFetch('/api/auth/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ nameAr: name, nameEn, email, phone, password, lang: isEN ? 'en' : 'ar' })
                });
                showToast(isEN ? 'Account created. Check your email to confirm it.' : 'تم إنشاء الحساب. افتح إيميلك لتأكيده.');
                if (data.user && data.user.name) {
                    localStorage.setItem('nibras_user_name', data.user.name);
                }
                setTimeout(() => {
                    window.location.href = `${profilePage(isEN)}?welcome=1`;
                }, 900);
            } catch (error) {
                showToast(formatAuthError(error.message, isEN), true);
            }
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('loginEmail')?.value.trim();
            const password = document.getElementById('loginPassword')?.value;
            try {
                const data = await apiFetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                // Accounts with two-factor sign-in finish in the portal, which asks for the code
                if (data.twoFactorRequired) {
                    window.location.href = '/portal/';
                    return;
                }
                // Staff go straight into their portal, already signed in
                if (data.redirect) {
                    showToast(isEN ? 'Signed in. Opening the academy dashboard…' : 'تم تسجيل الدخول. جاري فتح لوحة الأكاديمية…');
                    window.location.href = data.redirect;
                    return;
                }
                showToast(isEN ? 'Login successful.' : 'تم تسجيل الدخول بنجاح.');
                if (data.user && data.user.name) {
                    localStorage.setItem('nibras_user_name', data.user.name);
                }
                setTimeout(() => {
                    window.location.href = afterLoginUrl(data.user, isEN);
                }, 500);
            } catch (error) {
                // Staff accounts sign in on staff.nibras-ac.com: say so and take them there
                if (error.payload && error.payload.code === 'WRONG_PORTAL' && error.payload.url) {
                    const parts = String(error.message).split(' / ');
                    showToast(isEN ? (parts[1] || parts[0]) : parts[0], true);
                    setTimeout(() => { window.location.href = error.payload.url; }, 1800);
                    return;
                }
                showToast(formatAuthError(error.message, isEN), true);
            }
        });
    }

    const forgotPasswordForm = document.getElementById('forgotPasswordForm');
    const resetPasswordForm = document.getElementById('resetPasswordForm');

    if (forgotPasswordForm) {
        forgotPasswordForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('forgotEmail').value.trim();
            const btn = forgotPasswordForm.querySelector('button');
            const originalText = btn.textContent;
            btn.textContent = isEN ? 'Sending...' : 'جاري الإرسال...';
            btn.disabled = true;
            try {
                await apiFetch('/api/auth/forgot-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, lang: isEN ? 'en' : 'ar' })
                });
                showToast(isEN ? 'If this email is registered, a reset link is on its way.' : 'إذا كان البريد مسجلاً لدينا، فسيصلك رابط إعادة التعيين.');
                forgotPasswordForm.reset();
            } catch (error) {
                showToast(error.message, true);
            } finally {
                btn.textContent = originalText;
                btn.disabled = false;
            }
        });
    }

    if (resetPasswordForm) {
        resetPasswordForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const password = document.getElementById('resetPassword').value;
            const confirmPassword = document.getElementById('resetConfirmPassword').value;
            
            if (password !== confirmPassword) {
                showToast(isEN ? 'Passwords do not match.' : 'كلمتا المرور غير متطابقتين.', true);
                return;
            }

            if (password.length < 8) {
                showToast(isEN ? 'Password must be at least 8 characters.' : 'يجب ألا تقل كلمة المرور عن 8 أحرف.', true);
                return;
            }

            const urlParams = new URLSearchParams(window.location.search);
            const token = urlParams.get('token');

            if (!token) {
                showToast(isEN ? 'Invalid or missing token.' : 'رابط الاستعادة غير صالح أو مفقود.', true);
                return;
            }

            try {
                await apiFetch('/api/auth/reset-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token, password, lang: isEN ? 'en' : 'ar' })
                });
                showToast(isEN ? 'Password updated successfully.' : 'تم تغيير كلمة المرور بنجاح.');
                setTimeout(() => window.location.href = 'login.html', 1500);
            } catch (error) {
                showToast(formatAuthError(error.message, isEN), true);
            }
        });
    }
}

function initVerifyForm(isEN) {
    const verifyForm = document.getElementById('verifyForm');
    if (!verifyForm) return;
    // The QR code on a certificate opens this page with ?code=NUMBER and verifies at once
    const codeFromLink = new URLSearchParams(window.location.search).get('code');
    if (codeFromLink && document.getElementById('certNumber')) {
        document.getElementById('certNumber').value = codeFromLink.slice(0, 60);
        setTimeout(() => verifyForm.requestSubmit(), 0);
    }

    verifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = document.getElementById('certNumber').value.trim();
        const resultDiv = document.getElementById('verifyResult');
        if (!code || !resultDiv) return;
        resultDiv.classList.remove('hidden');
        resultDiv.className = 'verify-result';
        resultDiv.innerHTML = `
            <div class="verify-head">
                <i class="fas fa-spinner fa-spin text-gold"></i>
                <p>${isEN ? 'Searching official records...' : 'جاري التحقق من سجلات الشهادات...'}</p>
            </div>
        `;
        try {
            const data = await apiFetch(`/api/certificates/${encodeURIComponent(code)}`);
            const cert = data.certificate;
            const statusKey = (cert.status || 'Valid').toLowerCase();
            const states = {
                valid: { badge: isEN ? 'Valid' : 'معتمدة وصالحة', title: isEN ? 'Verified Certificate' : 'شهادة موثّقة ومعتمدة', note: isEN ? 'This certificate is authentic and registered in the records of Nibras Academy.' : 'هذه الشهادة صحيحة ومسجلة رسمياً في سجلات أكاديمية نبراس.', icon: 'fa-circle-check', box: 'verify-success' },
                suspended: { badge: isEN ? 'Suspended' : 'معلقة', title: isEN ? 'Certificate Suspended' : 'الشهادة معلقة حالياً', note: isEN ? 'This certificate exists in our records but is currently suspended.' : 'هذه الشهادة مسجلة لدينا لكنها معلقة حالياً.', icon: 'fa-circle-pause', box: 'verify-warning' },
                expired: { badge: isEN ? 'Expired' : 'منتهية الصلاحية', title: isEN ? 'Certificate Expired' : 'انتهت صلاحية الشهادة', note: isEN ? 'This certificate exists in our records but is no longer valid.' : 'هذه الشهادة مسجلة لدينا لكن صلاحيتها انتهت.', icon: 'fa-clock', box: 'verify-warning' },
                replaced: { badge: isEN ? 'Replaced' : 'مستبدلة', title: isEN ? 'Replaced by a newer version' : 'استُبدلت بإصدار أحدث', note: cert.replacedByNumber ? (isEN ? `This certificate was reissued under number ${esc(cert.replacedByNumber)}. Please verify that number.` : `أعيد إصدار هذه الشهادة برقم ${esc(cert.replacedByNumber)}. يرجى التحقق من الرقم الجديد.`) : (isEN ? 'This certificate was replaced by a newer version.' : 'استُبدلت هذه الشهادة بإصدار أحدث.'), icon: 'fa-arrows-rotate', box: 'verify-warning' },
                cancelled: { badge: isEN ? 'Cancelled' : 'ملغاة', title: isEN ? 'Certificate Cancelled' : 'الشهادة ملغاة', note: isEN ? 'This certificate has been cancelled and is not valid.' : 'تم إلغاء هذه الشهادة وهي غير سارية.', icon: 'fa-circle-xmark', box: 'verify-error-result' }
            };
            const state = states[statusKey] || states.valid;
            // A premium card (5 Dec 2026): the holder and the program large, in the page's language
            // first and the other below; the facts in a row; no specialty line.
            const fact = (icon, label, value) => `
                <div class="vc-fact">
                    <span class="vc-fact__label"><i class="fas ${icon}" aria-hidden="true"></i> ${label}</span>
                    <span class="vc-fact__value">${value}</span>
                </div>`;
            const pair = (ar, en) => {
                const main = isEN ? (en || ar) : (ar || en);
                const other = isEN ? (en ? ar : '') : (ar ? en : '');
                return { main: esc(main || ''), other: other && other !== main ? esc(other) : '' };
            };
            const holder = pair(cert.trainee_name, cert.nameEn);
            const program = pair(cert.moduleName || cert.program_name, cert.moduleName ? '' : cert.programNameEn);
            const day = (() => {
                const d = new Date(`${cert.issue_date}T00:00:00`);
                return isNaN(d) ? esc(cert.issue_date || '') : d.toLocaleDateString(isEN ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
            })();
            const TYPE_EN = { 'دورة تدريبية': 'Course', 'ماجستير مهني': 'Professional Master', 'دكتوراه مهنية': 'Professional Doctorate', 'دبلوم مهني': 'Professional Diploma', 'كشف درجات': 'Academic Transcript', 'شهادة محور': 'Module Certificate', 'شهادة إتمام برنامج': 'Program Completion Certificate', 'برنامج مهني': 'Professional Program' };
            const typeText = cert.program_type ? (isEN ? (TYPE_EN[cert.program_type] || cert.program_type) : cert.program_type) : (isEN ? 'Professional Certificate' : 'شهادة مهنية');
            const checkedAt = new Date().toLocaleString(isEN ? 'en-GB' : 'ar-EG-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });

            resultDiv.className = `verify-result vc vc--${esc(statusKey)}`;
            resultDiv.innerHTML = `
                <div class="vc-band">
                    <span class="vc-seal"><i class="fas ${state.icon}" aria-hidden="true"></i></span>
                    <div class="vc-band__text">
                        <span class="vc-status">${state.badge}</span>
                        <h3>${state.title}</h3>
                        <p>${state.note}</p>
                    </div>
                </div>
                <div class="vc-body">
                    <div class="vc-block">
                        <span class="vc-label">${isEN ? 'This certifies that' : 'تشهد أكاديمية نبراس بأن'}</span>
                        <strong class="vc-name">${holder.main}</strong>
                        ${holder.other ? `<span class="vc-other" dir="auto">${holder.other}</span>` : ''}
                    </div>
                    <div class="vc-rule" aria-hidden="true"><span></span><i class="fas fa-award"></i><span></span></div>
                    <div class="vc-block">
                        <span class="vc-label">${cert.moduleName ? (isEN ? 'Has completed the module' : 'أتم المحور') : (isEN ? 'Has completed' : 'أتم بنجاح')}</span>
                        <strong class="vc-program">${program.main}</strong>
                        ${program.other ? `<span class="vc-other" dir="auto">${program.other}</span>` : ''}
                    </div>
                    <div class="vc-facts">
                        ${fact('fa-layer-group', isEN ? 'Credential' : 'نوع الشهادة', esc(typeText))}
                        ${cert.hours ? fact('fa-clock', isEN ? 'Training hours' : 'الساعات التدريبية', `${esc(String(cert.hours))} ${isEN ? 'hours' : 'ساعة'}`) : ''}
                        ${fact('fa-calendar-days', isEN ? 'Issue date' : 'تاريخ الإصدار', esc(day))}
                        ${fact('fa-hashtag', isEN ? 'Certificate No.' : 'رقم الشهادة', `<bdi class="vc-num">${esc(cert.cert_num)}</bdi>`)}
                    </div>
                    ${(cert.accreditations || []).length ? `<div class="vc-accr"><i class="fas fa-award" aria-hidden="true"></i> ${esc(cert.accreditations.map((a) => (isEN && a.nameEn ? a.nameEn : a.nameAr) + (a.number ? ` (${a.number})` : '')).join(' · '))}</div>` : ''}
                    ${cert.pdf_url && statusKey === 'valid' ? `
                    <div class="btn-row btn-row--center">
                        <a href="${safeUrl(cert.pdf_url)}" target="_blank" rel="noopener" class="btn-primary">
                            <i class="fas fa-file-pdf"></i> ${isEN ? 'Download Official Electronic PDF' : 'تنزيل النسخة الإلكترونية الرسمية (PDF)'}
                        </a>
                    </div>` : ''}
                </div>
                <div class="vc-foot">
                    <img src="/assets/img/logo-216.webp" alt="" width="34" height="34" loading="lazy" />
                    <span>${isEN ? 'Checked against the official records of Nibras Academy' : 'تم التحقق من السجلات الرسمية لأكاديمية نبراس'} · <bdi>${esc(checkedAt)}</bdi></span>
                </div>
            `;
        } catch (error) {
            resultDiv.className = 'verify-result verify-error-result';
            resultDiv.innerHTML = `
                <div class="verify-head">
                    <i class="fas fa-circle-xmark"></i>
                    <h3>${isEN ? 'Certificate Not Found' : 'لم يتم العثور على سجل مطابق لرقم الشهادة'}</h3>
                    <p>${error.status === 429
                        ? esc(error.message)
                        : (isEN
                            ? `Please verify the certificate number as printed on your document. If you require further assistance, contact us at ${NIBRAS_CONTACT.phone} or ${NIBRAS_CONTACT.email}`
                            : `يرجى التأكد من كتابة رقم الشهادة كما هو موضح في الوثيقة بدون فراغات زائدة. إذا استمرت المشكلة، يرجى التواصل مع فريق الأكاديمية عبر هاتف: ${NIBRAS_CONTACT.phone} أو ${NIBRAS_CONTACT.email}`)}</p>
                </div>
            `;
        }
    });
}

window.logout = async () => {
    try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch (err) {}
    localStorage.removeItem('nibras_user_name');
    window.location.href = document.documentElement.lang === 'en' ? '/pages/en/login.html' : '/pages/ar/login.html';
};

// Signed in: the header shows the customer's initial and full name, opening their profile.
// Staff accounts see the way into the management portal.
async function updateNavAuth(isEN) {
    if (!localStorage.getItem('nibras_user_name')) {
        // signed in without the remembered name (another tab, cleared storage): ask the server
        const s = await showStaffDashboardLink(isEN);
        if (!s || !s.customer || !s.name) return;
        try { localStorage.setItem('nibras_user_name', s.name); } catch (e) {}
    }
    let me;
    try {
        me = await apiFetch('/api/auth/me');
    } catch (e) {
        localStorage.removeItem('nibras_user_name');
        return;
    }
    const user = me.user || {};
    const isStaff = !!me.isStaff;
    const fullName = String(user.name || '').trim().replace(/\s+/g, ' ');
    const initial = esc(fullName.charAt(0) || '؟');
    const href = isStaff ? '/portal/' : profilePage(isEN);
    const title = isStaff ? (isEN ? 'Staff portal' : 'بوابة الموظفين') : (isEN ? 'My profile' : 'صفحتي');
    const desktop = isStaff
        ? `<a href="${href}" class="nav-btn nav-btn--admin"><i class="fas fa-gauge-high"></i> ${title}</a>`
        : `<a href="${href}" class="nav-user" title="${esc(fullName ? fullName + ' · ' + title : title)}"><span class="nav-user__avatar" aria-hidden="true">${initial}</span><span class="nav-user__name">${esc(fullName)}</span></a>`;
    const mobile = `<a href="${href}" class="mobile-btn">${isStaff ? '<i class="fas fa-gauge-high"></i>' : `<span class="nav-user__avatar nav-user__avatar--sm" aria-hidden="true">${initial}</span>`} ${title}</a>`;

    let navAuth = document.getElementById('navAuth');
    if (!navAuth) {
        const loginLinks = Array.from(document.querySelectorAll('.nav-links a[href*="login.html"]'));
        const desktopLogin = loginLinks.find(l => !l.classList.contains('mobile-btn') && !l.classList.contains('lang-switch-btn'));
        if (desktopLogin) navAuth = desktopLogin.parentElement;
    }
    let mobileNavAuth = document.getElementById('mobileNavAuth');
    if (!mobileNavAuth) {
        const mobileLoginLinks = Array.from(document.querySelectorAll('.mobile-menu a[href*="login.html"], .mobile-menu .mobile-btn'));
        const mobileLogin = mobileLoginLinks.find(l => !l.classList.contains('lang-switch-btn') && !l.href.includes('program-detail'));
        if (mobileLogin) mobileNavAuth = mobileLogin.parentElement;
    }
    // Never overwrite a language switcher
    if (navAuth && !navAuth.querySelector('.lang-switch-btn') && !navAuth.classList.contains('lang-switch-btn')) navAuth.innerHTML = desktop;
    if (mobileNavAuth && !mobileNavAuth.querySelector('.lang-switch-btn') && !mobileNavAuth.classList.contains('lang-switch-btn')) mobileNavAuth.innerHTML = mobile;
}

// A browser signed in to the staff portal sees "Dashboard" where "Sign in" was (25 Nov 2026)
async function showStaffDashboardLink(isEN) {
    let s;
    try {
        s = await apiFetch('/api/auth/staff-session');
    } catch (e) {
        return null;
    }
    if (!s || !s.signedIn || !/^https?:\/\//.test(String(s.url || ''))) return s;
    const title = isEN ? 'Dashboard' : 'لوحة التحكم';
    const href = esc(s.url);
    const navAuth = document.getElementById('navAuth');
    if (navAuth) navAuth.innerHTML = `<a href="${href}" class="nav-btn nav-btn--admin"><i class="fas fa-gauge-high"></i> ${title}</a>`;
    const mobileNavAuth = document.getElementById('mobileNavAuth');
    if (mobileNavAuth) mobileNavAuth.innerHTML = `<a href="${href}" class="mobile-btn"><i class="fas fa-gauge-high"></i> ${title}</a>`;
    return s;
}

function showToast(message, isError = false) {
    const toast = document.getElementById('toast');
    if (!toast) {
        alert(message);
        return;
    }
    toast.textContent = message;
    toast.classList.toggle('error', isError);
    toast.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove('show'), 3500);
}

// --- Cart & Modal Logic ---
function getCart() {
    try {
        const cart = JSON.parse(localStorage.getItem('nibras_cart') || '[]');
        return Array.isArray(cart) ? cart : [];
    } catch (e) {
        return [];
    }
}

function saveCart(cart) {
    localStorage.setItem('nibras_cart', JSON.stringify(cart));
}

function formatPrice(amount, currency) {
    return formatAmount(amount, currency);
}

// The cart only remembers which programs were chosen. Names and prices are refreshed from
// the server, and programs that were removed or closed drop out.
async function refreshCart() {
    const cart = getCart();
    if (!cart.length) return cart;
    const isEN = document.documentElement.lang === 'en';
    try {
        const data = await apiFetch(`/api/courses?status=available&limit=50&ids=${cart.map((item) => encodeURIComponent(item.id)).join(',')}`);
        const byId = new Map((data.courses || []).map((c) => [c._id, c]));
        const fresh = cart.filter((item) => byId.has(item.id)).map((item) => {
            const course = byId.get(item.id);
            return cartItem(course, item.pdf);
        });
        if (fresh.length < cart.length) {
            showToast(isEN ? 'Programs that are no longer available were removed from your cart.' : 'تمت إزالة برامج لم تعد متاحة من السلة.');
        }
        saveCart(fresh);
        updateCartBadge();
        return fresh;
    } catch (err) {
        return cart;
    }
}

// One program in the cart. pdf: a course with two prices, taken with the PDF certificate only
function cartItem(course, pdf) {
    const isEN = document.documentElement.lang === 'en';
    const full = Number(course.finalPrice ?? course.price) || 0;
    const pdfPrice = course.pdfPrice > 0 ? Number(course.finalPdfPrice ?? course.pdfPrice) : 0;
    const wantsPdf = !!pdf && pdfPrice > 0;
    return { id: course._id, name: (isEN && course.titleEn) || course.titleAr, price: wantsPdf ? pdfPrice : full, currency: currencyCode(course.currency), qty: 1, pdf: wantsPdf, prices: pdfPrice ? { full, pdf: pdfPrice } : null };
}

// The two certificates of such a course, as a list to choose from in the cart and at checkout
const CERT_TEXT = {
    ar: { label: 'الشهادة', full: 'شهادة مطبوعة توصل لحد باب بيتك', pdf: 'شهادة PDF فقط' },
    en: { label: 'Certificate', full: 'Printed certificate, delivered to your door', pdf: 'PDF certificate only' }
};
const certText = () => CERT_TEXT[document.documentElement.lang === 'en' ? 'en' : 'ar'];
function certSelect(item) {
    if (!item.prices) return '';
    const T = certText();
    const option = (v, on) => `<option value="${v}"${on ? ' selected' : ''}>${T[v]} (${formatAmount(item.prices[v], item.currency)})</option>`;
    return `<select class="cert-select" data-cert="${esc(item.id)}" aria-label="${T.label}">${option('full', !item.pdf)}${option('pdf', item.pdf)}</select>`;
}
function setCartCertificate(id, pdf) {
    const cart = getCart().map((x) => (x.id === id && x.prices ? { ...x, pdf, price: pdf ? x.prices.pdf : x.prices.full } : x));
    saveCart(cart);
    renderCart();
    document.dispatchEvent(new Event('nibras:cart'));
}
document.addEventListener('change', (e) => {
    const s = e.target.closest && e.target.closest('.cert-select');
    if (s) setCartCertificate(s.dataset.cert, s.value === 'pdf');
});

function updateCartBadge() {
    const cart = getCart();
    const totalQty = cart.reduce((sum, item) => sum + (item.qty || 0), 0);
    document.querySelectorAll('#cartBadge, .cart-badge, .floating-cart-badge').forEach((badge) => {
        badge.textContent = totalQty;
    });
    // on a phone the round cart button appears only when there is something in the cart
    document.querySelectorAll('.floating-cart').forEach((b) => b.classList.toggle('has-items', totalQty > 0));
}

function renderCart() {
    const cart = getCart();
    const cartItemsEls = document.querySelectorAll('#cartItems');
    const cartTotalEls = document.querySelectorAll('#cartTotal');
    const isEN = document.documentElement.lang === 'en';
    cartItemsEls.forEach((el) => {
        if (!cart.length) {
            el.innerHTML = `<p class="cart-empty">${isEN ? 'Choose your program and pay the way that suits you.' : 'اختر برنامجك وادفع بالطريقة التي تناسبك.'}</p>`;
            return;
        }

        el.innerHTML = cart.map(item => `
            <div class="cart-row">
                <div>
                    <strong>${esc(item.name)}</strong>
                    <small>${esc(formatPrice(item.price, item.currency))}</small>
                    ${certSelect(item)}
                </div>
                <button class="cart-remove" onclick="removeFromCart('${esc(item.id)}')" aria-label="${isEN ? 'Remove' : 'حذف'}">×</button>
            </div>
        `).join('');
    });

    cartTotalEls.forEach((el) => {
        el.textContent = formatTotals(cart);
    });
}

window.toggleCart = (event) => {
    if (event) event.preventDefault();
    const sidebars = document.querySelectorAll('#cartSidebar');
    const overlays = document.querySelectorAll('#cartOverlay');

    if (!sidebars.length) return;
    const shouldOpen = !sidebars[0].classList.contains('open');
    sidebars.forEach((el) => el.classList.toggle('open', shouldOpen));
    overlays.forEach((el) => el.classList.toggle('open', shouldOpen));

    if (shouldOpen) {
        renderCart();
        refreshCart().then(renderCart);
    }
};

// Adds a program as the API returned it, at the price after any discount
window.addCourseToCart = (course) => {
    const cart = getCart();
    const isEN = document.documentElement.lang === 'en';
    if (cart.some((item) => item.id === course._id)) {
        // A program can only be joined once per person
        showToast(isEN ? 'Already in your cart' : 'البرنامج موجود في السلة بالفعل');
        return;
    }
    saveCart([...cart, cartItem(course, course.wantsPdf)]);
    updateCartBadge();
    renderCart();
    showToast(isEN ? 'Added to cart' : 'تمت الإضافة إلى السلة');
};

// The program page of a course with two prices: the visitor picks the certificate and the price follows
window.mountCertificateChoice = (course) => {
    const price = document.getElementById('progPrice');
    if (!price || !(course.pdfPrice > 0) || (course.status && course.status !== 'available')) return;
    const T = certText();
    const mine = getCart().find((x) => x.id === course._id);
    course.wantsPdf = !!(mine && mine.pdf);
    const box = document.createElement('div');
    box.className = 'cert-choice';
    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-label', T.label);
    const { prices, currency } = cartItem(course, false);
    const row = (v, icon) => `<label><input type="radio" name="certChoice" value="${v}"${(v === 'pdf') === course.wantsPdf ? ' checked' : ''}><i class="fas ${icon}" aria-hidden="true"></i><span>${T[v]}</span><b>${formatAmount(prices[v], currency)}</b></label>`;
    box.innerHTML = row('full', 'fa-truck-fast') + row('pdf', 'fa-file-lines');
    document.getElementById('actionButtons').before(box);
    const show = () => { price.innerHTML = priceHtml(course.wantsPdf ? { ...course, price: course.pdfPrice, finalPrice: course.finalPdfPrice, pdfPrice: 0 } : { ...course, pdfPrice: 0 }); };
    box.addEventListener('change', (e) => {
        course.wantsPdf = e.target.value === 'pdf';
        show();
        if (getCart().some((x) => x.id === course._id)) setCartCertificate(course._id, course.wantsPdf);
    });
    show();
};

window.removeFromCart = (id) => {
    const cart = getCart().filter(item => item.id !== id);
    saveCart(cart);
    updateCartBadge();
    renderCart();
};

window.openModal = (modalId) => {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add('show');
    document.body.style.overflow = 'hidden';
};

window.closeModal = (modalId) => {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove('show');
    document.body.style.overflow = '';
};

window.addEventListener('click', (event) => {
    if (event.target.classList.contains('nibras-modal')) {
        event.target.classList.remove('show');
        document.body.style.overflow = '';
    }
});


window.handleContact = async (event) => {
    event.preventDefault();
    const form = event.target;
    const btn = form.querySelector('button[type="submit"]');
    const isEN = document.documentElement.lang === 'en';
    
    const name = form.querySelector('input[name="name"], input[placeholder*="الاسم"], input[placeholder*="name"]')?.value.trim() || '';
    const email = form.querySelector('input[name="email"], input[placeholder*="البريد"], input[placeholder*="email"]')?.value.trim() || '';
    const phone = form.querySelector('input[name="phone"], input[placeholder*="الجوال"], input[placeholder*="الهاتف"], input[placeholder*="phone"]')?.value.trim() || '';
    const inquiryType = form.querySelector('select[name="inquiryType"]')?.value || '';
    const programOrService = form.querySelector('input[name="programOrService"]')?.value.trim() || '';
    const subject = form.querySelector('input[name="subject"], input[placeholder*="موضوع"], input[placeholder*="subject"]')?.value.trim() || 
                    (inquiryType ? (isEN ? `Inquiry regarding ${inquiryType}` : `استفسار بخصوص ${inquiryType}`) : (isEN ? 'New Website Inquiry' : 'استفسار جديد من الموقع'));
    const message = form.querySelector('textarea[name="message"], textarea')?.value.trim() || '';

    // Validation (Requirement 27: Name, Phone, Message required; Email validated if provided)
    if (!name) {
        showToast(isEN ? 'Please enter your full name.' : 'يرجى إدخال الاسم الكامل.', true);
        return;
    }
    if (!phone) {
        showToast(isEN ? 'Please enter your contact phone number.' : 'يرجى إدخال رقم الجوال للتواصل.', true);
        return;
    }
    if (!message) {
        showToast(isEN ? 'Please enter your inquiry or message.' : 'يرجى كتابة رسالتك أو استفسارك.', true);
        return;
    }
    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
        showToast(isEN ? 'Please enter a valid email address.' : 'صيغة البريد الإلكتروني غير صحيحة.', true);
        return;
    }

    // UI Feedback
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = isEN ? '<i class="fas fa-spinner fa-spin"></i> Sending...' : '<i class="fas fa-spinner fa-spin"></i> جاري الإرسال...';

    // Save to database and trigger email notification
    try {
        await apiFetch('/api/inquiries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name,
                email,
                phone,
                inquiryType,
                programOrService,
                subject,
                message
            })
        });
        
        showToast(isEN ? 'Message sent successfully! Our advisor will contact you soon.' : 'تم إرسال استفسارك بنجاح! سيتواصل معك فريق نبراس قريباً.');
        form.reset();
    } catch (err) {
        console.error('Failed to submit inquiry:', err);
        showToast(isEN ? 'Failed to send message. Please try again or reach us via WhatsApp.' : 'فشل إرسال الرسالة. يرجى المحاولة لاحقاً أو التواصل عبر واتساب.', true);
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
};



// --- Program catalog (shared by all program pages) ---
const LEVELS = {
    master: { ar: 'ماجستير مهني', en: 'Professional Master' },
    phd: { ar: 'دكتوراه مهنية', en: 'Professional Doctorate' },
    diploma: { ar: 'دبلوم مهني', en: 'Professional Diploma' },
    course: { ar: 'دورة تدريبية', en: 'Training Course' }
};

function specialtyOf(item) {
    return NIBRAS_SPECIALTIES.byKey(item.specialtyKey || NIBRAS_SPECIALTIES.keyFor(item.titleAr, item.specialty));
}

// Bump after re-rendering covers with tools/specialty-covers/render.py
const COVER_VERSION = 1;

function coverOf(item) {
    // The old specialty illustrations count as no image, so they give way to the covers
    if (item.image && !item.image.startsWith('/assets/img/specialties/')) return item.image;
    const lang = document.documentElement.lang === 'en' ? 'en' : 'ar';
    return `/assets/img/covers/${lang}/${specialtyOf(item).key}.webp?v=${COVER_VERSION}`;
}

// Every program is priced in its own currency in the staff portal (US$, SAR, EGP...): the site
// writes each price in that currency (5 Dec 2026; before, every price read "US$")
const CURRENCY_AR = { USD: 'US$', SAR: 'ر.س', EGP: 'ج.م', AED: 'د.إ', KWD: 'د.ك', QAR: 'ر.ق', OMR: 'ر.ع', BHD: 'د.ب', EUR: '€', GBP: '£' };
function currencyCode(c) {
    const v = String(c || 'USD').trim().toUpperCase();
    return v === 'US$' || v === '$' ? 'USD' : v;
}
function currencyLabel(c) {
    const code = currencyCode(c);
    if (code === 'USD') return 'US$';
    return document.documentElement.lang === 'en' ? code : (CURRENCY_AR[code] || code);
}
function formatAmount(amount, currency) {
    return `${Number(amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currencyLabel(currency)}`;
}
// A total over programs in different currencies: one amount per currency ("1,500 ر.س + 3,500 ج.م")
function formatTotals(items) {
    const by = new Map();
    for (const it of items) {
        const c = currencyCode(it.currency);
        by.set(c, (by.get(c) || 0) + (Number(it.price) || 0) * (it.qty || 1));
    }
    if (!by.size) return formatAmount(0, 'SAR');
    return [...by].map(([c, n]) => formatAmount(Math.round(n * 100) / 100, c)).join(' + ');
}

// Price with the original struck through when a discount applies
function priceHtml(item) {
    const final = item.finalPrice ?? item.price;
    const isEN = document.documentElement.lang === 'en';
    const note = (isEN && item.priceNoteEn) || item.priceNoteAr;
    const pdf = item.pdfPrice > 0 ? (isEN ? `or ${formatAmount(item.finalPdfPrice ?? item.pdfPrice, item.currency)} with a PDF certificate` : `أو ${formatAmount(item.finalPdfPrice ?? item.pdfPrice, item.currency)} بشهادة PDF`) : '';
    const small = [note, pdf].filter(Boolean).map((x) => `<small class="price-note" dir="${isEN ? 'ltr' : 'rtl'}">${esc(x)}</small>`).join('');
    const amount = item.discountPercent > 0
        ? `<span class="program-price"><del>${formatAmount(item.price, item.currency)}</del> ${formatAmount(final, item.currency)}</span>`
        : `<span class="program-price">${formatAmount(final, item.currency)}</span>`;
    return small ? `<div class="price-box">${amount}${small}</div>` : amount;
}

function programCard(item, isEN) {
    const title = (isEN && item.titleEn) || item.titleAr || item.title || '';
    const desc = (isEN && item.descriptionEn) || item.descriptionAr || item.description || '';
    const lang = isEN ? 'en' : 'ar';
    const spec = specialtyOf(item);
    const level = LEVELS[item.type] ? LEVELS[item.type][lang] : '';
    const url = `${lang === 'en' ? '/en' : ''}/programs/${encodeURIComponent(item.slug || item._id)}`;
    const canBuy = !item.status || item.status === 'available';
    const notAvailable = item.status === 'coming_soon' ? (isEN ? 'Coming soon' : 'قريباً') : (isEN ? 'Unavailable' : 'غير متاح');

    return `
        <article class="program-card">
            <a class="program-cover" href="${url}" tabindex="-1" aria-hidden="true">
                <img ${picAttrs(coverOf(item), CARD_SIZES)} alt="" loading="lazy" width="800" height="500" />
                <span class="program-level">${esc(level)}</span>
                ${item.discountPercent > 0 ? `<span class="program-discount">${isEN ? `${item.discountPercent}% off` : `خصم ${item.discountPercent}%`}</span>` : ''}
            </a>
            <div class="program-body">
                <div class="program-specialty">${[spec[lang], (isEN && item.durationEn) || item.duration].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</div>
                <h3><a href="${url}">${esc(title)}</a></h3>
                <p class="program-desc">${esc(desc)}</p>
                <div class="program-foot">
                    ${priceHtml(item)}
                    <div class="program-actions">
                        <a class="program-link" href="${url}">${isEN ? 'Details' : 'التفاصيل'}</a>
                        ${canBuy
                            ? `<button class="program-add" data-add="${esc(item._id)}" aria-label="${isEN ? 'Add to cart' : 'إضافة إلى السلة'}"><i class="fas fa-cart-plus"></i></button>`
                            : `<span class="badge">${notAvailable}</span>`}
                    </div>
                </div>
            </div>
        </article>
    `;
}

// The programs page: one page for every track, with the track in its address (masters.html,
// diploma.html...), a specialty filter, a search box and twelve programs at a time. Choosing a track
// changes the list in place; the four addresses keep working for old links and search engines.
const CATALOG_STEP = 12;
function programCount(n, isEN) {
    if (isEN) return `${n} ${n === 1 ? 'program' : 'programs'}`;
    if (n === 1) return 'برنامج واحد';
    if (n === 2) return 'برنامجان';
    return `${n} ${n >= 3 && n <= 10 ? 'برامج' : 'برنامجاً'}`;
}
window.initCatalogPage = async () => {
    const root = document.querySelector('[data-catalog]');
    if (!root) return;
    const isEN = document.documentElement.lang === 'en';
    const lang = isEN ? 'en' : 'ar';
    const grid = document.getElementById('catalogGrid');
    const search = document.getElementById('catalogSearch');
    const select = document.getElementById('catalogSpecialty');
    const count = document.getElementById('catalogCount');
    const more = document.getElementById('catalogMore');
    const tracks = [...root.querySelectorAll('.catalog-types a')];
    const pages = NIBRAS_CONTENT.trackPages;
    const state = { type: root.dataset.type || '', specialty: '', q: '', shown: CATALOG_STEP };
    let courses = [];

    function readAddress() {
        const file = location.pathname.split('/').pop();
        const params = new URLSearchParams(location.search);
        state.type = Object.keys(pages).find((k) => pages[k] === file) || '';
        const spec = params.get('specialty');
        state.specialty = NIBRAS_SPECIALTIES.some((s) => s.key === spec) ? spec : '';
        state.q = (params.get('q') || '').slice(0, 80);
        search.value = state.q;
    }
    const address = (l = lang) => {
        const params = new URLSearchParams();
        if (state.specialty) params.set('specialty', state.specialty);
        if (state.q) params.set('q', state.q);
        const query = params.toString();
        return `/pages/${l}/${state.type ? pages[state.type] : 'programs.html'}${query ? `?${query}` : ''}`;
    };

    // the heading, the picture and the parts below the list that belong to one track only
    function drawHead() {
        root.dataset.type = state.type;
        tracks.forEach((a) => { if (a.dataset.type === state.type) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
        document.querySelectorAll('[data-only]').forEach((el) => { el.hidden = el.dataset.only !== (state.type || 'all'); });
        document.querySelectorAll('.lang-switch-btn').forEach((a) => { a.href = address(isEN ? 'ar' : 'en'); });
        drawCatalogHead(readCachedSite() || NIBRAS_CONTENT, isEN);
    }

    const matches = (c, { type = state.type, specialty = state.specialty } = {}) => (!type || c.type === type)
        && (!specialty || specialtyOf(c).key === specialty) && (!state.q || c.text.includes(state.q.toLowerCase()));

    function draw() {
        const list = courses.filter((c) => matches(c));
        tracks.forEach((a) => { a.querySelector('span').textContent = courses.filter((c) => matches(c, { type: a.dataset.type })).length || ''; });
        // only the specialties this track has, each with how many
        const specs = NIBRAS_SPECIALTIES.map((s) => ({ s, n: courses.filter((c) => matches(c, { specialty: s.key })).length })).filter((x) => x.n || x.s.key === state.specialty);
        select.innerHTML = `<option value="">${isEN ? 'All specialties' : 'كل التخصصات'}</option>`
            + specs.map(({ s, n }) => `<option value="${s.key}"${s.key === state.specialty ? ' selected' : ''}>${esc(isEN ? s.en : s.ar)} (${n})</option>`).join('');
        const filtered = state.specialty || state.q;
        count.innerHTML = `${programCount(list.length, isEN)}${filtered ? ` <button type="button" class="catalog-clear"><i class="fas fa-xmark" aria-hidden="true"></i> ${isEN ? 'Clear the filters' : 'مسح التصفية'}</button>` : ''}`;
        grid.innerHTML = list.length
            ? list.slice(0, state.shown).map((c) => programCard(c, isEN)).join('')
            : `<p class="empty-state"><i class="fas fa-magnifying-glass"></i>${isEN ? 'No programs match your search.' : 'لا توجد برامج مطابقة لبحثك.'}</p>`;
        more.hidden = list.length <= state.shown;
    }

    readAddress();
    drawHead();
    try {
        const data = await apiFetch('/api/courses?limit=500&view=card');
        const order = ['master', 'diploma', 'course', 'phd'];
        courses = (data.courses || []).map((c) => {
            const spec = specialtyOf(c);
            return { ...c, text: [c.titleAr, c.titleEn, c.specialty, c.descriptionAr, c.descriptionEn, spec.ar, spec.en].join(' ').toLowerCase() };
        }).sort((x, y) => (y.featured ? 1 : 0) - (x.featured ? 1 : 0) || order.indexOf(x.type) - order.indexOf(y.type));
    } catch (err) {
        count.textContent = '';
        grid.innerHTML = `<p class="empty-state"><i class="fas fa-triangle-exclamation"></i>${isEN ? 'Could not load programs. Please try again.' : 'تعذر تحميل البرامج. يرجى إعادة المحاولة.'}</p>`;
        return;
    }
    draw();

    const change = (part, push) => {
        Object.assign(state, part, { shown: CATALOG_STEP });
        history[push ? 'pushState' : 'replaceState'](null, '', address());
        drawHead();
        draw();
    };
    tracks.forEach((a) => a.addEventListener('click', (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
        e.preventDefault();
        if (a.dataset.type !== state.type) change({ type: a.dataset.type }, true);
    }));
    select.addEventListener('change', () => change({ specialty: select.value }));
    let typing;
    search.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => change({ q: search.value.trim() }), 180); });
    count.addEventListener('click', (e) => {
        if (!e.target.closest('.catalog-clear')) return;
        search.value = '';
        change({ specialty: '', q: '' });
    });
    more.addEventListener('click', () => {
        const from = state.shown;
        state.shown += CATALOG_STEP;
        draw();
        const next = grid.children[from] && grid.children[from].querySelector('h3 a');
        if (next) next.focus({ preventScroll: true });
    });
    window.addEventListener('popstate', () => { readAddress(); state.shown = CATALOG_STEP; drawHead(); draw(); });
    grid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-add]');
        const course = btn && courses.find((c) => c._id === btn.dataset.add);
        if (course) window.addCourseToCart(course);
    });
};

// The heading of the programs page: a track's title, tagline and text are the ones of its card on the
// home page, so they are written once (Website → Page content)
function drawCatalogHead(data, isEN) {
    const root = document.querySelector('[data-catalog]');
    if (!root) return;
    const type = root.dataset.type;
    const view = type ? (data.pathways || []).find((p) => p.key === type) : NIBRAS_CONTENT.allPrograms;
    if (!view) return;
    const pick = (f) => (isEN && view[`${f}En`]) || view[`${f}Ar`] || '';
    const set = (key, text) => document.querySelectorAll(`[data-view="${key}"]`).forEach((el) => { el.textContent = text; });
    set('title', pick('title'));
    set('tagline', pick('tagline'));
    set('desc', pick('desc'));
    set('crumb', type ? pick('title') : pick('crumb'));
    document.querySelectorAll('[data-crumb-all]').forEach((el) => { el.hidden = !type; });
    document.title = `${pick('title')} | ${isEN ? 'Nibras Academy' : 'أكاديمية نبراس'}`;
    const hero = document.querySelector('.page-header[data-hero]');
    const key = type ? NIBRAS_CONTENT.trackPages[type].replace('.html', '') : 'programs';
    if (hero && hero.dataset.hero !== key) { hero.dataset.hero = key; drawHeroes(data); }
}

// --- Admin-managed content (page images, pathways, numbers, cards, testimonials) ---
const SITE_CACHE_KEY = 'nibras_site_v1';

function readCachedSite() {
    try {
        return JSON.parse(localStorage.getItem(SITE_CACHE_KEY) || 'null');
    } catch (e) {
        return null;
    }
}

// Pages paint at once from the last copy seen (or the built-in defaults), then refresh from the server
function initSiteContent(isEN) {
    const selector = '[data-hero], [data-pathways], [data-stats], [data-guide-cards], [data-service-cards], [data-testimonials], .social-links, [data-master-compare]';
    if (typeof NIBRAS_CONTENT === 'undefined' || !document.querySelector(selector)) return;
    const cached = readCachedSite();
    renderSiteContent(cached || NIBRAS_CONTENT, isEN);
    apiFetch('/api/site').then((data) => {
        const fresh = JSON.stringify(data);
        if (cached && JSON.stringify(cached) === fresh) return;
        try { localStorage.setItem(SITE_CACHE_KEY, fresh); } catch (e) {}
        renderSiteContent(data, isEN);
    }).catch(() => {});
}

// The picture behind a page's heading
function drawHeroes(data) {
    const need = window.innerWidth * Math.min(window.devicePixelRatio || 1, 2);
    const width = MEDIA_WIDTHS.find((w) => w >= need) || 1600;
    document.querySelectorAll('[data-hero]').forEach((el) => {
        const url = data.heroes && data.heroes[el.dataset.hero];
        el.classList.toggle('has-image', !!url);
        if (url) el.style.setProperty('--hero-image', `url("${safeUrl(url)}${isUpload(url) ? `?w=${width}` : ''}")`);
        else el.style.removeProperty('--hero-image');
    });
}

function renderSiteContent(data, isEN) {
    const lang = isEN ? 'en' : 'ar';
    renderStores(data);
    renderSiteLinks(data);
    renderMasterCompare(data, isEN);
    const pick = (item, field) => (isEN && item[`${field}En`]) || item[`${field}Ar`] || '';
    const trackUrl = (key) => `/pages/${lang}/${NIBRAS_CONTENT.trackPages[key]}`;
    const media = (item, cls) => item.image
        ? `<div class="${cls}"><img ${picAttrs(item.image, CARD_SIZES)} alt="" loading="lazy" /></div>`
        : `<div class="${cls} ${cls}--icon"><i class="fas ${esc(item.icon || 'fa-star')}" aria-hidden="true"></i></div>`;
    // "Label: text" shows its label in bold
    const point = (text) => {
        const i = text.indexOf(':');
        return i > 0 && i < 40 ? `<strong>${esc(text.slice(0, i))}:</strong>${esc(text.slice(i + 1))}` : esc(text);
    };
    const arrow = `<i class="fas fa-arrow-left" aria-hidden="true"></i>`;

    drawHeroes(data);
    drawCatalogHead(data, isEN);

    document.querySelectorAll('[data-pathways]').forEach((el) => {
        el.innerHTML = (data.pathways || []).map((p, i) => `
            <a class="path-card" href="${trackUrl(p.key)}">
                ${media(p, 'path-media')}
                <div class="path-body">
                    <span class="path-num">0${i + 1}</span>
                    <h3>${esc(pick(p, 'title'))}</h3>
                    <p class="path-tag">${esc(pick(p, 'tagline'))}</p>
                    <p class="path-desc">${esc(pick(p, 'desc'))}</p>
                    <span class="path-link">${isEN ? 'Explore this track' : 'استكشف المسار'} ${arrow}</span>
                </div>
            </a>`).join('');
    });

    document.querySelectorAll('[data-stats]').forEach((el) => {
        const stats = data.stats || [];
        const section = el.closest('section');
        if (section) section.hidden = !stats.length;
        el.innerHTML = stats.map((s) => `
            <div class="stat">
                <i class="fas ${esc(s.icon)}" aria-hidden="true"></i>
                <span class="stat-value"><span class="counter" data-target="${Number(s.value) || 0}">0</span>${s.suffix ? `<em>${esc(s.suffix)}</em>` : ''}</span>
                <span class="stat-label">${esc(pick(s, 'label'))}</span>
            </div>`).join('');
        initCounters(el);
    });

    document.querySelectorAll('[data-guide-cards]').forEach((el) => {
        el.innerHTML = (data.guideCards || []).map((c) => `
            <a class="guide-card" href="${trackUrl(c.key)}">
                ${media(c, 'guide-media')}
                <div class="guide-body">
                    <h3>${esc(pick(c, 'title'))}</h3>
                    <p>${esc(pick(c, 'text'))}</p>
                    <span class="path-link">${esc(pick(c, 'link'))} ${arrow}</span>
                </div>
            </a>`).join('');
    });

    document.querySelectorAll('[data-service-cards]').forEach((el) => {
        el.innerHTML = (data.serviceCards || []).map((c) => `
            <article class="service-card${c.key === 'companies' ? ' service-card--accent' : ''}">
                ${media(c, 'service-media')}
                <div class="service-body">
                    <h3>${esc(pick(c, 'title'))}</h3>
                    <h5 class="text-gold">${esc(pick(c, 'subtitle'))}</h5>
                    <p>${esc(pick(c, 'text'))}</p>
                    <ul class="check-list">${(isEN && c.pointsEn && c.pointsEn.length ? c.pointsEn : c.pointsAr || []).map((p) => `<li>${point(p)}</li>`).join('')}</ul>
                    <a class="${c.key === 'companies' ? 'btn-primary' : 'btn-outline'}" href="${esc(c.href.startsWith('#') ? c.href : `/pages/${lang}/${c.href}`)}">${esc(pick(c, 'link'))} ${arrow}</a>
                </div>
            </article>`).join('');
    });

    document.querySelectorAll('[data-testimonials]').forEach((section) => {
        const list = data.testimonials || [];
        section.hidden = !list.length;
        section.querySelector('.quotes').innerHTML = list.map((t) => `
            <figure class="quote">
                <blockquote>${esc(pick(t, 'quote'))}</blockquote>
                <figcaption>
                    ${t.image ? `<img ${picAttrs(t.image, '64px')} alt="" loading="lazy" />` : `<span class="quote-avatar" aria-hidden="true">${esc(pick(t, 'name').charAt(0))}</span>`}
                    <span><strong>${esc(pick(t, 'name'))}</strong>${pick(t, 'role') ? `<span>${esc(pick(t, 'role'))}</span>` : ''}</span>
                </figcaption>
            </figure>`).join('');
    });
}

// --- Home page: featured programs ---
// Programs the admin marks as featured come first. Without any, one program per track stands in.
async function initFeaturedPrograms(isEN) {
    const grid = document.getElementById('featuredPrograms');
    if (!grid) return;
    const section = grid.closest('section');
    const types = ['course', 'diploma', 'master', 'phd'];
    let picks = [];

    try {
        const featured = await apiFetch('/api/courses?featured=true&status=available&limit=6&view=card');
        picks = featured.courses || [];
        if (!picks.length) {
            const byType = await Promise.all(types.map((t) => apiFetch(`/api/courses?type=${t}&status=available&limit=6&view=card`)));
            byType.forEach(({ courses = [] }) => {
                if (picks.length >= 3) return;
                const fresh = courses.filter((c) => !picks.some((p) => p._id === c._id));
                const course = fresh.find((c) => !picks.some((p) => specialtyOf(p).key === specialtyOf(c).key)) || fresh[0];
                if (course) picks.push(course);
            });
        }
    } catch (err) {
        section.remove();
        return;
    }
    if (!picks.length) {
        section.remove();
        return;
    }

    grid.innerHTML = picks.map((c) => programCard(c, isEN)).join('');
    grid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-add]');
        if (!btn) return;
        const course = picks.find((c) => c._id === btn.dataset.add);
        if (course) window.addCourseToCart(course);
    });
}

function initContactPrefill() {
    const params = new URLSearchParams(window.location.search);
    const subject = params.get('subject');
    const field = document.querySelector('input[name="subject"], input[name="programOrService"]');
    if (subject && field) field.value = subject.slice(0, 200);
    // the site's one enquiry form: a company is asked for its name and needs, a person for a program
    const kind = document.getElementById('cKind');
    if (!kind) return;
    const COMPANY = { corporate: 'الخدمات التدريبية للشركات', centers: 'خدمات مراكز التدريب' };
    const asked = COMPANY[params.get('type')];
    if (asked) kind.value = asked;
    const show = () => {
        const who = Object.values(COMPANY).includes(kind.value) ? 'organization' : 'person';
        document.querySelectorAll('#contactForm [data-for]').forEach((el) => { el.hidden = el.dataset.for !== who; });
    };
    kind.addEventListener('change', show);
    show();
}

// Checkout shows current prices from the server and sends program ids only.
// The server prices the order, saves it for the admin and returns the WhatsApp message.
// A picture of the bank transfer, sent to the academy from the page itself (24 Dec 2026): after an
// order, and in the customer's page. `send` gets the form's data and returns a promise.
function receiptBox(box, { send, done }) {
    const isEN = document.documentElement.lang === 'en';
    const T = isEN
        ? { title: 'Already transferred? Send the receipt here', hint: 'A picture or a PDF, up to 10 MB.', file: 'The receipt', amount: 'The amount you transferred (optional)', ph: 'For example: 4000 SAR', send: 'Send the receipt', sending: 'Sending…', ok: 'We have received your receipt.', okText: 'Our team will check it and confirm your payment.', more: 'Send another receipt', big: 'The file is larger than 10 MB.', fail: 'Could not send it. Try again, or send it on WhatsApp.' }
        : { title: 'هل أتممت التحويل؟ ارفع الإيصال هنا', hint: 'صورة أو ملف PDF، بحد أقصى 10 ميجابايت.', file: 'صورة الإيصال', amount: 'المبلغ الذي حوّلته (اختياري)', ph: 'مثال: 4000 ريال', send: 'إرسال الإيصال', sending: 'جاري الإرسال…', ok: 'تم استلام الإيصال.', okText: 'سيراجعه فريقنا ويؤكد لك الدفع.', more: 'إرسال إيصال آخر', big: 'حجم الملف أكبر من 10 ميجابايت.', fail: 'تعذر الإرسال. حاول مرة أخرى، أو أرسله عبر واتساب.' };
    const form = () => {
        box.innerHTML = `<form class="receipt-box"><h4><i class="fas fa-file-arrow-up" aria-hidden="true"></i> ${T.title}</h4><p>${T.hint}</p>
            <label>${T.file}<input type="file" name="file" required accept="image/jpeg,image/png,image/webp,application/pdf"></label>
            <label>${T.amount}<input type="text" name="amount" maxlength="60" placeholder="${T.ph}"></label>
            <button class="btn-primary" type="submit">${T.send}</button></form>`;
        const f = box.firstElementChild;
        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            const file = f.elements.file.files[0];
            if (!file) return;
            if (file.size > 10 * 1024 * 1024) { showToast(T.big, true); return; }
            const button = f.querySelector('button');
            button.disabled = true; button.textContent = T.sending;
            try {
                await send(new FormData(f));
                box.innerHTML = `<div class="receipt-box is-sent" role="status"><h4><i class="fas fa-circle-check" aria-hidden="true"></i> ${T.ok}</h4><p>${T.okText}</p><button type="button" class="receipt-more">${T.more}</button></div>`;
                box.querySelector('.receipt-more').addEventListener('click', form);
                if (done) done();
            } catch (err) {
                const parts = String((err.payload && err.message) || T.fail).split(' / ');
                showToast(isEN ? parts[1] || parts[0] : parts[0], true);
                button.disabled = false; button.textContent = T.send;
            }
        });
    };
    form();
}

async function initCheckout(isEN) {
    const form = document.getElementById('checkoutForm');
    if (!form) return;
    const list = document.getElementById('checkoutItems');
    const totalEl = document.getElementById('checkoutTotal');
    const button = form.querySelector('button[type="submit"]');

    function render(cart) {
        totalEl.textContent = formatTotals(cart);
        list.innerHTML = cart.map((item) => `
                <div class="order-summary-item">
                    <div class="order-summary-name"><strong>${esc(item.name)}</strong>${sent && item.prices ? `<small>${certText()[item.pdf ? 'pdf' : 'full']}</small>` : ''}</div>
                    <span>${esc(formatPrice(item.price, item.currency))}</span>
                    ${sent ? '' : `<button type="button" class="cart-remove" data-remove="${esc(item.id)}" aria-label="${isEN ? 'Remove' : 'حذف'}">×</button>${certSelect(item)}`}
                </div>`).join('');
        if (!cart.length) showPicker();
    }
    let sent = false;

    // Opened from the phone app (25 Dec 2026): the programs chosen there are in the address
    // (?cart=<id>,<id>~pdf&from=app) and take the place of this browser's cart. The address is then
    // cleaned, so a refresh keeps what the customer changed here.
    const asked = new URLSearchParams(window.location.search);
    const fromApp = asked.get('from') === 'app' || (() => { try { return sessionStorage.getItem('nibras_from_app') === '1'; } catch (e) { return false; } })();
    if (fromApp) { try { sessionStorage.setItem('nibras_from_app', '1'); } catch (e) {} }
    if (asked.has('cart')) {
        const wanted = new Map(asked.get('cart').split(',').slice(0, 20).map((x) => x.split('~')).filter(([id]) => /^[a-f\d]{24}$/i.test(id)).map(([id, kind]) => [id, kind === 'pdf']));
        window.history.replaceState(null, '', window.location.pathname);
        if (wanted.size) {
            try {
                const d = await apiFetch(`/api/courses?status=available&limit=50&ids=${[...wanted.keys()].join(',')}`);
                saveCart((d.courses || []).map((c) => cartItem(c, wanted.get(c._id))));
                updateCartBadge();
            } catch (e) { /* the cart stays as it was, and the program can be picked here */ }
        }
    }

    // A signed-in customer finds their details written, and only confirms
    (async () => {
        let mine;
        try { mine = await apiFetch('/api/v2/my/checkout'); } catch (e) { return; }
        const fill = (id, v) => { const el = document.getElementById(id); if (el && v && !el.value.trim()) el.value = v; };
        fill('chkName', (isEN && mine.nameEn) || mine.nameAr);
        fill('chkEmail', mine.email);
        fill('chkPhone', mine.phone);
        fill('chkCountry', mine.country);
    })();

    // Nothing chosen yet: the program is picked right here, so nobody meets an empty cart
    let programs = null;
    async function showPicker() {
        list.innerHTML = `<label class="checkout-pick" for="chkProgram">${isEN ? 'Choose your program' : 'اختر برنامجك'}</label>
            <select id="chkProgram"><option value="">${isEN ? 'Loading…' : 'جاري التحميل…'}</option></select>`;
        const select = document.getElementById('chkProgram');
        try { programs = programs || (await apiFetch('/api/courses?status=available&limit=300')).courses || []; } catch (e) { programs = null; }
        const groups = isEN ? { master: 'Master\'s', phd: 'Doctorate', diploma: 'Diplomas', course: 'Courses' } : { master: 'الماجستير', phd: 'الدكتوراه', diploma: 'الدبلومات', course: 'الدورات' };
        select.innerHTML = `<option value="">${isEN ? 'Choose the program' : 'اختر البرنامج'}</option>` + Object.keys(groups).map((type) => {
            const some = (programs || []).filter((c) => c.type === type);
            return some.length ? `<optgroup label="${groups[type]}">${some.map((c) => `<option value="${esc(c._id)}">${esc((isEN && c.titleEn) || c.titleAr)}</option>`).join('')}</optgroup>` : '';
        }).join('');
        select.addEventListener('change', () => {
            const c = (programs || []).find((x) => x._id === select.value);
            if (!c) return;
            saveCart([cartItem(c, false)]);
            updateCartBadge();
            render(getCart());
        });
    }
    document.addEventListener('nibras:cart', () => { if (!sent) render(getCart()); });
    list.addEventListener('click', (e) => {
        const b = e.target.closest('[data-remove]');
        if (!b) return;
        window.removeFromCart(b.dataset.remove);
        render(getCart());
    });

    // The way to pay: the button says where it leads
    const buttonText = {
        online: isEN ? 'Go to the secure payment page <i class="fas fa-lock" aria-hidden="true"></i>' : 'الانتقال إلى صفحة الدفع الآمنة <i class="fas fa-lock" aria-hidden="true"></i>',
        bank: button.innerHTML,
        service: isEN ? 'Confirm & pay with customer service <i class="fab fa-whatsapp" aria-hidden="true"></i>' : 'تأكيد الطلب والدفع مع خدمة العملاء <i class="fab fa-whatsapp" aria-hidden="true"></i>'
    };
    const method = () => (form.querySelector('input[name="paymentMethod"]:checked') || {}).value || 'bank';
    form.querySelectorAll('input[name="paymentMethod"]').forEach((r) => r.addEventListener('change', () => { button.innerHTML = buttonText[method()]; }));

    // Paying online (28 Dec 2026) is written in the page as "coming soon". Once the server says a gateway
    // is on, it opens, comes first and is chosen, unless the customer has already chosen another way.
    let touched = false;
    form.querySelector('.pay-options').addEventListener('change', () => { touched = true; });
    (async () => {
        let on;
        try { on = await apiFetch('/api/pay/options'); } catch (e) { return; }
        const input = document.getElementById('payOnline');
        if (!on.on || !input) return;
        const option = input.closest('.pay-option');
        option.classList.remove('is-soon');
        if (!on.applePay) option.querySelectorAll('.fa-cc-apple-pay').forEach((i) => i.remove());   // until Fawaterak turns it on
        const pill = option.querySelector('.soon-pill');
        if (on.test) pill.textContent = isEN ? 'Test' : 'تجربة'; else pill.remove();
        option.querySelector('small').textContent = isEN ? `By bank card${on.applePay ? ' or Apple Pay' : ''}, on the secure page of Fawaterak` : `بالبطاقة البنكية${on.applePay ? ' أو Apple Pay' : ''}، من خلال صفحة فواتيرك الآمنة`;
        input.disabled = false;
        option.parentElement.prepend(option);
        if (!touched && !sent) { input.checked = true; button.innerHTML = buttonText.online; }
    })();

    // From the order that was just saved to the gateway's page. Without it, the order is still there
    // and the customer can pay another way.
    async function goPay(data) {
        const d = await apiFetch('/api/pay/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: data.payToken, lang: isEN ? 'en' : 'ar' }) });
        window.location.href = d.url || `/pages/${isEN ? 'en' : 'ar'}/payment.html?p=${d.key}`;
    }

    // The order is saved, and the chosen way to pay takes the form's place. The other way stays one
    // press away, without sending the order again. The order is with us now, so the cart is emptied.
    function showPay(data, way) {
        sent = true;
        render(getCart());
        saveCart([]);
        updateCartBadge();
        const box = form.closest('.checkout-box');
        const layout = form.closest('.checkout-container');
        box.innerHTML = `<h3><i class="fas fa-circle-check"></i> ${isEN ? 'We have received your request' : 'تم تلقي طلبك'}</h3>
            <div data-way="bank"><p>${isEN ? 'Transfer the amount to either account, then send the receipt to customer service to confirm your registration.' : 'حوّل المبلغ على أي حساب من الحسابين، ثم أرسل الإيصال إلى خدمة العملاء لتأكيد تسجيلك.'}</p><div class="checkout-bank"></div>
                <p class="checkout-other"><button type="button" data-to="service">${isEN ? 'Pay with customer service instead' : 'أو أكمل الدفع مع خدمة العملاء'}</button></p></div>
            <div data-way="service" class="checkout-service"><p>${isEN ? 'Your order details are ready in the message. Send it, and our team completes the payment with you.' : 'تفاصيل طلبك جاهزة في الرسالة. أرسلها، وسيكمل معك فريقنا الدفع.'}</p>
                <a class="btn-primary" data-service href="${esc(whatsappLink(data.whatsappText))}" target="_blank" rel="noopener">${isEN ? 'Complete the payment on WhatsApp' : 'إكمال الدفع عبر واتساب'} <i class="fab fa-whatsapp" aria-hidden="true"></i></a>
                <p class="checkout-other"><button type="button" data-to="bank">${isEN ? 'Pay by bank transfer instead' : 'أو ادفع بالتحويل البنكي'}</button></p></div>`;
        const show = (w) => box.querySelectorAll('[data-way]').forEach((x) => { x.hidden = x.dataset.way !== w; });
        box.querySelectorAll('[data-to]').forEach((b) => b.addEventListener('click', () => show(b.dataset.to)));
        show(way);
        const intro = isEN ? 'Hello, this is my bank transfer receipt.' : 'السلام عليكم، هذا إيصال التحويل البنكي.';
        window.NibrasBank.render(box.querySelector('.checkout-bank'), { receiptText: `${intro}\n\n${data.whatsappText}` });
        if (data.receiptToken) {
            const place = document.createElement('div');
            box.querySelector('.checkout-bank .bank-send').before(place);
            receiptBox(place, { send: (body) => { body.append('token', data.receiptToken); return apiFetch('/api/inquiries/receipt', { method: 'POST', body }); } });
        }
        if (fromApp) {
            const back = document.createElement('p');
            back.className = 'checkout-app';
            back.innerHTML = `<a class="btn-primary" href="nibras://orders?sent=1">${isEN ? 'Back to the app' : 'العودة إلى التطبيق'}</a>`;
            box.append(back);
        }
        layout.classList.add('is-sent');
        window.scrollTo({ top: window.scrollY + layout.getBoundingClientRect().top - 110, behavior: 'smooth' });
    }

    render(getCart());
    render(await refreshCart());

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!getCart().length) { const s = document.getElementById('chkProgram'); showToast(isEN ? 'Choose your program first.' : 'اختر برنامجك أولاً.', true); if (s) s.focus(); return; }
        if (!checkRules(form)) return;
        const value = (id) => document.getElementById(id).value.trim();
        const original = button.innerHTML;
        const paymentMethod = method();
        button.disabled = true;
        button.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${isEN ? 'Sending...' : 'جاري الإرسال...'}`;
        try {
            const data = await apiFetch('/api/inquiries/enrollment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: value('chkName'),
                    email: value('chkEmail'),
                    phone: value('chkPhone'),
                    country: value('chkCountry'),
                    courseIds: getCart().map((item) => item.id),
                    pdfIds: getCart().filter((item) => item.pdf).map((item) => item.id),
                    paymentMethod,
                    lang: isEN ? 'en' : 'ar'
                })
            });
            if (paymentMethod === 'online') {
                if (data.payToken) {
                    try { await goPay(data); return; } catch (err) { showToast(err.message, true); }
                } else showToast(isEN ? 'Online payment is not available now. Choose another way.' : 'الدفع الإلكتروني غير متاح الآن. اختر طريقة أخرى.', true);
            }
            showPay(data, paymentMethod === 'online' ? 'service' : paymentMethod);
        } catch (err) {
            showToast(err.message, true);
            // The cart held programs that closed in the meantime: show what is left
            if (err.status === 409) render(await refreshCart());
            button.disabled = false;
            button.innerHTML = original;
        }
    });
}

// The app in every footer: Android from the website itself (or Google Play once it is there), and the
// App Store as coming soon until it is published. Nothing shows while there is no app to download.
function renderStores(data) {
    const s = (data && data.stores) || {}, apk = data && data.app;
    const isEN = document.documentElement.lang === 'en', L = isEN ? 'en' : 'ar';
    const store = (k) => (/^https:\/\//i.test(s[k] || '') ? s[k] : '');
    const pill = (href, icon, small, name, out) => `<a href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ''}><i class="${icon}" aria-hidden="true"></i><span><small>${small}</small><b dir="ltr">${name}</b></span></a>`;
    const from = isEN ? 'Get the app on' : 'حمّل التطبيق من';
    const android = store('android') ? pill(store('android'), 'fab fa-google-play', from, 'Google Play', true)
        : apk ? pill(`/pages/${L}/app.html`, 'fab fa-android', isEN ? 'Download for' : 'حمّل التطبيق', 'Android') : '';
    const ios = store('ios') ? pill(store('ios'), 'fab fa-apple', from, 'App Store', true)
        : android ? `<span class="app-soon"><i class="fab fa-apple" aria-hidden="true"></i><span><small>${isEN ? 'Coming soon to the' : 'قريباً على'}</small><b dir="ltr">App Store</b></span></span>` : '';
    if (android || ios) document.querySelectorAll('.footer-pay').forEach((el) => {
        if (!el.parentElement.querySelector('.footer-apps')) el.insertAdjacentHTML('afterend', `<div class="footer-apps">${android}${ios}</div>`);
    });
    // the app's own page: the version and size of the file, and a word to those on an iPhone
    const meta = document.querySelector('[data-apk-meta]');
    if (meta && apk) meta.textContent = [meta.textContent, apk.version && `${meta.dataset.ver} ${apk.version}`, `${apk.mb} ${meta.dataset.mb}`].filter(Boolean).join(' · ');
    const note = document.querySelector('[data-iphone]');
    if (note && /iPhone|iPad|iPod/.test(navigator.userAgent)) note.hidden = false;
}

// The footer links of every page, as the owner set them (Website → Links): platform icon + address
function renderSiteLinks(data) {
    const links = data && data.links;
    const platforms = (data && data.platforms) || (typeof NIBRAS_CONTENT !== 'undefined' ? NIBRAS_CONTENT.platforms : []) || [];
    if (!Array.isArray(links) || !links.length) return;
    const iconOf = (key) => (platforms.find((p) => p.key === key) || { icon: 'fas fa-globe' }).icon;
    const html = links.map((l) => {
        const external = /^https?:/i.test(l.url);
        const href = /^(https?:\/\/|mailto:|tel:)/i.test(l.url) ? esc(l.url) : '#';
        return `<a href="${href}" class="social-link" aria-label="${esc(l.label || l.platform)}" title="${esc(l.label || l.platform)}"${external ? ' target="_blank" rel="noopener"' : ''}><i class="${esc(iconOf(l.platform))}" aria-hidden="true"></i></a>`;
    }).join('');
    document.querySelectorAll('.social-links').forEach((el) => { el.innerHTML = html; });
}

// Professional or academic master's (the masters page): the owner writes it in Website → Master's
function renderMasterCompare(data, isEN) {
    const box = document.querySelector('[data-master-compare]');
    const c = data && data.masterCompare;
    if (!box) return;
    if (!c || c.visible === false || !Array.isArray(c.rows) || !c.rows.length) { box.hidden = true; return; }
    const p = (k) => (isEN && c[`${k}En`]) || c[`${k}Ar`] || '';
    const r = (row, k) => (isEN && row[`${k}En`]) || row[`${k}Ar`] || '';
    const contact = isEN ? '/pages/en/contact.html' : '/pages/ar/contact.html';
    box.hidden = false;
    box.innerHTML = `
        <div class="container">
            <div class="section-header">
                <h2 class="section-title">${esc(p('title'))}</h2>
                ${p('intro') ? `<p class="section-subtitle">${esc(p('intro'))}</p>` : ''}
            </div>
            <div class="mc">
                <div class="mc__head">
                    <span></span>
                    <span class="mc__col mc__col--pro"><i class="fas fa-briefcase" aria-hidden="true"></i> ${esc(p('professional'))}</span>
                    <span class="mc__col mc__col--aca"><i class="fas fa-book-open" aria-hidden="true"></i> ${esc(p('academic'))}</span>
                </div>
                ${c.rows.map((row) => `
                <div class="mc__row">
                    <span class="mc__aspect">${esc(r(row, 'aspect'))}</span>
                    <span class="mc__cell mc__cell--pro" data-label="${esc(p('professional'))}">${esc(r(row, 'professional'))}</span>
                    <span class="mc__cell mc__cell--aca" data-label="${esc(p('academic'))}">${esc(r(row, 'academic'))}</span>
                </div>`).join('')}
            </div>
            ${p('note') ? `<p class="mc__note"><i class="fas fa-circle-info" aria-hidden="true"></i> ${esc(p('note'))}</p>` : ''}
            ${p('cta') ? `<div class="mc__cta"><a class="btn-primary" href="${contact}">${esc(p('cta'))}</a></div>` : ''}
        </div>`;
}


// ---- "How do I sign up?" (26 Nov 2026): the tutorial video opens in a window on the sign-in and
// sign-up pages only. Nothing is downloaded until the button is pressed.
function openHowtoVideo() {
    const isEN = document.documentElement.lang === 'en';
    let dlg = document.getElementById('howtoDialog');
    if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.id = 'howtoDialog';
        dlg.className = 'howto-modal';
        dlg.innerHTML = `<div class="howto-modal__head"><strong>${isEN ? 'How to sign up and follow your studies' : 'كيف تسجّل وتتابع دراستك'}</strong>
            <button type="button" class="howto-modal__close" aria-label="${isEN ? 'Close' : 'إغلاق'}"><i class="fas fa-xmark" aria-hidden="true"></i></button></div>
            <video controls playsinline preload="none" poster="/assets/video/how-to-register.jpg"></video>`;
        document.body.appendChild(dlg);
        const video = dlg.querySelector('video');
        const close = () => { video.pause(); dlg.close(); };
        dlg.querySelector('.howto-modal__close').addEventListener('click', close);
        dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
        dlg.addEventListener('close', () => video.pause());
    }
    const video = dlg.querySelector('video');
    if (!video.getAttribute('src')) video.src = '/assets/video/how-to-register.mp4';
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    video.play().catch(() => {});
}
document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-howto]');
    if (b) { e.preventDefault(); openHowtoVideo(); }
});

// ---- Articles (5 Dec 2026): the cards on the home page and at /articles ----
// Starred ("featured") articles come first; the server sorts them.
window.NibrasArticles = (function () {
    const en = () => document.documentElement.lang === 'en';
    const href = (a) => `${en() ? '/en' : ''}/articles/${encodeURIComponent(a.slug)}`;
    const pick = (a, f) => (en() ? a[`${f}En`] || a[`${f}Ar`] : a[`${f}Ar`] || a[`${f}En`]) || '';
    const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trim()}…` : s);
    function card(a) {
        return `<a class="article-card${a.featured ? ' is-featured' : ''}" href="${href(a)}">`
            + `<span class="article-card__img">${a.image ? `<img ${picAttrs(a.image, CARD_SIZES)} alt="" loading="lazy" width="800" height="420" />` : '<i class="fas fa-feather-pointed" aria-hidden="true"></i>'}</span>`
            + `<span class="article-card__body">${a.featured ? `<span class="article-star"><i class="fas fa-star" aria-hidden="true"></i> ${en() ? 'Featured' : 'مميز'}</span>` : ''}`
            + `<strong>${esc(pick(a, 'title'))}</strong><span class="article-card__excerpt">${esc(cut(pick(a, 'excerpt'), 180))}</span></span></a>`;
    }
    // grid: where the cards go; opts.limit, opts.more (a "load more" button), opts.section (hidden when there are none)
    async function list(grid, opts = {}) {
        if (!grid) return;
        const limit = opts.limit || 6;
        let page = 1;
        const load = async (append) => {
            try {
                const d = await apiFetch(`/api/articles?limit=${limit}&page=${page}`);
                const html = (d.items || []).map(card).join('');
                if (append) grid.insertAdjacentHTML('beforeend', html);
                else grid.innerHTML = html || (opts.section ? '' : `<p class="empty-note">${esc(grid.dataset.empty || '')}</p>`);
                if (opts.section) opts.section.hidden = !d.total;
                if (opts.more) opts.more.hidden = page * limit >= d.total;
            } catch (e) {
                if (opts.section) opts.section.hidden = true;
                else grid.innerHTML = '';
            }
        };
        if (opts.more) opts.more.addEventListener('click', () => { page += 1; load(true); });
        await load(false);
    }
    return { list, card };
}());

// The registration form's page names online payment as "coming soon" (30 Dec 2026: the gateway is on).
// Once the server says so, that box says it is open and leads to the checkout.
document.addEventListener('DOMContentLoaded', async () => {
    const box = document.querySelector('.pay-way.is-soon');
    if (!box) return;
    let on;
    try { on = await apiFetch('/api/pay/options'); } catch (e) { return; }
    if (!on.on) return;
    const en = document.documentElement.lang === 'en';
    box.classList.remove('is-soon');
    if (!on.applePay) box.querySelectorAll('.fa-cc-apple-pay').forEach((i) => i.remove());
    const pill = box.querySelector('.soon-pill');
    if (pill) pill.remove();
    box.querySelector('p').textContent = en ? `By bank card${on.applePay ? ' or Apple Pay' : ''}, on the secure page of Fawaterak` : `بالبطاقة البنكية${on.applePay ? ' أو Apple Pay' : ''}، من خلال صفحة فواتيرك الآمنة`;
    const go = document.createElement('a');
    go.className = 'btn-primary';
    go.href = `/pages/${en ? 'en' : 'ar'}/checkout.html`;
    go.textContent = en ? 'Pay online' : 'ادفع أونلاين';
    box.append(go);
});
