/**
 * #buybackafrica — Interactive UI & Motion Controller
 * Handles sticky nav, mobile drawer, scroll-reveal IntersectionObserver,
 * animated stat counters ($800 & 70%), animated profit-split donut chart,
 * and the Join the Movement account-creation form.
 */

(function () {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
      const inJoinSection = joinRect.top < window.innerHeight * 0.85 && joinRect.bottom > 0;
      const shouldShow = pastHero && !inJoinSection;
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
    menuToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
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
      { threshold: 0.05, rootMargin: '0px 0px -10px 0px' }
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
      el.textContent = prefix + target.toLocaleString('en-US') + suffix;
      return;
    }

    const duration = 1100;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(eased * target);
      el.textContent = prefix + current.toLocaleString('en-US') + suffix;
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
   * 7. Join the Movement — Signup Form Validation & Submission Flow
   * ----------------------------------------------------------------------- */
  const joinForm = document.getElementById('join-form');
  const successBox = document.getElementById('signup-success');
  const successDetail = document.getElementById('signup-success-detail');
  const resetBtn = document.getElementById('signup-reset-btn');
  const submitBtn = document.getElementById('signup-submit-btn');

  if (joinForm && successBox) {
    const nameInput = document.getElementById('signup-name');
    const emailInput = document.getElementById('signup-email');
    const countrySelect = document.getElementById('signup-country');
    const diasporaCheckbox = document.getElementById('signup-diaspora');

    const errorName = document.getElementById('error-name');
    const errorEmail = document.getElementById('error-email');
    const errorCountry = document.getElementById('error-country');

    function setFieldError(input, errEl, message) {
      if (!input || !errEl) return;
      errEl.textContent = message;
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
    }

    function validateForm() {
      let valid = true;
      const nameVal = nameInput.value.trim();
      const emailVal = emailInput.value.trim();
      const countryVal = countrySelect.value;

      if (nameVal.length < 2) {
        setFieldError(nameInput, errorName, 'Please enter your full name.');
        valid = false;
      } else {
        setFieldError(nameInput, errorName, '');
      }

      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(emailVal)) {
        setFieldError(emailInput, errorEmail, 'Please enter a valid email address.');
        valid = false;
      } else {
        setFieldError(emailInput, errorEmail, '');
      }

      if (!countryVal) {
        setFieldError(countrySelect, errorCountry, 'Please select your country or region.');
        valid = false;
      } else {
        setFieldError(countrySelect, errorCountry, '');
      }

      return valid;
    }

    // Clear individual field errors as user types/changes
    nameInput.addEventListener('input', () => setFieldError(nameInput, errorName, ''));
    emailInput.addEventListener('input', () => setFieldError(emailInput, errorEmail, ''));
    countrySelect.addEventListener('change', () => setFieldError(countrySelect, errorCountry, ''));

    joinForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!validateForm()) return;

      const payload = {
        fullName: nameInput.value.trim(),
        email: emailInput.value.trim(),
        country: countrySelect.value,
        isAfricanDescent: diasporaCheckbox.checked,
      };

      const originalLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating Account...';

      try {
        const result = await window.BuyBackAfricaAccount.createAccount(payload);
        if (result && result.ok) {
          joinForm.style.display = 'none';
          if (successDetail) {
            successDetail.textContent =
              `Thank you, ${payload.fullName}. Your member account (${result.memberId}) is registered for ${payload.country}. Watch ${payload.email} for exclusive progress reports, early event invitations, and insider dispatches.`;
          }
          successBox.classList.add('is-visible');
          successBox.focus?.();
        }
      } catch (err) {
        setFieldError(emailInput, errorEmail, err.message || 'Something went wrong. Please try again.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
      }
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        joinForm.reset();
        joinForm.style.display = 'grid';
        successBox.classList.remove('is-visible');
        nameInput.focus();
      });
    }
  }
})();
