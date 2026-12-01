/* ==========================================================================
   dmir3r_ Portfolio v2.0 — Main Interactive Engine
   Features: Theme, VI/EN i18n, 3D Hero Tilt, Spotlight Cards, Live Clock,
             Web Audio Lo-Fi Synth, Skills Filter, Projects + Sorting Lab,
             Supercharged LHQ-OS v3.0 Shell, Command Palette (Ctrl+K), Matrix
   ========================================================================== */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  /* ------------------------------------------------------------------------
   * SECURITY & DOM SANITIZATION HELPERS
   * ------------------------------------------------------------------------ */
  const ALLOWED_LANGS = new Set(['vi', 'en']);
  const ALLOWED_THEMES = new Set(['dark', 'light']);
  const ALLOWED_SKILL_FILTERS = new Set(['all', 'dev', 'foundations', 'tools']);
  const ALLOWED_I18N_TAGS = new Set(['STRONG', 'SPAN']);
  const SAFE_CLASS_RE = /^[a-zA-Z0-9\s\-_:\/\[\].]+$/;

  function safeStorageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage failures (private browsing / restricted storage)
    }
  }

  function sanitizeLang(val) {
    return ALLOWED_LANGS.has(val) ? val : 'vi';
  }

  function sanitizeTheme(val) {
    return ALLOWED_THEMES.has(val) ? val : 'dark';
  }

  function sanitizeSkillFilter(val) {
    return ALLOWED_SKILL_FILTERS.has(val) ? val : 'all';
  }

  function sanitizeIconName(name, fallback = 'circle') {
    if (typeof name !== 'string') return fallback;
    const trimmed = name.trim();
    return /^[a-z0-9-]+$/i.test(trimmed) ? trimmed : fallback;
  }

  function clampPercent(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.min(100, num));
  }

  function sanitizeUserInput(str, maxLen = 500) {
    if (typeof str !== 'string') return '';
    return str.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  }

  function sanitizeUrl(url, { allowRelative = true } = {}) {
    if (typeof url !== 'string') return '';
    if (/[\u0000-\u001F\u007F]/.test(url)) return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    // Reject protocol-relative and backslash tricks (//evil.com, /\evil.com, \\evil.com)
    if (trimmed.startsWith('//') || trimmed.startsWith('\\') || trimmed.startsWith('/\\')) {
      return '';
    }

    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    if (hasScheme) {
      try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
      } catch {
        return '';
      }
    }

    if (!allowRelative) return '';

    try {
      const dummyBase = 'https://dmir3r.invalid/portfolio/';
      const parsed = new URL(trimmed, dummyBase);
      if (parsed.origin !== 'https://dmir3r.invalid' || parsed.protocol !== 'https:') {
        return '';
      }
      return trimmed;
    } catch {
      return '';
    }
  }

  function createEl(tag, className = '', text = '') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== '') el.textContent = text;
    return el;
  }

  function createLucideIcon(name, className, fallback = 'circle') {
    const icon = document.createElement('i');
    icon.setAttribute('data-lucide', sanitizeIconName(name, fallback));
    if (className) icon.className = className;
    return icon;
  }

  function createExternalLink(href, className = '') {
    const a = document.createElement('a');
    a.setAttribute('href', href);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
    if (className) a.className = className;
    return a;
  }

  function openSafeExternalUrl(url) {
    const safeUrl = sanitizeUrl(url, { allowRelative: false });
    if (!safeUrl) return;
    const win = window.open(safeUrl, '_blank', 'noopener,noreferrer');
    if (win) win.opener = null;
  }

  async function writeClipboardText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (!ok) throw new Error('Clipboard copy failed');
  }

  // Strictly allow only <strong> and <span> with validated utility classes from i18n
  function setSafeI18nContent(el, val) {
    if (!el || typeof val !== 'string') return;
    if (!val.includes('<') && !val.includes('&')) {
      el.textContent = val;
      return;
    }
    if (typeof DOMParser === 'undefined') {
      el.textContent = val;
      return;
    }
    try {
      const doc = new DOMParser().parseFromString(val, 'text/html');
      const frag = document.createDocumentFragment();

      const appendSanitized = (sourceNode, targetParent) => {
        sourceNode.childNodes.forEach((child) => {
          if (child.nodeType === Node.TEXT_NODE) {
            targetParent.appendChild(document.createTextNode(child.nodeValue || ''));
          } else if (child.nodeType === Node.ELEMENT_NODE && ALLOWED_I18N_TAGS.has(child.tagName)) {
            const safeNode = document.createElement(child.tagName.toLowerCase());
            const cls = child.getAttribute('class');
            if (cls && SAFE_CLASS_RE.test(cls)) {
              safeNode.setAttribute('class', cls);
            }
            appendSanitized(child, safeNode);
            targetParent.appendChild(safeNode);
          }
        });
      };

      appendSanitized(doc.body, frag);
      el.replaceChildren(frag);
    } catch {
      el.textContent = val;
    }
  }

  const safeCreateIcons = () => {
    try {
      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error('Lucide icon init failed:', err);
    }
  };
  safeCreateIcons();

  /* ------------------------------------------------------------------------
   * 0. SIGNATURE DRAWING SPLASH INTRO (~3s SMOOTH HANDWRITTEN ANIMATION)
   * ------------------------------------------------------------------------ */
  const introEl = document.getElementById('signature-intro');
  const sigSvg = document.getElementById('signature-svg');
  const sigPath = document.getElementById('signature-path');
  const sigPen = document.getElementById('signature-pen');
  const sigCaption = document.getElementById('signature-caption');
  const sigSkipBtn = document.getElementById('signature-skip-btn');
  let introTimers = [];
  let introRaf = null;

  function clearIntroTimers() {
    introTimers.forEach((t) => clearTimeout(t));
    introTimers = [];
    if (introRaf !== null) {
      cancelAnimationFrame(introRaf);
      introRaf = null;
    }
  }

  function hideSignatureIntro() {
    clearIntroTimers();
    if (sigPen) sigPen.setAttribute('opacity', '0');
    introEl?.classList.add('is-hidden');
    document.body.style.overflow = '';
  }

  // Two-phase C1-continuous signature easing:
  // Phase 1 (first ~52% of stroke, big sweeping curve up to just before the middle loop): 2030ms
  // Phase 2 (remaining ~48%, middle loop + tail whip): 690ms
  function evaluateSignatureProgress(elapsed, phase1Ms, phase2Ms, splitRatio) {
    const m1 = 1.15; // Smooth exit slope at the end of Phase 1 (no stutter)
    if (elapsed <= phase1Ms) {
      const u = Math.max(0, Math.min(1, elapsed / phase1Ms));
      const h1 = (m1 - 2) * u * u * u + (3 - m1) * u * u;
      return splitRatio * h1;
    }
    const w = Math.max(0, Math.min(1, (elapsed - phase1Ms) / phase2Ms));
    const vJoin = (m1 * splitRatio) / phase1Ms;
    const m2 = Math.min(2.8, (vJoin * phase2Ms) / (1 - splitRatio));
    const h2 = (m2 - 2) * w * w * w + (3 - 2 * m2) * w * w + m2 * w;
    return splitRatio + (1 - splitRatio) * h2;
  }

  function playSignatureIntro() {
    if (!introEl || !sigPath) return;
    clearIntroTimers();

    introEl.classList.remove('is-hidden');
    sigSvg?.classList.remove('is-glowing');
    sigCaption?.classList.remove('is-visible');
    document.body.style.overflow = 'hidden';

    const totalLen = sigPath.getTotalLength();
    sigPath.style.transition = 'none';
    sigPath.style.strokeDasharray = `${totalLen}`;
    sigPath.style.strokeDashoffset = `${totalLen}`;

    const phase1Duration = 2030; // 2.03s for the opening sweeping stroke
    const phase2Duration = 690;  // 0.69s for the rest (loop + tail sweep)
    const totalDuration = phase1Duration + phase2Duration;
    const splitRatio = 0.52;     // ~760 / 1460 of SVG path length (exact pen dot in preview)
    const startDelay = 160;
    let startTime = null;
    let captionShown = false;

    function animateStroke(timestamp) {
      if (startTime === null) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const raw = Math.min(1, elapsed / totalDuration);
      const progress = evaluateSignatureProgress(elapsed, phase1Duration, phase2Duration, splitRatio);
      const drawnLen = totalLen * progress;

      sigPath.style.strokeDashoffset = `${totalLen - drawnLen}`;

      if (sigPen) {
        const pt = sigPath.getPointAtLength(drawnLen);
        sigPen.setAttribute('cx', pt.x.toFixed(1));
        sigPen.setAttribute('cy', pt.y.toFixed(1));
        sigPen.setAttribute('opacity', raw > 0.96 ? String((1 - raw) / 0.04) : '0.95');
      }

      if (!captionShown && elapsed >= phase1Duration * 0.92) {
        captionShown = true;
        sigCaption?.classList.add('is-visible');
      }

      if (raw < 1) {
        introRaf = requestAnimationFrame(animateStroke);
      } else {
        introRaf = null;
        if (sigPen) sigPen.setAttribute('opacity', '0');
        sigSvg?.classList.add('is-glowing');
        introTimers.push(setTimeout(hideSignatureIntro, 650));
      }
    }

    introTimers.push(
      setTimeout(() => {
        introRaf = requestAnimationFrame(animateStroke);
      }, startDelay)
    );
  }

  sigSkipBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    hideSignatureIntro();
  });
  introEl?.addEventListener('click', hideSignatureIntro);
  playSignatureIntro();

  /* ------------------------------------------------------------------------
   * 1. I18N DICTIONARY (VI / EN)
   * ------------------------------------------------------------------------ */
  const i18n = {
    vi: {
      'nav.about': 'Giới thiệu',
      'nav.skills': 'Kỹ năng',
      'nav.projects': 'Dự án',
      'nav.journey': 'Hành trình',
      'nav.contact': 'Liên hệ',
      'nav.quick': 'Tìm nhanh',
      'hero.badge': 'Computer Science Student • TDTU K30',
      'hero.greeting': 'Xin chào, mình là',
      'hero.lead': 'Sinh viên năm nhất ngành <strong class="text-heading font-semibold">Khoa học Máy tính (Computer Science)</strong> tại Đại học Tôn Đức Thắng (TDTU). Đam mê thuật toán, phần cứng PC, gaming và bóng rổ.',
      'hero.ctaProjects': 'Xem Dự án',
      'hero.ctaTerminal': 'Mở Terminal',
      'hero.cmdHint': 'Nhấn',
      'hero.statTech': 'Kỹ năng',
      'hero.statHoops': 'Bóng rổ',
      'about.title': 'Tiểu sử & Hệ sinh thái cá nhân',
      'about.eduTitle': 'Hồ sơ Học vấn & Định hướng',
      'about.eduDesc': 'Hiện tại mình là sinh viên năm nhất chuyên ngành <strong class="text-heading">Khoa học Máy tính (Computer Science)</strong> tại <strong class="text-emerald-400">Trường Đại học Tôn Đức Thắng (TDTU)</strong>. Mình tập trung rèn luyện nền tảng vững chắc về thuật toán, cấu trúc dữ liệu, lập trình hệ thống với C/C++, Python, Java và tư duy toán học để xây dựng các sản phẩm phần mềm chất lượng.',
      'about.locLabel': 'Vị trí hiện tại',
      'about.country': 'Việt Nam',
      'about.pcTitle': 'Phần cứng PC',
      'about.pcDesc': 'Tự tìm hiểu kiến trúc phần cứng, tối ưu airflow/hiệu năng, tự tay lắp ráp và nâng cấp linh kiện máy tính cá nhân.',
      'about.gameDesc': 'Đam mê các tựa game chiến thuật, co-op săn quái và FPS đòi hỏi phản xạ nhanh.',
      'about.lifeTitle': 'Thể thao & Focus Audio',
      'about.lifeDesc': 'Cân bằng giữa màn hình code, bóng rổ, cầu lông và một chút nhạc chillin when knuckling down.',
      'skills.title': 'Kỹ năng & Nền tảng',
      'skills.all': 'Tất cả',
      'skills.dev': 'Lập trình',
      'skills.foundations': 'Nền tảng',
      'skills.tools': 'Công cụ',
      'projects.title': 'Dự án cá nhân',
      'projects.subtitle': 'Quản lý danh sách dự án trong projects.js',
      'terminal.hint': 'Hỗ trợ Tab tự điền lệnh, ↑/↓ lịch sử, neofetch & matrix easter egg.',
      'terminal.quickLabel': 'Lệnh nhanh:',
      'journey.title': 'Hành trình học tập',
      'journey.m1Date': '2026 – Hiện tại',
      'journey.m1Title': 'Sinh viên ngành Khoa học Máy tính — Đại học Tôn Đức Thắng (TDTU)',
      'journey.m1Desc': 'Chính thức theo học chuyên ngành <span class="text-emerald-400 font-medium">Khoa học Máy tính (Computer Science)</span> tại TDTU. Tập trung chuyên sâu vào lập trình C/C++ (STL), Python, Java, cấu trúc dữ liệu &amp; giải thuật, đại số tuyến tính và mạng máy tính.',
      'journey.m2Title': 'Hoàn thành chứng chỉ IELTS (IDP Vietnam)',
      'journey.m2Desc': 'Đạt chứng chỉ tiếng Anh học thuật <span class="text-heading font-medium">IELTS tại IDP Vietnam</span>, tạo lợi thế lớn trong việc đọc hiểu tài liệu chuyên ngành, nghiên cứu công nghệ mới và học tập trong môi trường chuẩn quốc tế.',
      'journey.m3Date': 'Trước 2026',
      'journey.m3Title': 'Hoàn thành khoá đào tạo nhân tài 12 năm của Bộ Giáo dục và Đào tạo',
      'journey.m3Desc': 'Đạt chuỗi tốt nghiệp và lên lớp liên tục trong vòng 12 năm học tập, đạt "giải khát" trong vòng 3 năm liên tục tham gia đấu trường <span class="text-orange-400 font-medium">3x3 Bóng rổ</span>.',
      'contact.title': 'Kết nối cùng Hoàng Quân',
      'contact.desc': 'Bạn muốn tìm một đồng đội code có tâm, một người bạn mê build PC, hay đơn giản là rủ đánh Liên Minh & CS2 cùng? Đừng ngại nhắn tin hoặc kết nối qua các kênh dưới đây nhé!',
      'contact.copy': 'Sao chép',
    },
    en: {
      'nav.about': 'About',
      'nav.skills': 'Skills',
      'nav.projects': 'Projects',
      'nav.journey': 'Journey',
      'nav.contact': 'Contact',
      'nav.quick': 'Quick Find',
      'hero.badge': 'Computer Science Student • TDTU K30',
      'hero.greeting': "Hi there, I'm",
      'hero.lead': 'Computer Science freshman at <strong class="text-heading font-semibold">Ton Duc Thang University (TDTU)</strong>. Passionate about algorithms, DIY PC hardware, gaming and basketball.',
      'hero.ctaProjects': 'Explore Projects',
      'hero.ctaTerminal': 'Open Terminal',
      'hero.cmdHint': 'Press',
      'hero.statTech': 'Skills',
      'hero.statHoops': 'Hoops',
      'about.title': 'Profile & Personal Ecosystem',
      'about.eduTitle': 'Education & Direction',
      'about.eduDesc': 'Currently a freshman majoring in <strong class="text-heading">Computer Science</strong> at <strong class="text-emerald-400">Ton Duc Thang University (TDTU)</strong>. Focusing on strong foundations in data structures, algorithms, systems programming (C/C++, Python, Java), and applied mathematics.',
      'about.locLabel': 'Current Location',
      'about.country': 'Vietnam',
      'about.pcTitle': 'PC Hardware',
      'about.pcDesc': 'Exploring hardware architecture, airflow tuning, and building & upgrading custom desktop rigs hands-on.',
      'about.gameDesc': 'Enjoying tactical strategy, co-op monster hunting, and fast-paced competitive FPS titles.',
      'about.lifeTitle': 'Sports & Focus Audio',
      'about.lifeDesc': 'Balancing coding sessions with basketball, badminton, and a bit of chill music when knuckling down.',
      'skills.title': 'Skills & Foundations',
      'skills.all': 'All',
      'skills.dev': 'Programming',
      'skills.foundations': 'Foundations',
      'skills.tools': 'Tools',
      'projects.title': 'Personal Projects',
      'projects.subtitle': 'Manage & add projects easily in projects.js',
      'terminal.hint': 'Supports Tab autocomplete, ↑/↓ history, neofetch & matrix easter egg.',
      'terminal.quickLabel': 'Quick cmds:',
      'journey.title': 'Academic Journey',
      'journey.m1Date': '2026 – Present',
      'journey.m1Title': 'B.Sc. in Computer Science — Ton Duc Thang University (TDTU)',
      'journey.m1Desc': 'Pursuing <span class="text-emerald-400 font-medium">Computer Science</span> at TDTU, focusing on C/C++ (STL), Python, Java, Data Structures &amp; Algorithms, Linear Algebra, and Computer Networks.',
      'journey.m2Title': 'IELTS Academic Certificate (IDP Vietnam)',
      'journey.m2Desc': 'Achieved <span class="text-heading font-medium">IELTS Academic certification at IDP Vietnam</span>, empowering direct reading of technical papers, docs, and global collaboration.',
      'journey.m3Date': 'Before 2026',
      'journey.m3Title': 'Completed the 12-Year Talent Program of the Ministry of Education & Training',
      'journey.m3Desc': 'Maintained an unbroken 12-year grade-advancement streak and won "refreshment awards" across 3 consecutive years competing in <span class="text-orange-400 font-medium">3x3 Basketball</span>.',
      'contact.title': 'Connect with Hoàng Quân',
      'contact.desc': 'Looking for a reliable coding teammate, a PC hardware buddy, or a squadmate for League & CS2? Feel free to reach out via email or socials below!',
      'contact.copy': 'Copy',
    },
  };

  let currentLang = sanitizeLang(safeStorageGet('dmir3r_lang'));
  let currentSkillFilter = 'all';

  /* ------------------------------------------------------------------------
   * 2. TOAST NOTIFICATION
   * ------------------------------------------------------------------------ */
  const toastEl = document.getElementById('toast');
  const toastMsgEl = document.getElementById('toast-message');
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl || !toastMsgEl) return;
    toastMsgEl.textContent = msg;
    toastEl.classList.remove('opacity-0', '-translate-y-3');
    toastEl.classList.add('opacity-100', 'translate-y-0');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('opacity-100', 'translate-y-0');
      toastEl.classList.add('opacity-0', '-translate-y-3');
    }, 2600);
  }

  /* ------------------------------------------------------------------------
   * 3. THEME MANAGER (DARK / LIGHT)
   * ------------------------------------------------------------------------ */
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const sunIcon = document.getElementById('theme-icon-sun');
  const moonIcon = document.getElementById('theme-icon-moon');

  function applyTheme(theme) {
    const safeTheme = sanitizeTheme(theme);
    document.documentElement.setAttribute('data-theme', safeTheme);
    safeStorageSet('dmir3r_theme', safeTheme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', safeTheme === 'dark' ? '#070b14' : '#f4f7fb');
    if (sunIcon && moonIcon) {
      if (safeTheme === 'dark') {
        sunIcon.classList.remove('hidden');
        moonIcon.classList.add('hidden');
      } else {
        sunIcon.classList.add('hidden');
        moonIcon.classList.remove('hidden');
      }
    }
  }

  const savedTheme = sanitizeTheme(safeStorageGet('dmir3r_theme'));
  applyTheme(savedTheme);

  function toggleTheme() {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    showToast(
      currentLang === 'vi'
        ? `Đã chuyển sang giao diện ${next === 'dark' ? 'Tối (Cyber)' : 'Sáng (Minimal)'}`
        : `Switched to ${next === 'dark' ? 'Dark Cyber' : 'Light Minimal'} theme`
    );
  }

  if (themeToggleBtn) themeToggleBtn.addEventListener('click', toggleTheme);

  /* ------------------------------------------------------------------------
   * 4. LANGUAGE SWITCHER (VI / EN)
   * ------------------------------------------------------------------------ */
  const langToggleBtn = document.getElementById('lang-toggle-btn');

  function applyLanguage(lang) {
    const safeLang = sanitizeLang(lang);
    currentLang = safeLang;
    safeStorageSet('dmir3r_lang', safeLang);
    document.documentElement.lang = safeLang;
    if (langToggleBtn) langToggleBtn.textContent = safeLang.toUpperCase();

    const dict = i18n[safeLang];
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && Object.hasOwn(dict, key)) {
        setSafeI18nContent(el, dict[key]);
      }
    });

    renderSkills(currentSkillFilter);
    renderProjects();
    updateClock();
  }

  if (langToggleBtn) {
    langToggleBtn.addEventListener('click', () => {
      const next = currentLang === 'vi' ? 'en' : 'vi';
      applyLanguage(next);
      showToast(next === 'vi' ? 'Đã chuyển ngôn ngữ: Tiếng Việt' : 'Language switched: English');
    });
  }

  /* ------------------------------------------------------------------------
   * 5. MOBILE MENU & SCROLL PROGRESS + SCROLLSPY
   * ------------------------------------------------------------------------ */
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  const scrollProgressEl = document.getElementById('scroll-progress');
  const navLinks = document.querySelectorAll('.nav-link[data-section]');

  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', () => {
      const isHidden = mobileMenu.classList.toggle('hidden');
      mobileMenuBtn.setAttribute('aria-expanded', String(!isHidden));
    });
    document.querySelectorAll('.mobile-nav-link').forEach((link) => {
      link.addEventListener('click', () => {
        mobileMenu.classList.add('hidden');
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  function onScroll() {
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, (window.scrollY / docHeight) * 100) : 0;
    if (scrollProgressEl) scrollProgressEl.style.width = `${pct}%`;

    // ScrollSpy
    const sections = ['about', 'skills', 'projects', 'terminal', 'journey', 'contact'];
    let activeId = '';
    if (window.scrollY >= 160) {
      for (const id of sections) {
        const sec = document.getElementById(id);
        if (sec) {
          const rect = sec.getBoundingClientRect();
          if (rect.top <= 180) activeId = id;
        }
      }
    }
    navLinks.forEach((link) => {
      link.classList.toggle('active', link.getAttribute('data-section') === activeId);
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ------------------------------------------------------------------------
   * 6. HERO TYPING ANIMATION & 3D TILT CARD + SPOTLIGHT HOVER
   * ------------------------------------------------------------------------ */
  const typingEl = document.getElementById('typing-text');
  const typingPhrases = {
    vi: [
      'Sinh viên Khoa học Máy tính @ TDTU',
      'DIY PC Hardware & Tech Enthusiast',
      'Bôn lờ số 1 TDT 🏀',
      'Za trưởng top 2 không ai top 1',
    ],
    en: [
      'Computer Science Student @ TDTU',
      'DIY PC Builder & Tech Enthusiast',
      'Basketball Hoops Player 🏀',
      'Building Clean Interactive Web Apps',
    ],
  };
  let phraseIdx = 0;
  let charIdx = 0;
  let isDeleting = false;

  function typeLoop() {
    if (!typingEl) return;
    const list = typingPhrases[currentLang] || typingPhrases.vi;
    const phrase = list[phraseIdx % list.length];

    if (isDeleting) {
      charIdx = Math.max(0, charIdx - 1);
    } else {
      charIdx = Math.min(phrase.length, charIdx + 1);
    }
    typingEl.textContent = phrase.substring(0, charIdx);

    let delay = isDeleting ? 35 : 68;
    if (!isDeleting && charIdx === phrase.length) {
      delay = 1850;
      isDeleting = true;
    } else if (isDeleting && charIdx === 0) {
      isDeleting = false;
      phraseIdx = (phraseIdx + 1) % list.length;
      delay = 360;
    }
    setTimeout(typeLoop, delay);
  }
  typeLoop();

  // 3D Micro-Tilt on Hero Card (Desktop pointer only)
  const heroCard = document.getElementById('hero-tilt-card');
  if (heroCard && window.matchMedia('(hover: hover)').matches) {
    heroCard.addEventListener('mousemove', (e) => {
      const rect = heroCard.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      heroCard.style.transform = `rotateY(${x * 9}deg) rotateX(${-y * 9}deg) translateZ(6px)`;
    });
    heroCard.addEventListener('mouseleave', () => {
      heroCard.style.transform = 'rotateY(0deg) rotateX(0deg) translateZ(0px)';
    });
  }

  // Spotlight radial glow tracking on all .spotlight-card elements
  if (window.matchMedia('(hover: hover)').matches) {
    document.addEventListener('mousemove', (e) => {
      const card = e.target.closest('.spotlight-card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      card.style.setProperty('--my', `${e.clientY - rect.top}px`);
    });
  }

  /* ------------------------------------------------------------------------
   * 7. LIVE HCMC CLOCK & TIME-AWARE STATUS + INTERACTIVE PC HARDWARE CHIPS
   * ------------------------------------------------------------------------ */
  const clockEl = document.getElementById('live-clock');
  const activityEl = document.getElementById('live-activity');
  const heroStatusPill = document.getElementById('hero-status-pill');

  function updateClock() {
    const now = new Date();
    let hour = now.getHours();
    try {
      const fmt = new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
      if (clockEl) clockEl.textContent = fmt.format(now);
      const hFmt = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: 'numeric',
        hour12: false,
      });
      hour = parseInt(hFmt.format(now), 10);
    } catch {
      if (clockEl) clockEl.textContent = now.toLocaleTimeString('vi-VN');
    }

    let statusVi = 'Đang code & học CS';
    let statusEn = 'Coding & Studying CS';
    let shortTag = '⚡ Coding';

    if (hour >= 0 && hour < 6) {
      statusVi = 'Chế độ ngủ nạp pin 🌙';
      statusEn = 'Recharging (Sleep Mode) 🌙';
      shortTag = '🌙 Offline';
    } else if (hour >= 6 && hour < 17) {
      statusVi = 'Học tập & Lab tại TDTU';
      statusEn = 'Classes & Labs @ TDTU';
      shortTag = '🎓 Campus';
    } else if (hour >= 17 && hour < 19) {
      statusVi = 'Sân bóng rổ 3x3 / Cầu lông 🏀';
      statusEn = '3x3 Basketball / Badminton 🏀';
      shortTag = '🏀 Sports';
    } else {
      statusVi = 'Code đêm, Lo-Fi & Gaming 🎮';
      statusEn = 'Late Coding, Lo-Fi & Gaming 🎮';
      shortTag = '⚡ Active';
    }

    if (activityEl) {
      const span = activityEl.querySelector('span:last-child');
      if (span) span.textContent = currentLang === 'vi' ? statusVi : statusEn;
    }
    if (heroStatusPill) heroStatusPill.textContent = shortTag;
  }
  updateClock();
  setInterval(updateClock, 1000);

  // Interactive Hardware Spec Notes
  const hwDetailEl = document.getElementById('hw-detail');
  const hwChips = document.querySelectorAll('.hw-chip');
  const hwDescriptions = {
    gpu: {
      vi: 'GPU Graphics: Quan tâm hiệu năng raster/ray-tracing, tối ưu nhiệt độ & curve quạt khi chơi Monster Hunter Wilds và CS2.',
      en: 'GPU Graphics: Tuning thermals, fan curves, and frame pacing for Monster Hunter Wilds and CS2.',
    },
    ssd: {
      vi: 'SSD NVMe PCIe: Tốc độ đọc ghi siêu nhanh cho boot hệ điều hành, compile C++/Java và load game không chờ đợi.',
      en: 'SSD NVMe PCIe: High-throughput storage for instant OS boot, fast C++/Java builds, and zero-lag loading.',
    },
    psu: {
      vi: 'PSU Power: Luôn ưu tiên nguồn chuẩn 80+ Gold/Bronze chất lượng cao để bảo vệ toàn bộ dàn linh kiện bền bỉ lâu dài.',
      en: 'PSU Power: Prioritizing clean, reliable 80+ certified power delivery to keep every component safe and stable.',
    },
  };

  hwChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const key = chip.getAttribute('data-hw');
      hwChips.forEach((c) => c.classList.remove('border-emerald-500/40', 'ring-1', 'ring-emerald-400/40'));
      chip.classList.add('border-emerald-500/40', 'ring-1', 'ring-emerald-400/40');
      if (hwDetailEl && key && Object.hasOwn(hwDescriptions, key)) {
        hwDetailEl.textContent = hwDescriptions[key][currentLang] || '';
      }
    });
  });

  /* ------------------------------------------------------------------------
   * 8. WEB AUDIO LO-FI FOCUS SYNTH PLAYER (ZERO EXTERNAL AUDIO DEPENDENCIES)
   * ------------------------------------------------------------------------ */
  const audioPlayBtn = document.getElementById('audio-play-btn');
  const audioModeBtn = document.getElementById('audio-mode-btn');
  const audioEq = document.getElementById('audio-equalizer');
  const audioTrackName = document.getElementById('audio-track-name');
  const iconPlay = document.getElementById('audio-icon-play');
  const iconPause = document.getElementById('audio-icon-pause');

  let audioCtx = null;
  let audioTimer = null;
  let isPlaying = false;
  let modeIndex = 0;

  const synthModes = [
    {
      name: 'Midnight Coding Lo-Fi',
      chords: [
        [220.0, 261.63, 329.63, 392.0], // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 392.0], // G6
        [164.81, 196.0, 246.94, 293.66], // Em7
      ],
      wave: 'triangle',
      interval: 2200,
    },
    {
      name: 'Cyber Drift Ambient',
      chords: [
        [146.83, 220.0, 261.63, 329.63], // Dm9
        [130.81, 196.0, 246.94, 329.63], // Cmaj7
        [110.0, 164.81, 220.0, 261.63],  // Am
        [164.81, 246.94, 293.66, 392.0], // Em7
      ],
      wave: 'sine',
      interval: 2600,
    },
  ];

  let chordStep = 0;

  function playChord() {
    if (!audioCtx || !isPlaying) return;
    const mode = synthModes[modeIndex];
    const freqs = mode.chords[chordStep % mode.chords.length];
    chordStep++;

    const now = audioCtx.currentTime;
    const masterGain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(720, now);

    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.055, now + 0.45);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + mode.interval / 1000 + 0.35);

    filter.connect(masterGain);
    masterGain.connect(audioCtx.destination);

    freqs.forEach((f, idx) => {
      const osc = audioCtx.createOscillator();
      osc.type = mode.wave;
      osc.frequency.setValueAtTime(f, now + idx * 0.04);
      osc.connect(filter);
      osc.start(now + idx * 0.04);
      osc.stop(now + mode.interval / 1000 + 0.4);
    });
  }

  function startAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      showToast('Trình duyệt không hỗ trợ Web Audio API.');
      return;
    }
    try {
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    } catch {
      showToast('Không thể khởi tạo Web Audio API.');
      return;
    }

    isPlaying = true;
    audioEq?.classList.add('eq-playing');
    iconPlay?.classList.add('hidden');
    iconPause?.classList.remove('hidden');

    playChord();
    clearInterval(audioTimer);
    audioTimer = setInterval(playChord, synthModes[modeIndex].interval);
  }

  function stopAudio() {
    isPlaying = false;
    clearInterval(audioTimer);
    audioEq?.classList.remove('eq-playing');
    iconPlay?.classList.remove('hidden');
    iconPause?.classList.add('hidden');
  }

  if (audioPlayBtn) {
    audioPlayBtn.addEventListener('click', () => {
      if (isPlaying) stopAudio();
      else startAudio();
    });
  }

  if (audioModeBtn) {
    audioModeBtn.addEventListener('click', () => {
      modeIndex = (modeIndex + 1) % synthModes.length;
      if (audioTrackName) audioTrackName.textContent = synthModes[modeIndex].name;
      if (isPlaying) {
        clearInterval(audioTimer);
        playChord();
        audioTimer = setInterval(playChord, synthModes[modeIndex].interval);
      }
      showToast(`Audio: ${synthModes[modeIndex].name}`);
    });
  }

  /* ------------------------------------------------------------------------
   * 9. TECH STACK & SKILLS FILTERING (POLISHED + PROFICIENCY METER)
   * ------------------------------------------------------------------------ */
  const skillsData = [
    {
      name: 'C',
      category: 'dev',
      tag: { vi: 'Lập trình', en: 'Language' },
      levelLabel: 'Core CS',
      levelPct: 78,
      icon: 'terminal',
      accent: 'emerald',
      desc: {
        vi: 'Nền tảng lập trình cấu trúc, con trỏ, quản lý bộ nhớ và bài tập thuật toán cơ bản.',
        en: 'Structured programming, pointers, memory fundamentals, and core CS coursework.',
      },
    },
    {
      name: 'C++ (STL)',
      category: 'dev',
      tag: { vi: 'Lập trình', en: 'Language' },
      levelLabel: 'DSA Focus',
      levelPct: 72,
      icon: 'code-2',
      accent: 'cyan',
      desc: {
        vi: 'Ứng dụng Standard Template Library cho cấu trúc dữ liệu, giải thuật và tối ưu thời gian chạy.',
        en: 'Using STL containers and algorithms for data structures and competitive problem solving.',
      },
    },
    {
      name: 'Python (NumPy)',
      category: 'dev',
      tag: { vi: 'Lập trình', en: 'Language' },
      levelLabel: 'Scripting',
      levelPct: 75,
      icon: 'braces',
      accent: 'emerald',
      desc: {
        vi: 'Xử lý tính toán ma trận với NumPy, viết script tự động hóa và thử nghiệm nhanh ý tưởng.',
        en: 'Numerical computing with NumPy, quick automation scripts, and rapid prototyping.',
      },
    },
    {
      name: 'Java',
      category: 'dev',
      tag: { vi: 'Lập trình', en: 'Language' },
      levelLabel: 'OOP',
      levelPct: 74,
      icon: 'coffee',
      accent: 'cyan',
      desc: {
        vi: 'Lập trình hướng đối tượng (OOP), thiết kế lớp bài bản và tư duy kiến trúc phần mềm.',
        en: 'Object-Oriented Programming (OOP), clean class hierarchies, and software design.',
      },
    },
    {
      name: 'HTML / CSS / JS',
      category: 'dev',
      tag: { vi: 'Lập trình', en: 'Web Dev' },
      levelLabel: 'Frontend',
      levelPct: 76,
      icon: 'globe',
      accent: 'emerald',
      desc: {
        vi: 'Xây dựng giao diện responsive, Tailwind CSS và các hiệu ứng tương tác bằng JavaScript thuần.',
        en: 'Building responsive layouts with Tailwind CSS and interactive vanilla JavaScript apps.',
      },
    },
    {
      name: 'Đại số tuyến tính',
      category: 'foundations',
      tag: { vi: 'Nền tảng', en: 'Math' },
      levelLabel: 'Surviving 😅',
      levelPct: 62,
      icon: 'sigma',
      accent: 'cyan',
      barColor: 'red',
      desc: {
        vi: 'Ma trận, vector, không gian tuyến tính — nền móng toán học cho đồ họa máy tính & AI.',
        en: 'Matrices, vectors, and linear spaces — mathematical backbone for graphics & AI.',
      },
    },
    {
      name: 'Mạng máy tính',
      category: 'foundations',
      tag: { vi: 'Nền tảng', en: 'Networking' },
      levelLabel: 'Packet Tracer',
      levelPct: 68,
      icon: 'network',
      accent: 'emerald',
      desc: {
        vi: 'Mô hình OSI/TCP-IP, chia subnet IPv4 và thực hành mô phỏng topo mạng với Cisco Packet Tracer.',
        en: 'OSI/TCP-IP layers, IPv4 subnetting, and hands-on topology labs in Cisco Packet Tracer.',
      },
    },
    {
      name: 'VS Code & Visual Studio',
      category: 'tools',
      tag: { vi: 'Công cụ', en: 'IDE' },
      levelLabel: 'Daily Driver',
      levelPct: 88,
      icon: 'laptop',
      accent: 'cyan',
      desc: {
        vi: 'Môi trường phát triển chính cho C/C++, Python, Java và Web với workflow debug tối ưu.',
        en: 'Primary IDEs for C/C++, Python, Java, and Web development with streamlined debugging.',
      },
    },
    {
      name: 'Git & GitHub',
      category: 'tools',
      tag: { vi: 'Công cụ', en: 'VCS' },
      levelLabel: 'Workflow',
      levelPct: 82,
      icon: 'git-branch',
      accent: 'emerald',
      desc: {
        vi: 'Quản lý phiên bản mã nguồn, nhánh làm việc nhóm và deploy trang tĩnh qua GitHub Pages.',
        en: 'Version control, collaborative branching, and static hosting via GitHub Pages.',
      },
    },
  ];

  const skillsGrid = document.getElementById('skills-grid');
  const filterBtns = document.querySelectorAll('.skill-filter-btn');

  function renderSkills(filter = 'all') {
    if (!skillsGrid) return;
    const safeFilter = sanitizeSkillFilter(filter);
    currentSkillFilter = safeFilter;
    const filtered = safeFilter === 'all' ? skillsData : skillsData.filter((s) => s.category === safeFilter);

    const cards = filtered.map((skill) => {
      const isEmerald = skill.accent === 'emerald';
      const iconStyle = isEmerald
        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
        : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400';
      const barGradient =
        skill.barColor === 'red'
          ? 'from-red-600 to-rose-400 shadow-[0_0_10px_rgba(239,68,68,0.55)]'
          : isEmerald
          ? 'from-emerald-500 to-teal-400'
          : 'from-cyan-500 to-emerald-400';

      const article = createEl(
        'article',
        'spotlight-card surface-card border p-5 rounded-2xl flex flex-col justify-between group'
      );

      const topWrap = document.createElement('div');
      const headerRow = createEl('div', 'flex items-center justify-between gap-2 mb-3.5');

      const iconWrap = createEl(
        'div',
        `w-10 h-10 rounded-xl border ${iconStyle} flex items-center justify-center`
      );
      iconWrap.appendChild(createLucideIcon(skill.icon, 'w-5 h-5', 'code-2'));

      const badgesWrap = createEl('div', 'flex items-center gap-1.5');
      badgesWrap.append(
        createEl(
          'span',
          'font-mono text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
          String(skill.levelLabel || '')
        ),
        createEl(
          'span',
          'font-mono text-[10px] px-2 py-0.5 rounded-md surface-elevated text-faint-custom border',
          resolveText(skill.tag)
        )
      );

      headerRow.append(iconWrap, badgesWrap);

      const titleEl = createEl(
        'h3',
        'font-bold text-base text-heading group-hover:text-emerald-400 transition-colors mb-1.5',
        String(skill.name || '')
      );
      const descEl = createEl(
        'p',
        'text-xs sm:text-sm text-muted-custom leading-relaxed mb-4',
        resolveText(skill.desc)
      );

      topWrap.append(headerRow, titleEl, descEl);

      const barOuterWrap = createEl('div', 'pt-3 border-t border-subtle');
      const barTrack = createEl('div', 'h-1.5 w-full rounded-full surface-elevated overflow-hidden');
      const barFill = createEl('div', `h-full rounded-full bg-gradient-to-r ${barGradient}`);
      barFill.style.width = `${clampPercent(skill.levelPct)}%`;
      barTrack.appendChild(barFill);
      barOuterWrap.appendChild(barTrack);

      article.append(topWrap, barOuterWrap);
      return article;
    });

    skillsGrid.replaceChildren(...cards);
    safeCreateIcons();
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const selected = sanitizeSkillFilter(btn.getAttribute('data-filter'));
      filterBtns.forEach((b) => {
        b.setAttribute('aria-selected', 'false');
        b.className = 'skill-filter-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all text-muted-custom border border-transparent hover:text-heading';
      });
      btn.setAttribute('aria-selected', 'true');
      btn.className = 'skill-filter-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all bg-emerald-500/15 text-emerald-400 border border-emerald-500/40';
      renderSkills(selected);
    });
  });

  /* ------------------------------------------------------------------------
   * 10. SELECTED WORKS VERTICAL SHOWCASE RENDERER (DATA LIVES IN projects.js)
   * ------------------------------------------------------------------------ */
  const projectsGrid = document.getElementById('projects-grid');
  const projectsRangeEl = document.getElementById('projects-range');
  const projectsQuickNav = document.getElementById('projects-quick-nav');
  const defaultProjectIcons = ['globe', 'sparkles', 'network', 'terminal', 'cpu', 'folder-git-2'];

  function getProjectsList() {
    if (!Array.isArray(window.PROJECTS)) return [];
    return window.PROJECTS.filter((item) => item && typeof item === 'object' && !Array.isArray(item));
  }

  function resolveText(val) {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (typeof val === 'object') {
      const localized = Object.hasOwn(val, currentLang) ? val[currentLang] : undefined;
      const fallback = localized || (Object.hasOwn(val, 'vi') ? val.vi : undefined) || (Object.hasOwn(val, 'en') ? val.en : '');
      return typeof fallback === 'string' ? fallback : '';
    }
    return '';
  }

  function createGitHubSvgIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'w-3 h-3');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute(
      'd',
      'M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z'
    );
    svg.appendChild(path);
    return svg;
  }

  function renderProjects() {
    if (!projectsGrid) return;
    const list = getProjectsList();

    if (projectsRangeEl) {
      projectsRangeEl.textContent = list.length
        ? `01 — ${String(list.length).padStart(2, '0')}`
        : '00 — 00';
    }

    if (projectsQuickNav) {
      const navButtons = list.map((p, idx) => {
        const icon = sanitizeIconName(p.icon, defaultProjectIcons[idx % defaultProjectIcons.length]);
        const title = resolveText(p.title);
        const btn = createEl(
          'button',
          'w-7 h-7 rounded-lg surface-elevated border flex items-center justify-center text-muted-custom hover:text-emerald-400 hover:border-emerald-500/50 transition-all'
        );
        btn.type = 'button';
        btn.setAttribute('data-project-jump', `project-row-${idx}`);
        btn.setAttribute('title', title);
        btn.setAttribute('aria-label', title);
        btn.appendChild(createLucideIcon(icon, 'w-3.5 h-3.5', 'folder-git-2'));
        return btn;
      });
      projectsQuickNav.replaceChildren(...navButtons);
    }

    if (list.length === 0) {
      const emptyBox = createEl(
        'div',
        'surface-card border rounded-3xl p-8 text-center font-mono text-sm text-muted-custom'
      );
      emptyBox.append(
        document.createTextNode('Chưa có dự án nào — mở '),
        createEl('span', 'text-emerald-400', 'projects.js'),
        document.createTextNode(' để thêm dự án đầu tiên của bạn.')
      );
      projectsGrid.replaceChildren(emptyBox);
      return;
    }

    const projectCards = list.map((p, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      const title = resolveText(p.title);
      const desc = resolveText(p.desc);
      const status = typeof p.status === 'string' && p.status.trim() ? p.status.trim() : 'Project';
      const category = resolveText(p.category) || status || 'PROJECT';
      const dateStr = p.date ? String(p.date) : '';
      const icon = sanitizeIconName(p.icon, defaultProjectIcons[idx % defaultProjectIcons.length]);
      const tags = Array.isArray(p.tags) ? p.tags : [];

      const liveHref = sanitizeUrl(p.liveUrl ?? p.live);
      const downloadHref = sanitizeUrl(p.downloadUrl ?? p.download);
      const githubHref = sanitizeUrl(p.githubUrl ?? p.github);
      // Validate image/imageUrl field if present so untrusted schemes are rejected
      sanitizeUrl(p.imageUrl ?? p.image);
      const primaryHref = liveHref || downloadHref || githubHref;

      const isLive = status.toLowerCase() === 'live';
      const statusBadgeStyle = isLive
        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
        : 'bg-cyan-500/15 text-cyan-400 border-cyan-500/35';

      const article = createEl(
        'article',
        'project-row spotlight-card surface-card border rounded-3xl px-5 py-6 sm:px-8 sm:py-8 group'
      );
      article.id = `project-row-${idx}`;

      const rowContainer = createEl(
        'div',
        'flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-10'
      );

      // Left Column
      const leftCol = createEl('div', 'min-w-0 flex-1 space-y-3.5');

      const metaRow = createEl(
        'div',
        'flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider'
      );
      metaRow.append(
        createEl('span', 'font-bold text-emerald-400', num),
        createEl('span', 'text-faint-custom', '·'),
        createEl('span', 'text-muted-custom', category)
      );
      if (dateStr) {
        metaRow.append(
          createEl('span', 'text-faint-custom', '·'),
          createEl('span', 'text-faint-custom', dateStr)
        );
      }

      const statusBadge = createEl(
        'span',
        `ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${statusBadgeStyle}`
      );
      statusBadge.append(
        createEl('span', `w-1.5 h-1.5 rounded-full ${isLive ? 'bg-emerald-400 animate-pulse' : 'bg-cyan-400'}`),
        document.createTextNode(status)
      );
      metaRow.appendChild(statusBadge);

      const titleRow = createEl('div', 'flex items-center gap-4');
      const iconTile = createEl(
        'div',
        'project-icon-tile w-12 h-12 sm:w-14 sm:h-14 rounded-2xl surface-elevated border flex items-center justify-center text-emerald-400 shrink-0 transition-all duration-300 group-hover:border-emerald-400/60 group-hover:scale-105'
      );
      iconTile.appendChild(createLucideIcon(icon, 'w-6 h-6 sm:w-7 sm:h-7', 'folder-git-2'));

      const titleWrap = createEl('div', 'min-w-0');
      const titleClass =
        'text-2xl sm:text-3xl lg:text-[2.1rem] font-extrabold tracking-tight leading-tight text-heading group-hover:text-emerald-400 transition-colors';
      if (primaryHref) {
        const titleLink = createExternalLink(primaryHref, titleClass);
        titleLink.textContent = title;
        titleWrap.appendChild(titleLink);
      } else {
        titleWrap.appendChild(createEl('h3', titleClass, title));
      }
      titleRow.append(iconTile, titleWrap);

      const tagsRow = createEl('div', 'flex flex-wrap items-center gap-1.5 pt-1');
      tags.forEach((t) => {
        tagsRow.appendChild(
          createEl(
            'span',
            'px-2.5 py-1 rounded-lg font-mono text-[11px] surface-elevated border text-muted-custom',
            String(t ?? '')
          )
        );
      });

      if (downloadHref) {
        const downloadLabelText =
          resolveText(p.downloadLabel) || (currentLang === 'en' ? 'Download .exe' : 'Tải .exe');
        const dlLink = createExternalLink(
          downloadHref,
          'inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-mono font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500 hover:text-slate-950 transition-all'
        );
        dlLink.append(
          createLucideIcon('download', 'w-3 h-3', 'download'),
          createEl('span', '', downloadLabelText)
        );
        tagsRow.appendChild(dlLink);
      }

      if (typeof p.sha256 === 'string' && p.sha256.trim()) {
        const sha = p.sha256.trim();
        const shaBtn = createEl(
          'button',
          'copy-sha-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono surface-elevated border text-muted-custom hover:text-cyan-400 hover:border-cyan-400/50 transition-colors'
        );
        shaBtn.type = 'button';
        shaBtn.setAttribute('data-sha', sha);
        shaBtn.setAttribute('title', `SHA-256: ${sha}`);
        shaBtn.append(
          createLucideIcon('shield-check', 'w-3 h-3 text-cyan-400', 'shield-check'),
          createEl('span', '', 'SHA-256')
        );
        tagsRow.appendChild(shaBtn);
      }

      if (githubHref && primaryHref !== githubHref) {
        const ghLink = createExternalLink(
          githubHref,
          'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono surface-elevated border text-muted-custom hover:text-heading hover:border-emerald-500/40 transition-colors'
        );
        ghLink.append(createGitHubSvgIcon(), createEl('span', '', 'GitHub'));
        tagsRow.appendChild(ghLink);
      }

      leftCol.append(metaRow, titleRow, tagsRow);

      // Right Column
      const rightCol = createEl(
        'div',
        'flex items-center justify-between lg:justify-end gap-5 sm:gap-7 lg:max-w-md shrink-0 pt-4 lg:pt-0 border-t lg:border-t-0 border-subtle'
      );
      rightCol.appendChild(
        createEl('p', 'text-xs sm:text-sm text-muted-custom leading-relaxed lg:text-right max-w-sm', desc)
      );

      if (primaryHref) {
        const arrowLink = createExternalLink(
          primaryHref,
          'project-arrow-btn w-11 h-11 sm:w-12 sm:h-12 rounded-full border surface-elevated flex items-center justify-center text-muted-custom shrink-0'
        );
        arrowLink.setAttribute('aria-label', title);
        arrowLink.appendChild(
          createLucideIcon(
            'arrow-up-right',
            'w-5 h-5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5',
            'arrow-up-right'
          )
        );
        rightCol.appendChild(arrowLink);
      }

      rowContainer.append(leftCol, rightCol);
      article.appendChild(rowContainer);
      return article;
    });

    projectsGrid.replaceChildren(...projectCards);
    safeCreateIcons();
  }

  projectsQuickNav?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-project-jump]');
    if (!btn) return;
    const rowId = btn.getAttribute('data-project-jump');
    if (!rowId || !/^project-row-\d+$/.test(rowId)) return;
    const row = document.getElementById(rowId);
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.classList.add('is-highlighted');
    setTimeout(() => row.classList.remove('is-highlighted'), 1100);
  });

  projectsGrid?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.copy-sha-btn');
    if (!btn) return;
    const sha = btn.getAttribute('data-sha');
    if (!sha) return;
    try {
      await writeClipboardText(sha);
      showToast(currentLang === 'en' ? 'Copied SHA-256 checksum!' : 'Đã sao chép mã kiểm tra SHA-256!');
    } catch {
      showToast(`SHA-256: ${sha.slice(0, 16)}...`);
    }
  });

  /* ------------------------------------------------------------------------
   * 12. SUPERCHARGED MINI TERMINAL (LHQ-OS v3.0) + MATRIX EASTER EGG
   * ------------------------------------------------------------------------ */
  const terminalBody = document.getElementById('terminal-body');
  const terminalOutput = document.getElementById('terminal-output');
  const terminalForm = document.getElementById('terminal-form');
  const terminalInput = document.getElementById('terminal-input');
  const termChips = document.querySelectorAll('.term-chip');

  const MAX_HISTORY_ENTRIES = 50;
  const MAX_TERMINAL_ENTRIES = 80;
  const commandHistory = [];
  let historyPointer = -1;

  // Matrix Rain Easter Egg
  const matrixCanvas = document.getElementById('matrix-canvas');
  let matrixInterval = null;
  let matrixTimeout = null;

  function triggerMatrix() {
    if (!matrixCanvas) return;
    const ctx = matrixCanvas.getContext('2d');
    if (!ctx) return;
    matrixCanvas.width = window.innerWidth;
    matrixCanvas.height = window.innerHeight;
    matrixCanvas.classList.add('active');

    const cols = Math.floor(matrixCanvas.width / 18);
    const drops = Array(cols).fill(1);
    const chars = '01DMIR3RTDTUCS<>/{}[]$#';

    clearInterval(matrixInterval);
    clearTimeout(matrixTimeout);

    matrixInterval = setInterval(() => {
      ctx.fillStyle = 'rgba(7, 11, 20, 0.14)';
      ctx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height);
      ctx.fillStyle = '#10b981';
      ctx.font = '15px "JetBrains Mono", monospace';
      drops.forEach((y, i) => {
        const ch = chars[Math.floor(Math.random() * chars.length)];
        ctx.fillText(ch, i * 18, y * 18);
        if (y * 18 > matrixCanvas.height && Math.random() > 0.97) drops[i] = 0;
        drops[i]++;
      });
    }, 42);

    matrixTimeout = setTimeout(() => {
      clearInterval(matrixInterval);
      matrixCanvas.classList.remove('active');
    }, 3600);
  }

  function buildLabeledLines(rows, containerClass = 'space-y-1.5 text-slate-300') {
    const wrap = createEl('div', containerClass);
    rows.forEach(([label, labelClass, text, textClass]) => {
      const row = document.createElement('div');
      if (label) row.appendChild(createEl('span', labelClass, label));
      if (textClass) {
        row.appendChild(createEl('span', textClass, text));
      } else {
        row.appendChild(document.createTextNode(text));
      }
      wrap.appendChild(row);
    });
    return wrap;
  }

  const terminalCommands = {
    help: () => {
      const wrap = createEl('div', 'space-y-1 text-slate-300');
      wrap.appendChild(
        createEl('div', 'text-emerald-400 font-semibold mb-1', 'LHQ-OS v3.0 — Danh sách lệnh khả dụng:')
      );
      const cmds = [
        ['neofetch', ' — Hiển thị thông số hệ thống & ASCII art'],
        ['whoami', ' — Thông tin tổng quan về Lê Hoàng Quân'],
        ['education', ' — Học vấn & chuyên ngành Khoa học Máy tính'],
        ['skills', ' — Tech Stack, Nền tảng & Công cụ'],
        ['projects', ' — Danh sách dự án & lab tương tác'],
        ['hobbies', ' — Phần cứng PC, Gaming & Thể thao'],
        ['contact', ' — Email & liên kết mạng xã hội'],
        ['theme', ' — Chuyển nhanh Dark / Light mode'],
        ['intro', ' — Phát lại intro chữ ký tay'],
        ['matrix', ' — Kích hoạt hiệu ứng Matrix Rain (3.6s)'],
        ['date', ' — Xem giờ hiện tại ở TP.HCM (GMT+7)'],
        ['clear', ' — Xóa sạch màn hình terminal'],
      ];
      cmds.forEach(([name, desc]) => {
        const row = document.createElement('div');
        row.append(
          createEl('span', 'text-cyan-300 inline-block w-24', name),
          document.createTextNode(desc)
        );
        wrap.appendChild(row);
      });
      return wrap;
    },
    neofetch: () => {
      const wrap = createEl('div', 'flex flex-col sm:flex-row gap-4 text-xs leading-relaxed');
      const ascii = createEl(
        'pre',
        'text-emerald-400 font-bold select-none shrink-0',
        '   ____  _\n  / __ \\| |\n | |  | | |\n | |  | | |\n | |__| | |____\n  \\___\\_\\______|'
      );
      const info = createEl('div', 'space-y-0.5 text-slate-300');

      const hostRow = document.createElement('div');
      hostRow.append(
        createEl('span', 'text-emerald-400 font-bold', 'dmir3r_'),
        document.createTextNode('@'),
        createEl('span', 'text-cyan-400 font-bold', 'tdtu-cs')
      );
      info.append(hostRow, createEl('div', 'text-slate-600', '----------------------'));

      const specs = [
        ['OS:', ' LHQ-OS v3.0 (Tech-Minimalist)'],
        ['Host:', ' Ton Duc Thang University (K30)'],
        ['Major:', ' Computer Science'],
        ['Stack:', ' C, C++ (STL), Python, Java, Web'],
        ['Cert:', ' IELTS Academic (IDP 2025)'],
        ['Hobby:', ' PC DIY • 3x3 Hoops • LoL / CS2'],
      ];
      specs.forEach(([k, v]) => {
        const row = document.createElement('div');
        row.append(createEl('span', 'text-cyan-300', k), document.createTextNode(v));
        info.appendChild(row);
      });

      const swatches = createEl('div', 'flex gap-1.5 pt-1');
      ['bg-emerald-400', 'bg-cyan-400', 'bg-amber-400', 'bg-rose-400', 'bg-slate-200'].forEach((c) => {
        swatches.appendChild(createEl('span', `w-3 h-3 rounded-sm ${c} inline-block`));
      });
      info.appendChild(swatches);
      wrap.append(ascii, info);
      return wrap;
    },
    whoami: () =>
      buildLabeledLines(
        [
          ['Name     : ', 'text-slate-500', 'Lê Hoàng Quân (dmir3r_)', 'text-white font-semibold'],
          ['Major    : ', 'text-slate-500', 'Khoa học Máy tính (Computer Science) @ TDTU', 'text-emerald-300'],
          ['Location : ', 'text-slate-500', 'TP. Hồ Chí Minh, Việt Nam (GMT+7)'],
          ['Focus    : ', 'text-slate-500', 'Thuật toán, cấu trúc dữ liệu & kỹ thuật phần mềm', 'text-cyan-300'],
        ],
        'space-y-1 text-slate-300 border-l-2 border-emerald-500/60 pl-3'
      ),
    education: () => {
      const wrap = createEl('div', 'space-y-1.5 text-slate-300');
      wrap.appendChild(
        createEl('div', 'text-emerald-400 font-semibold', '[2026 – Hiện tại] Trường Đại học Tôn Đức Thắng (TDTU)')
      );
      const majorRow = document.createElement('div');
      majorRow.append(
        document.createTextNode('• Chuyên ngành: '),
        createEl('span', 'text-white', 'Khoa học Máy tính (Computer Science)')
      );
      wrap.append(
        majorRow,
        createEl('div', '', '• Trọng tâm: Thuật toán, Cấu trúc dữ liệu, C/C++ (STL), Python, Java & Đại số tuyến tính.'),
        createEl('div', 'text-cyan-300 pt-1', '[04/2025] Hoàn thành chứng chỉ IELTS (IDP Vietnam).'),
        createEl('div', 'text-slate-400', '[Trước 2026] Ăn, ngủ, ải đía, cơm ngày 3 cử.')
      );
      return wrap;
    },
    skills: () =>
      buildLabeledLines([
        ['[Languages]  ', 'text-emerald-400', ' C, C++ (STL), Python (NumPy), Java, HTML/CSS/JavaScript'],
        ['[Foundations]', 'text-cyan-400', ' Đại số tuyến tính, Mạng máy tính (Cisco Packet Tracer)'],
        ['[Tools]      ', 'text-amber-300', ' VS Code, Visual Studio, Git & GitHub'],
      ]),
    projects: () => {
      const list = getProjectsList();
      if (!list.length) {
        return createEl('div', 'text-slate-400', 'Chưa có dự án nào trong projects.js.');
      }
      const wrap = createEl('div', 'space-y-1.5 text-slate-300');
      list.forEach((p, i) => {
        const color = i % 2 === 0 ? 'text-emerald-400' : 'text-cyan-400';
        const row = document.createElement('div');
        row.append(
          createEl('span', color, `${i + 1}. ${resolveText(p.title)}`),
          document.createTextNode(` — ${resolveText(p.desc)}`)
        );
        wrap.appendChild(row);
      });
      return wrap;
    },
    hobbies: () =>
      buildLabeledLines([
        ['▸ Tech & PC :', 'text-emerald-400', ' Tự build PC, tối ưu airflow & nâng cấp linh kiện phần cứng.'],
        ['▸ Gaming    :', 'text-cyan-400', ' League of Legends (TFT), Monster Hunter Wilds, Counter-Strike 2.'],
        ['▸ Sports    :', 'text-amber-400', ' 3x3 Basketball & Badminton.'],
      ]),
    contact: () =>
      buildLabeledLines(
        [
          ['Email    :', 'text-emerald-400', ' lehoangquan2008@gmail.com'],
          ['GitHub   :', 'text-cyan-400', ' github.com/quanlehoaq'],
          ['Steam    :', 'text-cyan-400', ' steamcommunity.com/id/raverdepzai'],
          ['Instagram:', 'text-emerald-400', ' @hq.quann_'],
          ['Facebook :', 'text-cyan-400', ' fb.com/hpaun0'],
        ],
        'space-y-1 text-slate-300'
      ),
    date: () => {
      const nowStr = new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        dateStyle: 'full',
        timeStyle: 'medium',
      }).format(new Date());
      return createEl('div', 'text-cyan-300', `${nowStr} (GMT+7)`);
    },
    theme: () => {
      toggleTheme();
      return createEl('div', 'text-emerald-400', '✓ Đã chuyển giao diện Dark / Light.');
    },
    lang: () => {
      applyLanguage(currentLang === 'vi' ? 'en' : 'vi');
      return createEl('div', 'text-emerald-400', `✓ Language switched to ${currentLang.toUpperCase()}.`);
    },
    intro: () => {
      playSignatureIntro();
      return createEl('div', 'text-emerald-400', '✦ Replaying signature intro...');
    },
    matrix: () => {
      triggerMatrix();
      return createEl('div', 'text-emerald-400', 'Wake up, dmir3r_... Matrix mode activated (3.6s).');
    },
  };

  const commandNames = [...Object.keys(terminalCommands), 'clear', 'echo'];

  function executeCommand(rawCmd) {
    const cleaned = sanitizeUserInput(rawCmd, 300);
    if (!cleaned) return;

    commandHistory.unshift(cleaned);
    if (commandHistory.length > MAX_HISTORY_ENTRIES) commandHistory.pop();
    historyPointer = -1;

    const lower = cleaned.toLowerCase();
    if (lower === 'clear') {
      if (terminalOutput) terminalOutput.replaceChildren();
      return;
    }

    let responseNode;
    if (lower.startsWith('echo ')) {
      responseNode = createEl('div', 'text-slate-200', cleaned.slice(5));
    } else if (Object.hasOwn(terminalCommands, lower)) {
      responseNode = terminalCommands[lower]();
    } else {
      responseNode = createEl('div', 'text-rose-400');
      responseNode.append(
        document.createTextNode(`zsh: command not found: ${cleaned}. Gõ `),
        createEl('span', 'text-cyan-300', "'help'"),
        document.createTextNode(' để xem danh sách lệnh.')
      );
    }

    const entry = createEl('div', 'space-y-1.5');
    const promptRow = createEl('div', 'flex items-center gap-2');
    promptRow.append(
      createEl('span', 'text-emerald-400 font-semibold', 'dmir3r_'),
      createEl('span', 'text-slate-500', ':'),
      createEl('span', 'text-cyan-400', '~'),
      createEl('span', 'text-slate-400', '$'),
      createEl('span', 'text-slate-100', cleaned)
    );
    const outputWrap = createEl('div', 'pl-1');
    if (responseNode) outputWrap.appendChild(responseNode);
    entry.append(promptRow, outputWrap);

    if (terminalOutput) {
      while (terminalOutput.children.length >= MAX_TERMINAL_ENTRIES) {
        terminalOutput.firstElementChild?.remove();
      }
      terminalOutput.appendChild(entry);
    }

    requestAnimationFrame(() => {
      if (terminalBody) terminalBody.scrollTop = terminalBody.scrollHeight;
    });
  }

  if (terminalForm && terminalInput) {
    terminalForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = terminalInput.value;
      terminalInput.value = '';
      executeCommand(val);
    });

    terminalInput.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const cur = sanitizeUserInput(terminalInput.value, 50).toLowerCase();
        if (!cur) return;
        const match = commandNames.find((c) => c.startsWith(cur));
        if (match) terminalInput.value = match;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (historyPointer < commandHistory.length - 1) {
          historyPointer++;
          terminalInput.value = commandHistory[historyPointer];
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (historyPointer > 0) {
          historyPointer--;
          terminalInput.value = commandHistory[historyPointer];
        } else {
          historyPointer = -1;
          terminalInput.value = '';
        }
      }
    });

    terminalBody?.addEventListener('click', () => terminalInput.focus());
  }

  termChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const cmd = chip.getAttribute('data-cmd');
      if (cmd) executeCommand(cmd);
      terminalInput?.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        if (terminalBody) terminalBody.scrollTop = terminalBody.scrollHeight;
      });
    });
  });

  /* ------------------------------------------------------------------------
   * 13. COPY EMAIL (MODERN CLIPBOARD API + EXEC_COMMAND FALLBACK)
   * ------------------------------------------------------------------------ */
  const copyEmailBtn = document.getElementById('copy-email-btn');
  const emailTextEl = document.getElementById('email-text');

  async function copyEmail() {
    const email = emailTextEl ? emailTextEl.textContent.trim() : 'lehoangquan2008@gmail.com';
    try {
      await writeClipboardText(email);
      showToast(currentLang === 'vi' ? 'Đã sao chép email!' : 'Email copied to clipboard!');
    } catch {
      showToast('lehoangquan2008@gmail.com');
    }
  }

  copyEmailBtn?.addEventListener('click', copyEmail);

  /* ------------------------------------------------------------------------
   * 14. COMMAND PALETTE (Ctrl+K / ⌘K)
   * ------------------------------------------------------------------------ */
  const cmdModal = document.getElementById('cmd-modal');
  const cmdInput = document.getElementById('cmd-search-input');
  const cmdResults = document.getElementById('cmd-results');
  const cmdOpenBtn = document.getElementById('cmd-palette-btn');
  const mobileCmdBtn = document.getElementById('mobile-cmd-btn');
  const heroCmdHint = document.getElementById('hero-cmd-hint');
  const cmdCloseBtn = document.getElementById('cmd-close-btn');

  const paletteActions = [
    { label: 'Đi tới: Tiểu sử & Bento Grid (#about)', icon: 'user', run: () => scrollToSection('#about') },
    { label: 'Đi tới: Kỹ năng & Nền tảng (#skills)', icon: 'code-2', run: () => scrollToSection('#skills') },
    { label: 'Đi tới: Dự án cá nhân (#projects)', icon: 'folder-git-2', run: () => scrollToSection('#projects') },
    { label: 'Đi tới: LHQ-OS Mini Terminal (#terminal)', icon: 'terminal', run: () => { scrollToSection('#terminal'); setTimeout(() => terminalInput?.focus(), 350); } },
    { label: 'Chạy lệnh Terminal: neofetch', icon: 'cpu', run: () => { scrollToSection('#terminal'); executeCommand('neofetch'); } },
    { label: 'Phát lại Intro chữ ký tay', icon: 'pen-tool', run: () => playSignatureIntro() },
    { label: 'Kích hoạt Easter Egg: Matrix Rain', icon: 'zap', run: () => triggerMatrix() },
    { label: 'Bật / Tắt nhạc Lo-Fi Focus Synth', icon: 'headphones', run: () => (isPlaying ? stopAudio() : startAudio()) },
    { label: 'Chuyển giao diện Sáng / Tối (Theme)', icon: 'sun', run: () => toggleTheme() },
    { label: 'Chuyển ngôn ngữ Việt / Anh (VI / EN)', icon: 'languages', run: () => applyLanguage(currentLang === 'vi' ? 'en' : 'vi') },
    { label: 'Sao chép Email (lehoangquan2008@gmail.com)', icon: 'copy', run: () => copyEmail() },
    { label: 'Mở GitHub (@quanlehoaq)', icon: 'github', run: () => openSafeExternalUrl('https://github.com/quanlehoaq') },
  ];

  let cmdActiveIndex = 0;
  let filteredPalette = [...paletteActions];

  function scrollToSection(hash) {
    if (typeof hash !== 'string' || !/^#[a-zA-Z][\w-]*$/.test(hash)) return;
    const target = document.getElementById(hash.slice(1));
    if (target) {
      target.classList.add('is-visible');
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }

  function renderPalette(query = '') {
    if (!cmdResults) return;
    const q = sanitizeUserInput(query, 120).toLowerCase();
    filteredPalette = q
      ? paletteActions.filter((a) => a.label.toLowerCase().includes(q))
      : [...paletteActions];
    cmdActiveIndex = 0;

    if (filteredPalette.length === 0) {
      cmdResults.replaceChildren(
        createEl(
          'li',
          'px-4 py-6 text-center text-xs font-mono text-faint-custom',
          'Không tìm thấy hành động phù hợp.'
        )
      );
      return;
    }

    const items = filteredPalette.map((item, i) => {
      const li = document.createElement('li');
      const btnClass =
        i === cmdActiveIndex
          ? 'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm transition-colors bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
          : 'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm transition-colors text-body hover:bg-emerald-500/10 border border-transparent';

      const btn = createEl('button', btnClass);
      btn.type = 'button';
      btn.setAttribute('data-cmd-idx', String(i));
      btn.append(
        createLucideIcon(item.icon, 'w-4 h-4 shrink-0 text-emerald-400', 'zap'),
        createEl('span', 'truncate', item.label)
      );
      btn.addEventListener('click', () => {
        closePalette();
        filteredPalette[i]?.run();
      });
      li.appendChild(btn);
      return li;
    });

    cmdResults.replaceChildren(...items);
    safeCreateIcons();
  }

  function openPalette() {
    cmdModal?.classList.remove('hidden');
    if (cmdInput) {
      cmdInput.value = '';
      renderPalette('');
      setTimeout(() => cmdInput.focus(), 20);
    }
  }

  function closePalette() {
    cmdModal?.classList.add('hidden');
  }

  cmdOpenBtn?.addEventListener('click', openPalette);
  mobileCmdBtn?.addEventListener('click', () => {
    mobileMenu?.classList.add('hidden');
    openPalette();
  });
  heroCmdHint?.addEventListener('click', openPalette);
  cmdCloseBtn?.addEventListener('click', closePalette);
  cmdModal?.addEventListener('click', (e) => {
    if (e.target === cmdModal) closePalette();
  });

  cmdInput?.addEventListener('input', (e) => renderPalette(e.target.value));
  cmdInput?.addEventListener('keydown', (e) => {
    if (!filteredPalette.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      cmdActiveIndex = (cmdActiveIndex + 1) % filteredPalette.length;
      highlightPaletteRow();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      cmdActiveIndex = (cmdActiveIndex - 1 + filteredPalette.length) % filteredPalette.length;
      highlightPaletteRow();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filteredPalette[cmdActiveIndex];
      closePalette();
      chosen?.run();
    }
  });

  function highlightPaletteRow() {
    cmdResults?.querySelectorAll('button[data-cmd-idx]').forEach((btn, idx) => {
      if (idx === cmdActiveIndex) {
        btn.className = 'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm transition-colors bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
        btn.scrollIntoView({ block: 'nearest' });
      } else {
        btn.className = 'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm transition-colors text-body hover:bg-emerald-500/10 border border-transparent';
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdModal?.classList.contains('hidden')) openPalette();
      else closePalette();
    } else if (e.key === 'Escape') {
      closePalette();
      hideSignatureIntro();
    }
  });

  /* ------------------------------------------------------------------------
   * 15. INSTANT-SAFE SCROLL REVEAL (NO BLANK CARDS ON ANCHOR JUMPS)
   * ------------------------------------------------------------------------ */
  const revealSections = document.querySelectorAll('.reveal-section');

  const revealIfVisible = (el) => el.classList.add('is-visible');

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            revealIfVisible(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.04, rootMargin: '0px 0px -30px 0px' }
    );
    revealSections.forEach((sec) => observer.observe(sec));
  } else {
    revealSections.forEach(revealIfVisible);
  }

  // Immediately reveal target section when clicking any anchor link
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', () => {
      const targetId = anchor.getAttribute('href');
      if (targetId && /^#[a-zA-Z][\w-]*$/.test(targetId)) {
        const target = document.getElementById(targetId.slice(1));
        if (target) target.classList.add('is-visible');
      }
    });
  });

  // Initial render with saved language
  applyLanguage(currentLang);
});
