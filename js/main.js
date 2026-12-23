/**
 * #buybackafrica — Interactive UI & Motion Controller
 * Handles sticky nav, mobile drawer, scroll-reveal IntersectionObserver,
 * animated stat counters ($800 & 70%), animated profit-split donut chart,
 * and the Join the Movement account-creation form.
 */

(function () {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const i18n = window.BuyBackAfricaI18n || null;

  function t(key, params, fallback) {
    if (i18n && typeof i18n.t === 'function') {
      return i18n.t(key, params, fallback);
    }
    if (!params || typeof fallback !== 'string') return fallback !== undefined ? fallback : key;
    return fallback.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  }

  function translateError(err, fallbackKey, fallbackText) {
    if (i18n && typeof i18n.translateError === 'function') {
      return i18n.translateError(err, fallbackKey, fallbackText);
    }
    return (err && err.message) || fallbackText || 'Request failed. Please try again.';
  }

  function formatNumber(n) {
    if (i18n && typeof i18n.formatNumber === 'function') {
      return i18n.formatNumber(n);
    }
    return Number(n).toLocaleString('en-US');
  }

  /* -----------------------------------------------------------------------
   * 1. Dynamic Footer Copyright Year
   * ----------------------------------------------------------------------- */
  const yearEl = document.getElementById('current-year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  /* -----------------------------------------------------------------------
   * 2. Sticky Header State, Active Section Links & Mobile Floating Join Bar
   * ----------------------------------------------------------------------- */
  const header = document.getElementById('site-header');
  const mobileJoinBar = document.getElementById('mobile-join-bar');
  const joinSection = document.getElementById('join');
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));

  function updateHeaderScroll() {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 24);

    if (mobileJoinBar && joinSection) {
      const joinRect = joinSection.getBoundingClientRect();
      const pastHero = window.scrollY > window.innerHeight * 0.65;
      const reachedJoinOrFooter = joinRect.top < window.innerHeight * 0.85;
      const shouldShow = pastHero && !reachedJoinOrFooter;
      mobileJoinBar.classList.toggle('is-shown', shouldShow);
      mobileJoinBar.setAttribute('aria-hidden', String(!shouldShow));
    }
  }

  window.addEventListener('scroll', updateHeaderScroll, { passive: true });
  updateHeaderScroll();

  // Active navigation link highlighting based on visible section
  const trackedSections = Array.from(document.querySelectorAll('main section[id]'));
  if ('IntersectionObserver' in window && trackedSections.length > 0) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const activeId = entry.target.getAttribute('id');
            navLinks.forEach((link) => {
              link.classList.toggle('is-active', link.getAttribute('href') === '#' + activeId);
            });
          }
        });
      },
      { rootMargin: '-35% 0px -55% 0px' }
    );

    trackedSections.forEach((sec) => navObserver.observe(sec));
  }

  /* -----------------------------------------------------------------------
   * 3. Mobile Navigation Drawer
   * ----------------------------------------------------------------------- */
  const menuToggle = document.getElementById('menu-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');

  function setDrawerOpen(open) {
    if (!menuToggle || !mobileDrawer) return;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute(
      'aria-label',
      open
        ? t('meta.menuCloseAria', null, 'Close navigation menu')
        : t('meta.menuOpenAria', null, 'Open navigation menu')
    );
    mobileDrawer.classList.toggle('is-open', open);
    mobileDrawer.setAttribute('aria-hidden', String(!open));
    document.body.style.overflow = open ? 'hidden' : '';
  }

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener('click', () => {
      const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
      setDrawerOpen(!isOpen);
    });

    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setDrawerOpen(false));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mobileDrawer.classList.contains('is-open')) {
        setDrawerOpen(false);
        menuToggle.focus();
      }
    });
  }

  /* -----------------------------------------------------------------------
   * 4. Scroll-Reveal Animations (Intersection Observer)
   * ----------------------------------------------------------------------- */
  const revealEls = Array.from(document.querySelectorAll('.reveal'));
  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: '0px 0px 40px 0px' }
    );

    revealEls.forEach((el) => revealObserver.observe(el));
  }

  /* -----------------------------------------------------------------------
   * 5. Animated Stat Counters ($800 Threshold & 70% CNSL Cost Cut)
   * ----------------------------------------------------------------------- */
  const counterEls = Array.from(document.querySelectorAll('[data-count-to]'));

  function animateCounter(el) {
    const target = Number(el.getAttribute('data-count-to'));
    const prefix = el.getAttribute('data-prefix') || '';
    const suffix = el.getAttribute('data-suffix') || '';

    if (prefersReducedMotion || Number.isNaN(target)) {
      el.textContent = prefix + formatNumber(target) + suffix;
      return;
    }

    const duration = 1100;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(eased * target);
      el.textContent = prefix + formatNumber(current) + suffix;
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    }

    requestAnimationFrame(step);
  }

  if (counterEls.length > 0) {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      counterEls.forEach(animateCounter);
    } else {
      const counterObserver = new IntersectionObserver(
        (entries, obs) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              animateCounter(entry.target);
              obs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.35 }
      );
      counterEls.forEach((el) => counterObserver.observe(el));
    }
  }

  /* -----------------------------------------------------------------------
   * 6. Profit-Split Animated & Interactive SVG Donut Chart
   * ----------------------------------------------------------------------- */
  const chartStage = document.getElementById('profit-chart-stage');
  const segments = Array.from(document.querySelectorAll('.donut-segment'));
  const legendItems = Array.from(document.querySelectorAll('.legend-item'));
  const centerPct = document.getElementById('donut-center-pct');
  const centerLabel = document.getElementById('donut-center-label');
  const CIRCUMFERENCE = 540.35;

  function renderDonutSegments() {
    segments.forEach((seg, idx) => {
      const targetLen = Number(seg.getAttribute('data-length')) || 0;
      if (prefersReducedMotion) {
        seg.setAttribute('stroke-dasharray', `${targetLen} ${CIRCUMFERENCE}`);
        return;
      }

      const delay = idx * 140;
      const duration = 950;
      setTimeout(() => {
        const start = performance.now();
        function frame(now) {
          const t = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - t, 3);
          const currentLen = (targetLen * eased).toFixed(2);
          seg.setAttribute('stroke-dasharray', `${currentLen} ${CIRCUMFERENCE}`);
          if (t < 1) {
            requestAnimationFrame(frame);
          }
        }
        requestAnimationFrame(frame);
      }, delay);
    });
  }

  if (chartStage && segments.length > 0) {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      renderDonutSegments();
    } else {
      const chartObserver = new IntersectionObserver(
        (entries, obs) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              renderDonutSegments();
              obs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.25 }
      );
      chartObserver.observe(chartStage);
    }

    function activateStake(key) {
      const targetSeg = segments.find((s) => s.getAttribute('data-key') === key);
      if (!targetSeg) return;

      segments.forEach((s) => {
        const match = s.getAttribute('data-key') === key;
        s.classList.toggle('is-hovered', match);
        s.classList.toggle('is-dimmed', !match);
      });

      legendItems.forEach((btn) => {
        btn.classList.toggle('is-active', btn.getAttribute('data-target') === key);
      });

      if (centerPct && centerLabel) {
        centerPct.textContent = targetSeg.getAttribute('data-pct') || '';
        centerLabel.textContent = targetSeg.getAttribute('data-label') || '';
        centerPct.classList.toggle('is-gold', targetSeg.getAttribute('data-gold') === 'true');
      }
    }

    segments.forEach((seg) => {
      const key = seg.getAttribute('data-key');
      seg.addEventListener('mouseenter', () => activateStake(key));
      seg.addEventListener('focus', () => activateStake(key));
      seg.addEventListener('click', () => activateStake(key));
    });

    legendItems.forEach((btn) => {
      const key = btn.getAttribute('data-target');
      btn.addEventListener('mouseenter', () => activateStake(key));
      btn.addEventListener('focus', () => activateStake(key));
      btn.addEventListener('click', () => activateStake(key));
    });
  }

  /* -----------------------------------------------------------------------
   * 7. Member Account, Email Confirmation & Non-Political Prosperity Portal
   * ----------------------------------------------------------------------- */
  const api = window.BuyBackAfricaAccount;
  const authView = document.getElementById('account-auth-view');
  const portalView = document.getElementById('account-portal-view');

  if (api && authView && portalView) {
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    // Header & mobile CTA labels that adapt when signed in
    const headerCtaDesktop = document.querySelector('#header-join-cta .cta-label--desktop');
    const headerCtaMobile = document.querySelector('#header-join-cta .cta-label--mobile');
    const mobileBarCta = document.querySelector('#mobile-join-bar .btn');
    const mobileNavCta = document.querySelector('.mobile-nav-cta');

    // Auth tabs & panels
    const tabButtons = Array.from(document.querySelectorAll('[data-auth-tab]'));
    const tabPanels = {
      register: document.getElementById('panel-register'),
      login: document.getElementById('panel-login'),
      verify: document.getElementById('panel-verify'),
    };
    const authGlobalAlert = document.getElementById('auth-global-alert');

    // Registration form elements
    const joinForm = document.getElementById('join-form');
    const nameInput = document.getElementById('signup-name');
    const emailInput = document.getElementById('signup-email');
    const passwordInput = document.getElementById('signup-password');
    const countrySelect = document.getElementById('signup-country');
    const birthdayInput = document.getElementById('signup-birthday');
    const birthdayPickerBtn = document.getElementById('signup-birthday-picker-btn');
    const birthdayNativePicker = document.getElementById('signup-birthday-picker');
    const signupAgeDisplay = document.getElementById('signup-age-display');
    const genderSelect = document.getElementById('signup-gender');
    const occupationInput = document.getElementById('signup-occupation');
    const signupNewsletterBba = document.getElementById('signup-newsletter-bba');
    const signupNewsletterAbsy = document.getElementById('signup-newsletter-absy');
    const pledgeCheckbox = document.getElementById('signup-pledge');
    const signupSubmitBtn = document.getElementById('signup-submit-btn');
    const errorName = document.getElementById('error-name');
    const errorEmail = document.getElementById('error-email');
    const errorPassword = document.getElementById('error-password');
    const errorCountry = document.getElementById('error-country');
    const errorBirthday = document.getElementById('error-birthday');
    const errorGender = document.getElementById('error-gender');
    const errorOccupation = document.getElementById('error-occupation');
    const errorPledge = document.getElementById('error-pledge');

    // Login form elements
    const loginForm = document.getElementById('login-form');
    const loginEmailInput = document.getElementById('login-email');
    const loginPasswordInput = document.getElementById('login-password');
    const loginSubmitBtn = document.getElementById('login-submit-btn');
    const errorLoginEmail = document.getElementById('error-login-email');
    const errorLoginPassword = document.getElementById('error-login-password');
    const loginUnverifiedCallout = document.getElementById('login-unverified-callout');
    const loginGoVerifyBtn = document.getElementById('login-go-verify-btn');

    // Email verification form elements
    const verifyForm = document.getElementById('verify-form');
    const verifyIntroDesc = document.getElementById('verify-intro-desc');
    const verifyEmailInput = document.getElementById('verify-email');
    const verifyCodeInput = document.getElementById('verify-code');
    const verifySubmitBtn = document.getElementById('verify-submit-btn');
    const errorVerifyEmail = document.getElementById('error-verify-email');
    const errorVerifyCode = document.getElementById('error-verify-code');
    const verifyResendBtn = document.getElementById('verify-resend-btn');
    const verifyResendStatus = document.getElementById('verify-resend-status');
    const verifyPreviewBox = document.getElementById('verify-preview-box');
    const verifyPreviewCode = document.getElementById('verify-preview-code');
    const verifyPreviewLinkBtn = document.getElementById('verify-preview-link-btn');

    // Verified Member Portal elements
    const portalMemberName = document.getElementById('portal-member-name');
    const portalMemberEmail = document.getElementById('portal-member-email');
    const portalMemberId = document.getElementById('portal-member-id');
    const portalMemberCountry = document.getElementById('portal-member-country');
    const portalMemberDemographics = document.getElementById('portal-member-demographics');
    const portalProposalCount = document.getElementById('portal-proposal-count');
    const portalEditProfileBtn = document.getElementById('portal-edit-profile-btn');
    const portalCloseProfileBtn = document.getElementById('portal-close-profile-btn');
    const portalProfilePanel = document.getElementById('portal-profile-panel');
    const profileForm = document.getElementById('profile-form');
    const profileFeedbackAlert = document.getElementById('profile-feedback-alert');
    const profileCountrySelect = document.getElementById('profile-country');
    const profileBirthdayInput = document.getElementById('profile-birthday');
    const profileBirthdayPickerBtn = document.getElementById('profile-birthday-picker-btn');
    const profileBirthdayNativePicker = document.getElementById('profile-birthday-picker');
    const profileAgeDisplay = document.getElementById('profile-age-display');
    const profileGenderSelect = document.getElementById('profile-gender');
    const profileOccupationInput = document.getElementById('profile-occupation');
    const profileNewsletterBba = document.getElementById('profile-newsletter-bba');
    const profileNewsletterAbsy = document.getElementById('profile-newsletter-absy');
    const profileSaveBtn = document.getElementById('profile-save-btn');
    const errorProfileCountry = document.getElementById('error-profile-country');
    const errorProfileBirthday = document.getElementById('error-profile-birthday');
    const errorProfileGender = document.getElementById('error-profile-gender');
    const errorProfileOccupation = document.getElementById('error-profile-occupation');
    const portalLogoutBtn = document.getElementById('portal-logout-btn');

    // Birthday -> locale-formatted input & automatic age calculation (age is never directly editable)
    const BIRTHDAY_ISO_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
    const BIRTHDAY_FORMATS = {
      en: { order: ['M', 'D', 'Y'], sep: '/', placeholder: 'MM/DD/YYYY' },
      fr: { order: ['D', 'M', 'Y'], sep: '/', placeholder: 'JJ/MM/AAAA' },
      sw: { order: ['D', 'M', 'Y'], sep: '/', placeholder: 'DD/MM/YYYY' },
      de: { order: ['D', 'M', 'Y'], sep: '.', placeholder: 'TT.MM.JJJJ' },
      it: { order: ['D', 'M', 'Y'], sep: '/', placeholder: 'GG/MM/AAAA' },
    };

    function getActiveLang() {
      if (i18n && typeof i18n.getLang === 'function') {
        return i18n.getLang();
      }
      return (document.documentElement.lang || 'en').slice(0, 2).toLowerCase() || 'en';
    }

    function getBirthdayFormat(lang) {
      return BIRTHDAY_FORMATS[lang || getActiveLang()] || BIRTHDAY_FORMATS.en;
    }

    function isValidCalendarDate(year, month, day) {
      if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
      if (year < 1850 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return false;
      const dt = new Date(Date.UTC(year, month - 1, day));
      return (
        dt.getUTCFullYear() === year &&
        dt.getUTCMonth() === month - 1 &&
        dt.getUTCDate() === day
      );
    }

    function formatIsoToLocaleDate(isoValue, lang) {
      const match = BIRTHDAY_ISO_REGEX.exec(String(isoValue || '').trim());
      if (!match) return '';
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      if (!isValidCalendarDate(year, month, day)) return '';
      const fmt = getBirthdayFormat(lang);
      const parts = {
        Y: String(year).padStart(4, '0'),
        M: String(month).padStart(2, '0'),
        D: String(day).padStart(2, '0'),
      };
      return fmt.order.map((token) => parts[token]).join(fmt.sep);
    }

    function parseLocaleDateToIso(displayValue, lang) {
      const raw = String(displayValue || '').trim();
      if (!raw) return null;

      // Also accept pasted canonical ISO YYYY-MM-DD
      const isoMatch = BIRTHDAY_ISO_REGEX.exec(raw);
      if (isoMatch) {
        const y = Number(isoMatch[1]);
        const m = Number(isoMatch[2]);
        const d = Number(isoMatch[3]);
        return isValidCalendarDate(y, m, d)
          ? `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
          : null;
      }

      const chunks = raw.split(/[./\-\s]+/).filter(Boolean);
      if (chunks.length !== 3) return null;
      if (!/^\d{1,2}$/.test(chunks[0]) || !/^\d{1,2}$/.test(chunks[1]) || !/^\d{4}$/.test(chunks[2])) {
        return null;
      }

      const fmt = getBirthdayFormat(lang);
      const map = {};
      fmt.order.forEach((token, idx) => {
        map[token] = Number(chunks[idx]);
      });

      if (!isValidCalendarDate(map.Y, map.M, map.D)) return null;
      return `${String(map.Y).padStart(4, '0')}-${String(map.M).padStart(2, '0')}-${String(map.D).padStart(2, '0')}`;
    }

    function calculateAgeFromBirthday(isoValue) {
      const match = BIRTHDAY_ISO_REGEX.exec(String(isoValue || '').trim());
      if (!match) return null;
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      if (!isValidCalendarDate(year, month, day)) return null;
      const now = new Date();
      let age = now.getFullYear() - year;
      const refMonth = now.getMonth() + 1;
      const refDay = now.getDate();
      if (refMonth < month || (refMonth === month && refDay < day)) {
        age -= 1;
      }
      return age;
    }

    function isValidBirthday(isoValue) {
      const age = calculateAgeFromBirthday(isoValue);
      return age !== null && Number.isInteger(age) && age >= 13 && age <= 120;
    }

    function renderCalculatedAge(outputEl, isoValue, fallbackAge = null) {
      if (!outputEl) return;
      const computed = calculateAgeFromBirthday(isoValue);
      const validComputed = computed !== null && Number.isInteger(computed) && computed >= 13 && computed <= 120;
      const displayAge = validComputed
        ? computed
        : !isoValue && fallbackAge !== null && fallbackAge !== undefined && Number.isFinite(Number(fallbackAge))
        ? Number(fallbackAge)
        : null;

      if (displayAge !== null) {
        outputEl.textContent = t('auth.ageYears', { age: displayAge }, `${displayAge} years old`);
        outputEl.classList.add('has-value');
      } else {
        outputEl.textContent = '—';
        outputEl.classList.remove('has-value');
      }
    }

    function applyBirthdayDateBounds(inputEl) {
      if (!inputEl) return;
      const today = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const maxDate = new Date(today.getFullYear() - 13, today.getMonth(), today.getDate());
      const minDate = new Date(today.getFullYear() - 120, today.getMonth(), today.getDate());
      inputEl.max = `${maxDate.getFullYear()}-${pad(maxDate.getMonth() + 1)}-${pad(maxDate.getDate())}`;
      inputEl.min = `${minDate.getFullYear()}-${pad(minDate.getMonth() + 1)}-${pad(minDate.getDate())}`;
    }

    function autoInsertDateSeparators(value, lang) {
      const fmt = getBirthdayFormat(lang);
      const sep = fmt.sep;
      // Only auto-insert separators for continuous digit runs so manual single-digit typing (e.g. "7/") isn't disrupted
      if (/^\d{3,8}$/.test(value)) {
        const d = value.slice(0, 8);
        if (d.length <= 4) return `${d.slice(0, 2)}${sep}${d.slice(2)}`;
        return `${d.slice(0, 2)}${sep}${d.slice(2, 4)}${sep}${d.slice(4)}`;
      }
      if (/^\d{2}[./-]\d{3,6}$/.test(value)) {
        const digits = value.replace(/\D/g, '').slice(0, 8);
        return `${digits.slice(0, 2)}${sep}${digits.slice(2, 4)}${sep}${digits.slice(4)}`;
      }
      return value;
    }

    function createLocalizedBirthdayController({ textInput, pickerBtn, nativePicker, ageOutput, errorEl, getFallbackAge }) {
      applyBirthdayDateBounds(nativePicker);

      function syncPlaceholder() {
        if (!textInput) return;
        const fmt = getBirthdayFormat();
        textInput.placeholder = t('auth.birthdayPh', null, fmt.placeholder);
      }

      function setIsoValue(isoValue, fallbackAge = null) {
        const cleanIso = BIRTHDAY_ISO_REGEX.test(String(isoValue || '').trim()) ? String(isoValue).trim() : '';
        if (textInput) {
          textInput.dataset.isoValue = cleanIso;
          textInput.value = cleanIso ? formatIsoToLocaleDate(cleanIso) : '';
          syncPlaceholder();
        }
        if (nativePicker) {
          nativePicker.value = cleanIso;
        }
        renderCalculatedAge(ageOutput, cleanIso, fallbackAge);
      }

      function getIsoValue() {
        if (!textInput) return '';
        const parsed = parseLocaleDateToIso(textInput.value);
        return parsed || '';
      }

      function relocalize() {
        syncPlaceholder();
        const fallback = typeof getFallbackAge === 'function' ? getFallbackAge() : null;
        if (!textInput) return;
        const knownIso = textInput.dataset.isoValue || '';
        if (knownIso) {
          textInput.value = formatIsoToLocaleDate(knownIso);
          renderCalculatedAge(ageOutput, knownIso, fallback);
        } else {
          const parsed = parseLocaleDateToIso(textInput.value);
          renderCalculatedAge(ageOutput, parsed || '', !textInput.value.trim() ? fallback : null);
        }
      }

      if (textInput) {
        syncPlaceholder();
        textInput.addEventListener('input', (event) => {
          setFieldError(textInput, errorEl, '');
          const isDeleting = event && typeof event.inputType === 'string' && event.inputType.startsWith('delete');
          if (!isDeleting) {
            const formatted = autoInsertDateSeparators(textInput.value, getActiveLang());
            if (formatted !== textInput.value) {
              textInput.value = formatted;
            }
          }
          const iso = parseLocaleDateToIso(textInput.value);
          textInput.dataset.isoValue = iso || '';
          if (nativePicker) nativePicker.value = iso || '';
          const fallback = typeof getFallbackAge === 'function' ? getFallbackAge() : null;
          renderCalculatedAge(ageOutput, iso || '', !textInput.value.trim() ? fallback : null);
        });

        textInput.addEventListener('blur', () => {
          const iso = parseLocaleDateToIso(textInput.value);
          if (iso) {
            textInput.dataset.isoValue = iso;
            textInput.value = formatIsoToLocaleDate(iso);
            if (nativePicker) nativePicker.value = iso;
            renderCalculatedAge(ageOutput, iso);
          }
        });
      }

      if (pickerBtn && nativePicker) {
        pickerBtn.addEventListener('click', () => {
          const currentIso = getIsoValue() || (textInput ? textInput.dataset.isoValue || '' : '');
          if (currentIso) nativePicker.value = currentIso;
          try {
            if (typeof nativePicker.showPicker === 'function') {
              nativePicker.showPicker();
              return;
            }
          } catch (_) {
            // Fall through to click/focus fallback
          }
          nativePicker.focus();
          nativePicker.click();
        });

        nativePicker.addEventListener('change', () => {
          const iso = String(nativePicker.value || '').trim();
          setFieldError(textInput, errorEl, '');
          setIsoValue(iso);
          if (textInput) textInput.focus();
        });
      }

      return {
        setIsoValue,
        getIsoValue,
        relocalize,
      };
    }

    // Mirror worldwide country list into profile editor select without duplicating HTML options
    if (profileCountrySelect && countrySelect && profileCountrySelect.options.length === 0) {
      Array.from(countrySelect.options).forEach((opt) => {
        profileCountrySelect.appendChild(opt.cloneNode(true));
      });
    }

    // Proposal composer elements
    const proposalForm = document.getElementById('proposal-form');
    const proposalFeedbackAlert = document.getElementById('proposal-feedback-alert');
    const proposalTitleInput = document.getElementById('proposal-title');
    const proposalRegionSelect = document.getElementById('proposal-region');
    const proposalSectorSelect = document.getElementById('proposal-sector');
    const proposalDescInput = document.getElementById('proposal-description');
    const proposalImpactInput = document.getElementById('proposal-impact');
    const proposalDescCount = document.getElementById('proposal-description-count');
    const proposalImpactCount = document.getElementById('proposal-impact-count');
    const proposalNonPoliticalCheckbox = document.getElementById('proposal-non-political');
    const proposalPolicyViolation = document.getElementById('proposal-policy-violation');
    const proposalPolicyViolationText = document.getElementById('proposal-policy-violation-text');
    const proposalSubmitBtn = document.getElementById('proposal-submit-btn');

    const errorProposalTitle = document.getElementById('error-proposal-title');
    const errorProposalRegion = document.getElementById('error-proposal-region');
    const errorProposalSector = document.getElementById('error-proposal-sector');
    const errorProposalDesc = document.getElementById('error-proposal-description');
    const errorProposalImpact = document.getElementById('error-proposal-impact');
    const errorProposalPledge = document.getElementById('error-proposal-pledge');

    // Proposal history elements
    const submissionsCountPill = document.getElementById('submissions-count-pill');
    const submissionsList = document.getElementById('submissions-list');
    const filterChips = Array.from(document.querySelectorAll('[data-proposal-filter]'));

    const state = {
      account: null,
      submissions: [],
      activeFilter: 'all',
      pendingPreviewToken: null,
      pendingUnverifiedEmail: '',
    };

    function setFieldError(input, errEl, message) {
      if (errEl) errEl.textContent = message || '';
      if (input) input.setAttribute('aria-invalid', message ? 'true' : 'false');
    }

    const signupBirthdayField = createLocalizedBirthdayController({
      textInput: birthdayInput,
      pickerBtn: birthdayPickerBtn,
      nativePicker: birthdayNativePicker,
      ageOutput: signupAgeDisplay,
      errorEl: errorBirthday,
    });

    const profileBirthdayField = createLocalizedBirthdayController({
      textInput: profileBirthdayInput,
      pickerBtn: profileBirthdayPickerBtn,
      nativePicker: profileBirthdayNativePicker,
      ageOutput: profileAgeDisplay,
      errorEl: errorProfileBirthday,
      getFallbackAge: () => state.account?.age ?? null,
    });

    function showAlert(el, message, type = 'info') {
      if (!el) return;
      if (!message) {
        el.hidden = true;
        el.textContent = '';
        el.className = 'account-alert';
        return;
      }
      el.hidden = false;
      el.textContent = message;
      el.className = `account-alert account-alert--${type}`;
    }

    function updateNavCtas(account) {
      if (account) {
        if (headerCtaDesktop) headerCtaDesktop.textContent = t('nav.ctaMyAccount', null, 'My Account');
        if (headerCtaMobile) headerCtaMobile.textContent = t('nav.ctaAccount', null, 'Account');
        if (mobileBarCta) mobileBarCta.textContent = t('nav.ctaSubmitProposal', null, 'Submit Proposal');
        if (mobileNavCta) mobileNavCta.textContent = t('nav.ctaMyAccountProposals', null, 'My Account & Proposals');
      } else {
        if (headerCtaDesktop) headerCtaDesktop.textContent = t('nav.ctaCreate', null, 'Create Your Account');
        if (headerCtaMobile) headerCtaMobile.textContent = t('nav.ctaJoin', null, 'Join');
        if (mobileBarCta) mobileBarCta.textContent = t('nav.mobileJoin', null, 'Join the Movement');
        if (mobileNavCta) mobileNavCta.textContent = t('nav.mobileJoin', null, 'Join the Movement');
      }
    }

    function switchAuthTab(tabName) {
      tabButtons.forEach((btn) => {
        const active = btn.getAttribute('data-auth-tab') === tabName;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      Object.entries(tabPanels).forEach(([key, panel]) => {
        if (!panel) return;
        const active = key === tabName;
        panel.hidden = !active;
        panel.classList.toggle('is-active', active);
      });
    }

    function applyVerificationPreview(result) {
      if (result && result.deliveryMode === 'preview' && result.verificationPreview) {
        state.pendingPreviewToken = null;
        try {
          const parsedUrl = new URL(result.verificationPreview.url, window.location.origin);
          state.pendingPreviewToken = parsedUrl.searchParams.get('verify');
        } catch (_) {
          state.pendingPreviewToken = null;
        }
        if (verifyPreviewCode) {
          verifyPreviewCode.textContent = result.verificationPreview.code || '------';
        }
        if (verifyPreviewBox) {
          verifyPreviewBox.hidden = false;
        }
      } else {
        state.pendingPreviewToken = null;
        if (verifyPreviewBox) {
          verifyPreviewBox.hidden = true;
        }
      }
    }

    function formatDate(isoString) {
      if (i18n && typeof i18n.formatDate === 'function') {
        return i18n.formatDate(isoString);
      }
      try {
        return new Intl.DateTimeFormat('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }).format(new Date(isoString));
      } catch (_) {
        return '';
      }
    }

    function renderSubmissions() {
      if (!submissionsList) return;
      const total = state.submissions.length;
      if (portalProposalCount) portalProposalCount.textContent = String(total);
      if (submissionsCountPill) {
        submissionsCountPill.textContent = t('portal.totalCount', { count: total }, `${total} Total`);
      }

      const filtered =
        state.activeFilter === 'all'
          ? state.submissions
          : state.submissions.filter((item) => item.category === state.activeFilter);

      submissionsList.innerHTML = '';

      if (filtered.length === 0) {
        const emptyEl = document.createElement('div');
        emptyEl.className = 'submissions-empty';

        const titleEl = document.createElement('p');
        titleEl.className = 'submissions-empty__title';
        titleEl.textContent =
          total === 0
            ? t('portal.emptyTitle', null, 'No proposals submitted yet.')
            : t('portal.emptyFilterTitle', null, 'No proposals in this category yet.');

        const textEl = document.createElement('p');
        textEl.className = 'submissions-empty__text';
        textEl.textContent =
          total === 0
            ? t(
                'portal.emptyText',
                null,
                'Use the form to submit what you see should be improved, better implemented, built, or done in Africa to bring prosperity directly to the people.'
              )
            : t(
                'portal.emptyFilterText',
                null,
                'Switch filters or submit a new practical proposal in this category.'
              );

        emptyEl.appendChild(titleEl);
        emptyEl.appendChild(textEl);
        submissionsList.appendChild(emptyEl);
        return;
      }

      filtered.forEach((item) => {
        const card = document.createElement('article');
        card.className = 'proposal-card';

        const top = document.createElement('div');
        top.className = 'proposal-card__top';

        const badges = document.createElement('div');
        badges.className = 'proposal-card__badges';

        const tag = document.createElement('span');
        tag.className = 'proposal-tag';
        tag.textContent = i18n
          ? i18n.formatCategory(item.category, item.categoryLabel)
          : item.categoryLabel || item.category;

        const ref = document.createElement('span');
        ref.className = 'proposal-ref';
        ref.textContent = item.referenceCode;

        badges.appendChild(tag);
        badges.appendChild(ref);

        const dateEl = document.createElement('span');
        dateEl.className = 'proposal-date';
        dateEl.textContent = formatDate(item.createdAt);

        top.appendChild(badges);
        top.appendChild(dateEl);

        const title = document.createElement('h4');
        title.className = 'proposal-card__title';
        title.textContent = item.title;

        const meta = document.createElement('p');
        meta.className = 'proposal-card__meta';
        const regionLabel = i18n ? i18n.formatRegion(item.region) : item.region;
        const sectorLabel = i18n ? i18n.formatSector(item.sector) : item.sector;
        meta.textContent = `${regionLabel} · ${sectorLabel}`;

        const descSec = document.createElement('div');
        descSec.className = 'proposal-card__section';
        const descLabel = document.createElement('span');
        descLabel.className = 'proposal-card__label';
        descLabel.textContent = t('portal.actionProposed', null, 'Action Proposed');
        const descText = document.createElement('p');
        descText.className = 'proposal-card__text';
        descText.textContent = item.description;
        descSec.appendChild(descLabel);
        descSec.appendChild(descText);

        const impactSec = document.createElement('div');
        impactSec.className = 'proposal-card__section';
        const impactLabel = document.createElement('span');
        impactLabel.className = 'proposal-card__label';
        impactLabel.textContent = t('portal.directImpact', null, 'Direct Prosperity Impact');
        const impactText = document.createElement('p');
        impactText.className = 'proposal-card__text';
        impactText.textContent = item.directImpact;
        impactSec.appendChild(impactLabel);
        impactSec.appendChild(impactText);

        const footer = document.createElement('div');
        footer.className = 'proposal-card__footer';

        const status = document.createElement('span');
        status.className = 'proposal-status';
        const statusValue =
          !item.status || item.status === 'received'
            ? t('portal.statusReceived', null, 'received')
            : item.status;
        status.textContent = t('portal.statusLabel', { status: statusValue }, `Status: ${statusValue}`);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'proposal-delete-btn';
        delBtn.textContent = t('portal.withdraw', null, 'Withdraw');
        delBtn.addEventListener('click', async () => {
          if (delBtn.dataset.confirming !== 'true') {
            delBtn.dataset.confirming = 'true';
            delBtn.textContent = t('portal.confirmWithdraw', null, 'Confirm Withdraw?');
            setTimeout(() => {
              if (delBtn.isConnected && delBtn.dataset.confirming === 'true') {
                delBtn.dataset.confirming = 'false';
                delBtn.textContent = t('portal.withdraw', null, 'Withdraw');
              }
            }, 4000);
            return;
          }
          delBtn.disabled = true;
          delBtn.textContent = t('portal.removing', null, 'Removing...');
          try {
            await api.deleteSubmission(item.id);
            state.submissions = state.submissions.filter((s) => s.id !== item.id);
            renderSubmissions();
          } catch (err) {
            delBtn.disabled = false;
            delBtn.dataset.confirming = 'false';
            delBtn.textContent = t('portal.withdraw', null, 'Withdraw');
            showAlert(
              proposalFeedbackAlert,
              translateError(err, 'msg.errGenericWithdraw', 'Unable to withdraw proposal.'),
              'error'
            );
          }
        });

        footer.appendChild(status);
        footer.appendChild(delBtn);

        card.appendChild(top);
        card.appendChild(title);
        card.appendChild(meta);
        card.appendChild(descSec);
        card.appendChild(impactSec);
        card.appendChild(footer);

        submissionsList.appendChild(card);
      });
    }

    async function loadSubmissions() {
      try {
        const res = await api.listSubmissions();
        state.submissions = Array.isArray(res.submissions) ? res.submissions : [];
        renderSubmissions();
      } catch (err) {
        showAlert(
          proposalFeedbackAlert,
          translateError(err, 'msg.errGenericLoad', 'Unable to load your proposals.'),
          'error'
        );
      }
    }

    function formatGenderLabel(gender) {
      if (gender === 'male') return t('auth.genderMale', null, 'Male');
      if (gender === 'female') return t('auth.genderFemale', null, 'Female');
      if (gender === 'prefer_not_to_say') return t('auth.genderPreferNot', null, 'Prefer not to say');
      return '';
    }

    function syncMemberIdentity(account) {
      if (portalMemberName) portalMemberName.textContent = account.fullName || t('portal.memberFallback', null, 'Member');
      if (portalMemberEmail) portalMemberEmail.textContent = account.email || '';
      if (portalMemberId) portalMemberId.textContent = account.memberId || '';
      if (portalMemberCountry) {
        portalMemberCountry.textContent = account.country
          ? (i18n ? i18n.formatRegion(account.country) : account.country)
          : t('portal.worldwide', null, 'Worldwide');
      }

      if (portalMemberDemographics) {
        const parts = [];
        if (account.age) parts.push(t('portal.agePrefix', { age: account.age }, `Age ${account.age}`));
        const gLabel = formatGenderLabel(account.gender);
        if (gLabel && account.gender !== 'prefer_not_to_say') parts.push(gLabel);
        if (account.occupation) parts.push(account.occupation);
        portalMemberDemographics.textContent =
          parts.length > 0 ? parts.join(' · ') : t('portal.addDemographics', null, 'Add your birthday, gender & occupation');
      }

      if (profileCountrySelect && account.country) profileCountrySelect.value = account.country;
      profileBirthdayField.setIsoValue(account.birthday || '', account.age);
      if (profileGenderSelect) profileGenderSelect.value = account.gender || '';
      if (profileOccupationInput) profileOccupationInput.value = account.occupation || '';
      if (profileNewsletterBba) profileNewsletterBba.checked = Boolean(account.newsletterBuybackAfrica);
      if (profileNewsletterAbsy) profileNewsletterAbsy.checked = Boolean(account.newsletterAbsyFaber);
    }

    function setProfilePanelOpen(open) {
      if (!portalProfilePanel) return;
      portalProfilePanel.hidden = !open;
      if (portalEditProfileBtn) {
        portalEditProfileBtn.setAttribute('aria-expanded', String(open));
      }
    }

    function enterPortal(account, welcomeMessage) {
      state.account = account;
      authView.hidden = true;
      portalView.hidden = false;
      updateNavCtas(account);
      syncMemberIdentity(account);

      // If a member hasn't entered demographics/birthday yet, open the profile drawer gently
      const needsDemographics = !account.birthday || !account.gender || !account.occupation;
      setProfilePanelOpen(needsDemographics);
      if (needsDemographics) {
        showAlert(
          profileFeedbackAlert,
          t(
            'portal.completeProfilePrompt',
            null,
            'Complete your profile below (where you are from, your birthday, gender, what you do, and newsletter preferences).'
          ),
          'info'
        );
      } else {
        showAlert(profileFeedbackAlert, '');
      }

      // Pre-select member's African country in the proposal region dropdown if it matches
      if (proposalRegionSelect && account.country) {
        const matchOption = Array.from(proposalRegionSelect.options).find(
          (opt) => opt.value === account.country
        );
        if (matchOption && !proposalRegionSelect.value) {
          proposalRegionSelect.value = matchOption.value;
        }
      }

      if (welcomeMessage) {
        showAlert(proposalFeedbackAlert, welcomeMessage, 'success');
      } else {
        showAlert(proposalFeedbackAlert, '');
      }

      loadSubmissions();
    }

    function exitPortal() {
      state.account = null;
      state.submissions = [];
      portalView.hidden = true;
      authView.hidden = false;
      updateNavCtas(null);
      switchAuthTab('login');
      showAlert(
        authGlobalAlert,
        t('msg.signedOut', null, 'You have been signed out of your #buybackafrica account.'),
        'info'
      );
    }

    function syncPasswordToggleLabels() {
      document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
        const targetId = btn.getAttribute('data-toggle-password');
        const input = document.getElementById(targetId);
        if (!input) return;
        const showing = input.type === 'text';
        btn.textContent = showing ? t('auth.hidePw', null, 'Hide') : t('auth.showPw', null, 'Show');
        btn.setAttribute(
          'aria-label',
          showing ? t('auth.hidePwAria', null, 'Hide password') : t('auth.showPwAria', null, 'Show password')
        );
      });
    }

    // Password show/hide toggles
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-toggle-password');
        const input = document.getElementById(targetId);
        if (!input) return;
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        syncPasswordToggleLabels();
      });
    });

    // Tab switching
    tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        showAlert(authGlobalAlert, '');
        switchAuthTab(btn.getAttribute('data-auth-tab'));
      });
    });

    // Filter chips
    filterChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        state.activeFilter = chip.getAttribute('data-proposal-filter') || 'all';
        filterChips.forEach((c) => c.classList.toggle('is-active', c === chip));
        renderSubmissions();
      });
    });

    // Character counters & live non-political screening on proposal form
    function updateCountersAndPolicy() {
      if (proposalDescCount && proposalDescInput) {
        proposalDescCount.textContent = `${formatNumber(proposalDescInput.value.length)} / ${formatNumber(2500)}`;
      }
      if (proposalImpactCount && proposalImpactInput) {
        proposalImpactCount.textContent = `${formatNumber(proposalImpactInput.value.length)} / ${formatNumber(1500)}`;
      }
      if (proposalPolicyViolation && proposalPolicyViolationText) {
        const check = api.checkNonPoliticalPolicy({
          title: proposalTitleInput?.value || '',
          description: proposalDescInput?.value || '',
          directImpact: proposalImpactInput?.value || '',
          sector: proposalSectorSelect?.value || '',
        });
        if (!check.allowed) {
          proposalPolicyViolation.hidden = false;
          const localizedReason = t('msg.policyReason', null, check.reason);
          const localizedCats = i18n
            ? i18n.formatPolicyCategories(check.matchedCategories)
            : check.matchedCategories.join(', ');
          proposalPolicyViolationText.textContent = t(
            'msg.policyDetected',
            { reason: localizedReason, categories: localizedCats },
            `${localizedReason} (Detected: ${localizedCats})`
          );
        } else {
          proposalPolicyViolation.hidden = true;
          proposalPolicyViolationText.textContent = '';
        }
      }
    }

    [proposalTitleInput, proposalDescInput, proposalImpactInput].forEach((el) => {
      if (el) el.addEventListener('input', updateCountersAndPolicy);
    });
    if (proposalSectorSelect) {
      proposalSectorSelect.addEventListener('change', () => {
        setFieldError(proposalSectorSelect, errorProposalSector, '');
        updateCountersAndPolicy();
      });
    }

    // Clear individual field errors on input
    if (nameInput) nameInput.addEventListener('input', () => setFieldError(nameInput, errorName, ''));
    if (emailInput) emailInput.addEventListener('input', () => setFieldError(emailInput, errorEmail, ''));
    if (passwordInput) passwordInput.addEventListener('input', () => setFieldError(passwordInput, errorPassword, ''));
    if (countrySelect) countrySelect.addEventListener('change', () => setFieldError(countrySelect, errorCountry, ''));
    if (genderSelect) genderSelect.addEventListener('change', () => setFieldError(genderSelect, errorGender, ''));
    if (occupationInput) occupationInput.addEventListener('input', () => setFieldError(occupationInput, errorOccupation, ''));
    if (pledgeCheckbox) pledgeCheckbox.addEventListener('change', () => setFieldError(pledgeCheckbox, errorPledge, ''));
    if (profileCountrySelect) profileCountrySelect.addEventListener('change', () => setFieldError(profileCountrySelect, errorProfileCountry, ''));
    if (profileGenderSelect) profileGenderSelect.addEventListener('change', () => setFieldError(profileGenderSelect, errorProfileGender, ''));
    if (profileOccupationInput) profileOccupationInput.addEventListener('input', () => setFieldError(profileOccupationInput, errorProfileOccupation, ''));
    if (loginEmailInput) loginEmailInput.addEventListener('input', () => setFieldError(loginEmailInput, errorLoginEmail, ''));
    if (loginPasswordInput) loginPasswordInput.addEventListener('input', () => setFieldError(loginPasswordInput, errorLoginPassword, ''));
    if (verifyEmailInput) verifyEmailInput.addEventListener('input', () => setFieldError(verifyEmailInput, errorVerifyEmail, ''));
    if (verifyCodeInput) {
      verifyCodeInput.addEventListener('input', () => {
        verifyCodeInput.value = verifyCodeInput.value.replace(/\D/g, '').slice(0, 6);
        setFieldError(verifyCodeInput, errorVerifyCode, '');
      });
    }
    if (proposalTitleInput) proposalTitleInput.addEventListener('input', () => setFieldError(proposalTitleInput, errorProposalTitle, ''));
    if (proposalRegionSelect) proposalRegionSelect.addEventListener('change', () => setFieldError(proposalRegionSelect, errorProposalRegion, ''));
    if (proposalDescInput) proposalDescInput.addEventListener('input', () => setFieldError(proposalDescInput, errorProposalDesc, ''));
    if (proposalImpactInput) proposalImpactInput.addEventListener('input', () => setFieldError(proposalImpactInput, errorProposalImpact, ''));
    if (proposalNonPoliticalCheckbox) {
      proposalNonPoliticalCheckbox.addEventListener('change', () => {
        setFieldError(proposalNonPoliticalCheckbox, errorProposalPledge, '');
      });
    }

    // Profile drawer toggles & save handler
    if (portalEditProfileBtn) {
      portalEditProfileBtn.addEventListener('click', () => {
        const isOpen = portalProfilePanel && !portalProfilePanel.hidden;
        setProfilePanelOpen(!isOpen);
      });
    }
    if (portalCloseProfileBtn) {
      portalCloseProfileBtn.addEventListener('click', () => setProfilePanelOpen(false));
    }
    if (profileForm) {
      profileForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        showAlert(profileFeedbackAlert, '');

        const country = profileCountrySelect.value;
        const birthday = profileBirthdayField.getIsoValue();
        const gender = profileGenderSelect.value;
        const occupation = profileOccupationInput.value.trim();
        const newsletterBuybackAfrica = Boolean(profileNewsletterBba && profileNewsletterBba.checked);
        const newsletterAbsyFaber = Boolean(profileNewsletterAbsy && profileNewsletterAbsy.checked);

        let valid = true;
        if (!country) {
          setFieldError(profileCountrySelect, errorProfileCountry, t('msg.errCountry', null, 'Please select your country.'));
          valid = false;
        }
        if (!isValidBirthday(birthday)) {
          setFieldError(
            profileBirthdayInput,
            errorProfileBirthday,
            t('msg.errBirthday', null, 'Please enter a valid birthday in MM/DD/YYYY format (age must be 13–120).')
          );
          valid = false;
        }
        if (!gender) {
          setFieldError(profileGenderSelect, errorProfileGender, t('msg.errGenderShort', null, 'Please select an option.'));
          valid = false;
        }
        if (occupation.length < 2) {
          setFieldError(profileOccupationInput, errorProfileOccupation, t('msg.errOccupationShort', null, 'Please share what you do.'));
          valid = false;
        }
        if (!valid) return;

        profileSaveBtn.disabled = true;
        profileSaveBtn.textContent = t('portal.savingProfile', null, 'Saving...');

        try {
          const res = await api.updateProfile({
            country,
            birthday,
            gender,
            occupation,
            newsletterBuybackAfrica,
            newsletterAbsyFaber,
          });
          if (res && res.ok && res.account) {
            state.account = res.account;
            syncMemberIdentity(res.account);
            showAlert(profileFeedbackAlert, t('portal.profileSaved', null, 'Profile saved.'), 'success');
          }
        } catch (err) {
          if (err.field === 'birthday') {
            setFieldError(
              profileBirthdayInput,
              errorProfileBirthday,
              t('msg.errBirthday', null, err.message)
            );
          } else {
            showAlert(
              profileFeedbackAlert,
              translateError(err, 'msg.errGenericProfile', 'Unable to save profile right now.'),
              'error'
            );
          }
        } finally {
          profileSaveBtn.disabled = false;
          profileSaveBtn.textContent = t('portal.saveProfile', null, 'Save Profile Details');
        }
      });
    }

    // 1) Registration submission -> triggers mandatory email confirmation step
    if (joinForm) {
      joinForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        showAlert(authGlobalAlert, '');

        const fullName = nameInput.value.trim();
        const email = emailInput.value.trim().toLowerCase();
        const password = passwordInput.value;
        const country = countrySelect.value;
        const birthday = signupBirthdayField.getIsoValue();
        const gender = genderSelect ? genderSelect.value : '';
        const occupation = occupationInput ? occupationInput.value.trim() : '';
        const newsletterBuybackAfrica = Boolean(signupNewsletterBba && signupNewsletterBba.checked);
        const newsletterAbsyFaber = Boolean(signupNewsletterAbsy && signupNewsletterAbsy.checked);
        const agreesAfricaMustBeDefended = Boolean(pledgeCheckbox && pledgeCheckbox.checked);

        let valid = true;
        if (fullName.length < 2) {
          setFieldError(nameInput, errorName, t('msg.errName', null, 'Please enter your full name.'));
          valid = false;
        }
        if (!EMAIL_REGEX.test(email)) {
          setFieldError(emailInput, errorEmail, t('msg.errEmail', null, 'Please enter a valid email address.'));
          valid = false;
        }
        if (password.length < 8) {
          setFieldError(passwordInput, errorPassword, t('msg.errPassword', null, 'Password must be at least 8 characters.'));
          valid = false;
        }
        if (!country) {
          setFieldError(countrySelect, errorCountry, t('msg.errCountry', null, 'Please select your country.'));
          valid = false;
        }
        if (!isValidBirthday(birthday)) {
          setFieldError(
            birthdayInput,
            errorBirthday,
            t('msg.errBirthday', null, 'Please enter a valid birthday in MM/DD/YYYY format (age must be 13–120).')
          );
          valid = false;
        }
        if (!gender) {
          setFieldError(genderSelect, errorGender, t('msg.errGender', null, 'Please select male, female, or prefer not to say.'));
          valid = false;
        }
        if (occupation.length < 2) {
          setFieldError(occupationInput, errorOccupation, t('msg.errOccupation', null, 'Please share what you do (e.g., Engineer, Farmer, Student).'));
          valid = false;
        }
        if (!agreesAfricaMustBeDefended) {
          setFieldError(
            pledgeCheckbox,
            errorPledge,
            t(
              'msg.errPledge',
              null,
              'To open an account, please confirm that you agree that for anyone to be free anywhere, Africa must be defended.'
            )
          );
          valid = false;
        }
        if (!valid) return;

        signupSubmitBtn.disabled = true;
        signupSubmitBtn.textContent = t('auth.registerBusy', null, 'Creating Account...');

        try {
          const result = await api.createAccount({
            fullName,
            email,
            password,
            country,
            birthday,
            gender,
            occupation,
            newsletterBuybackAfrica,
            newsletterAbsyFaber,
            agreesAfricaMustBeDefended,
          });

          if (result && result.ok) {
            joinForm.reset();
            signupBirthdayField.setIsoValue('');
            if (verifyEmailInput) verifyEmailInput.value = result.email;
            if (verifyCodeInput) verifyCodeInput.value = '';
            if (verifyIntroDesc) {
              verifyIntroDesc.textContent =
                result.deliveryMode === 'email'
                  ? t(
                      'auth.verifyIntroSent',
                      { email: result.email, memberId: result.memberId },
                      `We sent a confirmation link and 6-digit code to ${result.email}. Confirm your email address below to activate account ${result.memberId}.`
                    )
                  : t(
                      'auth.verifyIntroReserved',
                      { email: result.email, memberId: result.memberId },
                      `Account ${result.memberId} is reserved for ${result.email} and awaits email confirmation. Confirm below to activate your account.`
                    );
            }
            applyVerificationPreview(result);
            switchAuthTab('verify');
            showAlert(
              authGlobalAlert,
              t(
                'msg.accountCreated',
                { memberId: result.memberId, email: result.email },
                `Account created (${result.memberId}). Confirm ${result.email} to enter your member portal and submit proposals.`
              ),
              'success'
            );
            if (verifyCodeInput) verifyCodeInput.focus();
          }
        } catch (err) {
          const msg = translateError(err, 'msg.errGenericRegister', 'Unable to create account right now.');
          if (err.code === 'ACCOUNT_EXISTS') {
            setFieldError(emailInput, errorEmail, msg);
            showAlert(authGlobalAlert, msg, 'info');
          } else if (err.field === 'fullName') {
            setFieldError(nameInput, errorName, t('msg.errName', null, err.message));
          } else if (err.field === 'password') {
            setFieldError(passwordInput, errorPassword, t('msg.errPassword', null, err.message));
          } else if (err.field === 'country') {
            setFieldError(countrySelect, errorCountry, t('msg.errCountry', null, err.message));
          } else if (err.field === 'birthday') {
            setFieldError(birthdayInput, errorBirthday, t('msg.errBirthday', null, err.message));
          } else if (err.field === 'gender') {
            setFieldError(genderSelect, errorGender, t('msg.errGender', null, err.message));
          } else if (err.field === 'occupation') {
            setFieldError(occupationInput, errorOccupation, t('msg.errOccupation', null, err.message));
          } else if (err.field === 'agreesAfricaMustBeDefended') {
            setFieldError(pledgeCheckbox, errorPledge, t('msg.errPledge', null, err.message));
          } else {
            showAlert(authGlobalAlert, msg, 'error');
          }
        } finally {
          signupSubmitBtn.disabled = false;
          signupSubmitBtn.textContent = t('auth.registerBtn', null, 'Create Account & Send Confirmation');
        }
      });
    }

    // 2) Sign In submission (blocks unverified emails)
    if (loginForm) {
      loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        showAlert(authGlobalAlert, '');
        if (loginUnverifiedCallout) loginUnverifiedCallout.hidden = true;

        const email = loginEmailInput.value.trim().toLowerCase();
        const password = loginPasswordInput.value;

        let valid = true;
        if (!EMAIL_REGEX.test(email)) {
          setFieldError(loginEmailInput, errorLoginEmail, t('msg.errLoginEmail', null, 'Enter a valid email address.'));
          valid = false;
        }
        if (!password) {
          setFieldError(loginPasswordInput, errorLoginPassword, t('msg.errLoginPassword', null, 'Enter your password.'));
          valid = false;
        }
        if (!valid) return;

        loginSubmitBtn.disabled = true;
        loginSubmitBtn.textContent = t('auth.loginBusy', null, 'Signing In...');

        try {
          const result = await api.signIn({ email, password });
          if (result && result.ok && result.account) {
            loginForm.reset();
            enterPortal(result.account);
          }
        } catch (err) {
          const msg = translateError(err, 'msg.errGenericLogin', 'Invalid email or password.');
          if (err.code === 'EMAIL_NOT_VERIFIED') {
            state.pendingUnverifiedEmail = err.email || email;
            if (loginUnverifiedCallout) loginUnverifiedCallout.hidden = false;
            showAlert(authGlobalAlert, msg, 'info');
          } else {
            showAlert(authGlobalAlert, msg, 'error');
          }
        } finally {
          loginSubmitBtn.disabled = false;
          loginSubmitBtn.textContent = t('auth.loginBtn', null, 'Sign In to Member Account');
        }
      });
    }

    if (loginGoVerifyBtn) {
      loginGoVerifyBtn.addEventListener('click', () => {
        if (verifyEmailInput && state.pendingUnverifiedEmail) {
          verifyEmailInput.value = state.pendingUnverifiedEmail;
        }
        switchAuthTab('verify');
        if (verifyCodeInput) verifyCodeInput.focus();
      });
    }

    // 3) Email confirmation via 6-digit code OR verification link
    async function confirmWithToken(token) {
      showAlert(authGlobalAlert, t('msg.confirmingEmail', null, 'Confirming your email address...'), 'info');
      switchAuthTab('verify');
      try {
        const result = await api.verifyEmail({ token });
        if (result && result.ok && result.account) {
          // Clean ?verify=... from address bar
          if (window.history && window.history.replaceState) {
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('verify');
            cleanUrl.hash = 'join';
            window.history.replaceState({}, document.title, cleanUrl.toString());
          }
          applyVerificationPreview(null);
          enterPortal(
            result.account,
            t(
              'msg.emailConfirmedWelcome',
              null,
              'Your email address is confirmed! Welcome to your #buybackafrica member account — you can now submit practical prosperity proposals below.'
            )
          );
        }
      } catch (err) {
        showAlert(
          authGlobalAlert,
          translateError(err, 'msg.errGenericVerifyLink', 'Unable to confirm email link.'),
          'error'
        );
      }
    }

    if (verifyPreviewLinkBtn) {
      verifyPreviewLinkBtn.addEventListener('click', () => {
        if (state.pendingPreviewToken) {
          confirmWithToken(state.pendingPreviewToken);
        }
      });
    }

    if (verifyForm) {
      verifyForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        showAlert(authGlobalAlert, '');

        const email = verifyEmailInput.value.trim().toLowerCase();
        const code = verifyCodeInput.value.replace(/\D/g, '').trim();

        let valid = true;
        if (!EMAIL_REGEX.test(email)) {
          setFieldError(verifyEmailInput, errorVerifyEmail, t('msg.errVerifyEmail', null, 'Enter the email address you registered with.'));
          valid = false;
        }
        if (!/^\d{6}$/.test(code)) {
          setFieldError(verifyCodeInput, errorVerifyCode, t('msg.errVerifyCode', null, 'Enter the 6-digit confirmation code.'));
          valid = false;
        }
        if (!valid) return;

        verifySubmitBtn.disabled = true;
        verifySubmitBtn.textContent = t('auth.verifyBusy', null, 'Confirming Email...');

        try {
          const result = await api.verifyEmail({ email, code });
          if (result && result.ok && result.account) {
            verifyForm.reset();
            applyVerificationPreview(null);
            enterPortal(
              result.account,
              t(
                'msg.emailConfirmedWelcome',
                null,
                'Your email address is confirmed! Welcome to your #buybackafrica member account — you can now submit practical prosperity proposals below.'
              )
            );
          }
        } catch (err) {
          const msg = translateError(err, 'msg.errGenericVerify', 'Invalid confirmation code.');
          setFieldError(verifyCodeInput, errorVerifyCode, msg);
          showAlert(authGlobalAlert, msg, 'error');
        } finally {
          verifySubmitBtn.disabled = false;
          verifySubmitBtn.textContent = t('auth.verifyBtn', null, 'Confirm Email & Activate Account');
        }
      });
    }

    if (verifyResendBtn) {
      verifyResendBtn.addEventListener('click', async () => {
        const email = (verifyEmailInput?.value || '').trim().toLowerCase();
        if (!EMAIL_REGEX.test(email)) {
          setFieldError(verifyEmailInput, errorVerifyEmail, t('msg.errEmailFirst', null, 'Enter your email address first.'));
          return;
        }
        verifyResendBtn.disabled = true;
        if (verifyResendStatus) verifyResendStatus.textContent = t('auth.resendSending', null, 'Sending...');
        try {
          const res = await api.resendVerification(email);
          applyVerificationPreview(res);
          if (verifyResendStatus) {
            verifyResendStatus.textContent = t('auth.resendIssued', null, res.message || 'New confirmation issued.');
          }
        } catch (err) {
          if (verifyResendStatus) {
            verifyResendStatus.textContent = translateError(err, 'msg.errGenericResend', 'Could not resend right now.');
          }
        } finally {
          setTimeout(() => {
            verifyResendBtn.disabled = false;
          }, 3000);
        }
      });
    }

    // 4) Sign Out
    if (portalLogoutBtn) {
      portalLogoutBtn.addEventListener('click', async () => {
        portalLogoutBtn.disabled = true;
        try {
          await api.signOut();
        } catch (_) {
          // Proceed with local UI reset even if network fails
        } finally {
          portalLogoutBtn.disabled = false;
          exitPortal();
        }
      });
    }

    // 5) Submit Non-Political Prosperity Proposal
    if (proposalForm) {
      proposalForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        showAlert(proposalFeedbackAlert, '');

        const selectedCategory = proposalForm.querySelector('input[name="category"]:checked');
        const category = selectedCategory ? selectedCategory.value : '';
        const title = proposalTitleInput.value.trim();
        const region = proposalRegionSelect.value;
        const sector = proposalSectorSelect.value;
        const description = proposalDescInput.value.trim();
        const directImpact = proposalImpactInput.value.trim();
        const nonPoliticalConfirmed = proposalNonPoliticalCheckbox.checked;

        let valid = true;
        if (title.length < 5) {
          setFieldError(proposalTitleInput, errorProposalTitle, t('msg.errTitle', null, 'Enter a clear title (at least 5 characters).'));
          valid = false;
        }
        if (!region) {
          setFieldError(proposalRegionSelect, errorProposalRegion, t('msg.errRegion', null, 'Select an African country or region.'));
          valid = false;
        }
        if (!sector) {
          setFieldError(proposalSectorSelect, errorProposalSector, t('msg.errSector', null, 'Select a focus area.'));
          valid = false;
        }
        if (description.length < 25) {
          setFieldError(proposalDescInput, errorProposalDesc, t('msg.errDesc', null, 'Describe what should happen and how (at least 25 characters).'));
          valid = false;
        }
        if (directImpact.length < 15) {
          setFieldError(proposalImpactInput, errorProposalImpact, t('msg.errImpact', null, 'Explain how this brings prosperity directly to the people (at least 15 characters).'));
          valid = false;
        }
        if (!nonPoliticalConfirmed) {
          setFieldError(proposalNonPoliticalCheckbox, errorProposalPledge, t('msg.errNonPolitical', null, 'Please confirm this proposal contains no political topics.'));
          valid = false;
        }

        const policyCheck = api.checkNonPoliticalPolicy({
          title,
          description,
          directImpact,
          sector,
          region,
        });
        if (!policyCheck.allowed) {
          const localizedReason = t('msg.policyReason', null, policyCheck.reason);
          const localizedCats = i18n
            ? i18n.formatPolicyCategories(policyCheck.matchedCategories)
            : policyCheck.matchedCategories.join(', ');
          if (proposalPolicyViolation && proposalPolicyViolationText) {
            proposalPolicyViolation.hidden = false;
            proposalPolicyViolationText.textContent = t(
              'msg.policyDetected',
              { reason: localizedReason, categories: localizedCats },
              `${localizedReason} (Detected: ${localizedCats})`
            );
          }
          showAlert(proposalFeedbackAlert, localizedReason, 'error');
          valid = false;
        }

        if (!valid) return;

        proposalSubmitBtn.disabled = true;
        proposalSubmitBtn.textContent = t('portal.submittingBtn', null, 'Submitting Proposal...');

        try {
          const res = await api.createSubmission({
            category,
            title,
            region,
            sector,
            description,
            directImpact,
            nonPoliticalConfirmed,
          });

          if (res && res.ok && res.submission) {
            state.submissions.unshift(res.submission);
            proposalForm.reset();
            updateCountersAndPolicy();
            // Keep member's country pre-selected if applicable
            if (state.account?.country && proposalRegionSelect) {
              const opt = Array.from(proposalRegionSelect.options).find(
                (o) => o.value === state.account.country
              );
              if (opt) proposalRegionSelect.value = opt.value;
            }
            renderSubmissions();
            showAlert(
              proposalFeedbackAlert,
              t(
                'msg.proposalSubmitted',
                { ref: res.submission.referenceCode },
                `Proposal submitted (${res.submission.referenceCode}). Thank you for contributing practical prosperity ideas for Africa.`
              ),
              'success'
            );
          }
        } catch (err) {
          const msg = translateError(err, 'msg.errGenericSubmit', 'Unable to submit proposal right now.');
          if (err.code === 'POLITICAL_CONTENT_BLOCKED') {
            if (proposalPolicyViolation && proposalPolicyViolationText) {
              proposalPolicyViolation.hidden = false;
              proposalPolicyViolationText.textContent = msg;
            }
            showAlert(proposalFeedbackAlert, msg, 'error');
          } else if (err.status === 401) {
            exitPortal();
            showAlert(authGlobalAlert, t('msg.sessionExpired', null, 'Your session expired. Please sign in again.'), 'info');
          } else {
            showAlert(proposalFeedbackAlert, msg, 'error');
          }
        } finally {
          proposalSubmitBtn.disabled = false;
          proposalSubmitBtn.textContent = t('portal.submitBtn', null, 'Submit Prosperity Proposal');
        }
      });
    }

    // Re-render dynamic UI elements whenever the active language changes
    if (i18n && typeof i18n.onChange === 'function') {
      i18n.onChange(() => {
        updateNavCtas(state.account);
        syncPasswordToggleLabels();
        updateCountersAndPolicy();
        signupBirthdayField.relocalize();
        if (state.account) {
          const unsavedIso = profileBirthdayInput ? profileBirthdayInput.dataset.isoValue || '' : '';
          syncMemberIdentity(state.account);
          if (unsavedIso && unsavedIso !== (state.account.birthday || '')) {
            profileBirthdayField.setIsoValue(unsavedIso, state.account.age);
          } else {
            profileBirthdayField.relocalize();
          }
          renderSubmissions();
        } else {
          profileBirthdayField.relocalize();
        }
      });
    }

    // 6) Boot: check URL ?verify=<token> or existing authenticated session
    (async function bootAccountPortal() {
      const params = new URLSearchParams(window.location.search);
      const verifyToken = params.get('verify');

      if (verifyToken) {
        if (joinSection) {
          joinSection.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
        }
        await confirmWithToken(verifyToken);
        return;
      }

      try {
        const session = await api.getSession();
        if (session && session.authenticated && session.account) {
          enterPortal(session.account);
        } else {
          updateNavCtas(null);
        }
      } catch (_) {
        updateNavCtas(null);
      }
    })();
  }
})();
