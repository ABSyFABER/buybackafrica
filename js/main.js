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
    const ageInput = document.getElementById('signup-age');
    const genderSelect = document.getElementById('signup-gender');
    const occupationInput = document.getElementById('signup-occupation');
    const pledgeCheckbox = document.getElementById('signup-pledge');
    const signupSubmitBtn = document.getElementById('signup-submit-btn');
    const errorName = document.getElementById('error-name');
    const errorEmail = document.getElementById('error-email');
    const errorPassword = document.getElementById('error-password');
    const errorCountry = document.getElementById('error-country');
    const errorAge = document.getElementById('error-age');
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
    const profileAgeInput = document.getElementById('profile-age');
    const profileGenderSelect = document.getElementById('profile-gender');
    const profileOccupationInput = document.getElementById('profile-occupation');
    const profileSaveBtn = document.getElementById('profile-save-btn');
    const errorProfileCountry = document.getElementById('error-profile-country');
    const errorProfileAge = document.getElementById('error-profile-age');
    const errorProfileGender = document.getElementById('error-profile-gender');
    const errorProfileOccupation = document.getElementById('error-profile-occupation');
    const portalLogoutBtn = document.getElementById('portal-logout-btn');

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
        if (headerCtaDesktop) headerCtaDesktop.textContent = 'My Account';
        if (headerCtaMobile) headerCtaMobile.textContent = 'Account';
        if (mobileBarCta) mobileBarCta.textContent = 'Submit Proposal';
        if (mobileNavCta) mobileNavCta.textContent = 'My Account & Proposals';
      } else {
        if (headerCtaDesktop) headerCtaDesktop.textContent = 'Create Your Account';
        if (headerCtaMobile) headerCtaMobile.textContent = 'Join';
        if (mobileBarCta) mobileBarCta.textContent = 'Join the Movement';
        if (mobileNavCta) mobileNavCta.textContent = 'Join the Movement';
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
        submissionsCountPill.textContent = `${total} Total`;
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
            ? 'No proposals submitted yet.'
            : 'No proposals in this category yet.';

        const textEl = document.createElement('p');
        textEl.className = 'submissions-empty__text';
        textEl.textContent =
          total === 0
            ? 'Use the form to submit what you see should be improved, better implemented, built, or done in Africa to bring prosperity directly to the people.'
            : 'Switch filters or submit a new practical proposal in this category.';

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
        tag.textContent = item.categoryLabel || item.category;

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
        meta.textContent = `${item.region} · ${item.sector}`;

        const descSec = document.createElement('div');
        descSec.className = 'proposal-card__section';
        const descLabel = document.createElement('span');
        descLabel.className = 'proposal-card__label';
        descLabel.textContent = 'Action Proposed';
        const descText = document.createElement('p');
        descText.className = 'proposal-card__text';
        descText.textContent = item.description;
        descSec.appendChild(descLabel);
        descSec.appendChild(descText);

        const impactSec = document.createElement('div');
        impactSec.className = 'proposal-card__section';
        const impactLabel = document.createElement('span');
        impactLabel.className = 'proposal-card__label';
        impactLabel.textContent = 'Direct Prosperity Impact';
        const impactText = document.createElement('p');
        impactText.className = 'proposal-card__text';
        impactText.textContent = item.directImpact;
        impactSec.appendChild(impactLabel);
        impactSec.appendChild(impactText);

        const footer = document.createElement('div');
        footer.className = 'proposal-card__footer';

        const status = document.createElement('span');
        status.className = 'proposal-status';
        status.textContent = `Status: ${item.status || 'received'}`;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'proposal-delete-btn';
        delBtn.textContent = 'Withdraw';
        delBtn.addEventListener('click', async () => {
          if (delBtn.dataset.confirming !== 'true') {
            delBtn.dataset.confirming = 'true';
            delBtn.textContent = 'Confirm Withdraw?';
            setTimeout(() => {
              if (delBtn.isConnected && delBtn.dataset.confirming === 'true') {
                delBtn.dataset.confirming = 'false';
                delBtn.textContent = 'Withdraw';
              }
            }, 4000);
            return;
          }
          delBtn.disabled = true;
          delBtn.textContent = 'Removing...';
          try {
            await api.deleteSubmission(item.id);
            state.submissions = state.submissions.filter((s) => s.id !== item.id);
            renderSubmissions();
          } catch (err) {
            delBtn.disabled = false;
            delBtn.dataset.confirming = 'false';
            delBtn.textContent = 'Withdraw';
            showAlert(proposalFeedbackAlert, err.message || 'Unable to withdraw proposal.', 'error');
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
        showAlert(proposalFeedbackAlert, err.message || 'Unable to load your proposals.', 'error');
      }
    }

    function formatGenderLabel(gender) {
      if (gender === 'male') return 'Male';
      if (gender === 'female') return 'Female';
      if (gender === 'prefer_not_to_say') return 'Prefer not to say';
      return '';
    }

    function syncMemberIdentity(account) {
      if (portalMemberName) portalMemberName.textContent = account.fullName || 'Member';
      if (portalMemberEmail) portalMemberEmail.textContent = account.email || '';
      if (portalMemberId) portalMemberId.textContent = account.memberId || '';
      if (portalMemberCountry) portalMemberCountry.textContent = account.country || '';

      if (portalMemberDemographics) {
        const parts = [];
        if (account.age) parts.push(`Age ${account.age}`);
        const gLabel = formatGenderLabel(account.gender);
        if (gLabel && account.gender !== 'prefer_not_to_say') parts.push(gLabel);
        if (account.occupation) parts.push(account.occupation);
        portalMemberDemographics.textContent =
          parts.length > 0 ? parts.join(' · ') : 'Add your age, gender & occupation';
      }

      if (profileCountrySelect && account.country) profileCountrySelect.value = account.country;
      if (profileAgeInput) profileAgeInput.value = account.age ? String(account.age) : '';
      if (profileGenderSelect) profileGenderSelect.value = account.gender || '';
      if (profileOccupationInput) profileOccupationInput.value = account.occupation || '';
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

      // If a member hasn't entered demographics yet, open the profile drawer gently
      const needsDemographics = !account.age || !account.gender || !account.occupation;
      setProfilePanelOpen(needsDemographics);
      if (needsDemographics) {
        showAlert(
          profileFeedbackAlert,
          'Complete your profile below (where you are from, your age, gender, and what you do).',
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
      showAlert(authGlobalAlert, 'You have been signed out of your #buybackafrica account.', 'info');
    }

    // Password show/hide toggles
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-toggle-password');
        const input = document.getElementById(targetId);
        if (!input) return;
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        btn.textContent = isPassword ? 'Hide' : 'Show';
        btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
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
        proposalDescCount.textContent = `${proposalDescInput.value.length.toLocaleString('en-US')} / 2,500`;
      }
      if (proposalImpactCount && proposalImpactInput) {
        proposalImpactCount.textContent = `${proposalImpactInput.value.length.toLocaleString('en-US')} / 1,500`;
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
          proposalPolicyViolationText.textContent = `${check.reason} (Detected: ${check.matchedCategories.join(', ')})`;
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
    if (ageInput) ageInput.addEventListener('input', () => setFieldError(ageInput, errorAge, ''));
    if (genderSelect) genderSelect.addEventListener('change', () => setFieldError(genderSelect, errorGender, ''));
    if (occupationInput) occupationInput.addEventListener('input', () => setFieldError(occupationInput, errorOccupation, ''));
    if (pledgeCheckbox) pledgeCheckbox.addEventListener('change', () => setFieldError(pledgeCheckbox, errorPledge, ''));
    if (profileCountrySelect) profileCountrySelect.addEventListener('change', () => setFieldError(profileCountrySelect, errorProfileCountry, ''));
    if (profileAgeInput) profileAgeInput.addEventListener('input', () => setFieldError(profileAgeInput, errorProfileAge, ''));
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
        const ageNum = Number(profileAgeInput.value);
        const gender = profileGenderSelect.value;
        const occupation = profileOccupationInput.value.trim();

        let valid = true;
        if (!country) {
          setFieldError(profileCountrySelect, errorProfileCountry, 'Please select your country.');
          valid = false;
        }
        if (!Number.isInteger(ageNum) || ageNum < 13 || ageNum > 120) {
          setFieldError(profileAgeInput, errorProfileAge, 'Enter a valid age (13–120).');
          valid = false;
        }
        if (!gender) {
          setFieldError(profileGenderSelect, errorProfileGender, 'Please select an option.');
          valid = false;
        }
        if (occupation.length < 2) {
          setFieldError(profileOccupationInput, errorProfileOccupation, 'Please share what you do.');
          valid = false;
        }
        if (!valid) return;

        const origText = profileSaveBtn.textContent;
        profileSaveBtn.disabled = true;
        profileSaveBtn.textContent = 'Saving...';

        try {
          const res = await api.updateProfile({ country, age: ageNum, gender, occupation });
          if (res && res.ok && res.account) {
            state.account = res.account;
            syncMemberIdentity(res.account);
            showAlert(profileFeedbackAlert, res.message || 'Profile saved.', 'success');
          }
        } catch (err) {
          showAlert(profileFeedbackAlert, err.message || 'Unable to save profile right now.', 'error');
        } finally {
          profileSaveBtn.disabled = false;
          profileSaveBtn.textContent = origText;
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
        const ageNum = Number(ageInput ? ageInput.value : '');
        const gender = genderSelect ? genderSelect.value : '';
        const occupation = occupationInput ? occupationInput.value.trim() : '';
        const agreesAfricaMustBeDefended = Boolean(pledgeCheckbox && pledgeCheckbox.checked);

        let valid = true;
        if (fullName.length < 2) {
          setFieldError(nameInput, errorName, 'Please enter your full name.');
          valid = false;
        }
        if (!EMAIL_REGEX.test(email)) {
          setFieldError(emailInput, errorEmail, 'Please enter a valid email address.');
          valid = false;
        }
        if (password.length < 8) {
          setFieldError(passwordInput, errorPassword, 'Password must be at least 8 characters.');
          valid = false;
        }
        if (!country) {
          setFieldError(countrySelect, errorCountry, 'Please select your country.');
          valid = false;
        }
        if (!Number.isInteger(ageNum) || ageNum < 13 || ageNum > 120) {
          setFieldError(ageInput, errorAge, 'Please enter a valid age (13–120).');
          valid = false;
        }
        if (!gender) {
          setFieldError(genderSelect, errorGender, 'Please select male, female, or prefer not to say.');
          valid = false;
        }
        if (occupation.length < 2) {
          setFieldError(occupationInput, errorOccupation, 'Please share what you do (e.g., Engineer, Farmer, Student).');
          valid = false;
        }
        if (!agreesAfricaMustBeDefended) {
          setFieldError(
            pledgeCheckbox,
            errorPledge,
            'To open an account, please confirm that you agree that for anyone to be free anywhere, Africa must be defended.'
          );
          valid = false;
        }
        if (!valid) return;

        const originalLabel = signupSubmitBtn.textContent;
        signupSubmitBtn.disabled = true;
        signupSubmitBtn.textContent = 'Creating Account...';

        try {
          const result = await api.createAccount({
            fullName,
            email,
            password,
            country,
            age: ageNum,
            gender,
            occupation,
            agreesAfricaMustBeDefended,
          });

          if (result && result.ok) {
            joinForm.reset();
            if (verifyEmailInput) verifyEmailInput.value = result.email;
            if (verifyCodeInput) verifyCodeInput.value = '';
            if (verifyIntroDesc) {
              verifyIntroDesc.textContent =
                result.deliveryMode === 'email'
                  ? `We sent a confirmation link and 6-digit code to ${result.email}. Confirm your email address below to activate account ${result.memberId}.`
                  : `Account ${result.memberId} is reserved for ${result.email} and awaits email confirmation. Confirm below to activate your account.`;
            }
            applyVerificationPreview(result);
            switchAuthTab('verify');
            showAlert(
              authGlobalAlert,
              `Account created (${result.memberId}). Confirm ${result.email} to enter your member portal and submit proposals.`,
              'success'
            );
            if (verifyCodeInput) verifyCodeInput.focus();
          }
        } catch (err) {
          if (err.code === 'ACCOUNT_EXISTS') {
            setFieldError(emailInput, errorEmail, err.message);
            showAlert(authGlobalAlert, err.message, 'info');
          } else if (err.field === 'fullName') {
            setFieldError(nameInput, errorName, err.message);
          } else if (err.field === 'password') {
            setFieldError(passwordInput, errorPassword, err.message);
          } else if (err.field === 'country') {
            setFieldError(countrySelect, errorCountry, err.message);
          } else if (err.field === 'age') {
            setFieldError(ageInput, errorAge, err.message);
          } else if (err.field === 'gender') {
            setFieldError(genderSelect, errorGender, err.message);
          } else if (err.field === 'occupation') {
            setFieldError(occupationInput, errorOccupation, err.message);
          } else if (err.field === 'agreesAfricaMustBeDefended') {
            setFieldError(pledgeCheckbox, errorPledge, err.message);
          } else {
            showAlert(authGlobalAlert, err.message || 'Unable to create account right now.', 'error');
          }
        } finally {
          signupSubmitBtn.disabled = false;
          signupSubmitBtn.textContent = originalLabel;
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
          setFieldError(loginEmailInput, errorLoginEmail, 'Enter a valid email address.');
          valid = false;
        }
        if (!password) {
          setFieldError(loginPasswordInput, errorLoginPassword, 'Enter your password.');
          valid = false;
        }
        if (!valid) return;

        const originalLabel = loginSubmitBtn.textContent;
        loginSubmitBtn.disabled = true;
        loginSubmitBtn.textContent = 'Signing In...';

        try {
          const result = await api.signIn({ email, password });
          if (result && result.ok && result.account) {
            loginForm.reset();
            enterPortal(result.account);
          }
        } catch (err) {
          if (err.code === 'EMAIL_NOT_VERIFIED') {
            state.pendingUnverifiedEmail = err.email || email;
            if (loginUnverifiedCallout) loginUnverifiedCallout.hidden = false;
            showAlert(authGlobalAlert, err.message, 'info');
          } else {
            showAlert(authGlobalAlert, err.message || 'Invalid email or password.', 'error');
          }
        } finally {
          loginSubmitBtn.disabled = false;
          loginSubmitBtn.textContent = originalLabel;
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
      showAlert(authGlobalAlert, 'Confirming your email address...', 'info');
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
            'Your email address is confirmed! Welcome to your #buybackafrica member account — you can now submit practical prosperity proposals below.'
          );
        }
      } catch (err) {
        showAlert(authGlobalAlert, err.message || 'Unable to confirm email link.', 'error');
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
          setFieldError(verifyEmailInput, errorVerifyEmail, 'Enter the email address you registered with.');
          valid = false;
        }
        if (!/^\d{6}$/.test(code)) {
          setFieldError(verifyCodeInput, errorVerifyCode, 'Enter the 6-digit confirmation code.');
          valid = false;
        }
        if (!valid) return;

        const originalLabel = verifySubmitBtn.textContent;
        verifySubmitBtn.disabled = true;
        verifySubmitBtn.textContent = 'Confirming Email...';

        try {
          const result = await api.verifyEmail({ email, code });
          if (result && result.ok && result.account) {
            verifyForm.reset();
            applyVerificationPreview(null);
            enterPortal(
              result.account,
              'Your email address is confirmed! Welcome to your #buybackafrica member account — you can now submit practical prosperity proposals below.'
            );
          }
        } catch (err) {
          setFieldError(verifyCodeInput, errorVerifyCode, err.message);
          showAlert(authGlobalAlert, err.message || 'Invalid confirmation code.', 'error');
        } finally {
          verifySubmitBtn.disabled = false;
          verifySubmitBtn.textContent = originalLabel;
        }
      });
    }

    if (verifyResendBtn) {
      verifyResendBtn.addEventListener('click', async () => {
        const email = (verifyEmailInput?.value || '').trim().toLowerCase();
        if (!EMAIL_REGEX.test(email)) {
          setFieldError(verifyEmailInput, errorVerifyEmail, 'Enter your email address first.');
          return;
        }
        verifyResendBtn.disabled = true;
        if (verifyResendStatus) verifyResendStatus.textContent = 'Sending...';
        try {
          const res = await api.resendVerification(email);
          applyVerificationPreview(res);
          if (verifyResendStatus) {
            verifyResendStatus.textContent = res.message || 'New confirmation issued.';
          }
        } catch (err) {
          if (verifyResendStatus) {
            verifyResendStatus.textContent = err.message || 'Could not resend right now.';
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
          setFieldError(proposalTitleInput, errorProposalTitle, 'Enter a clear title (at least 5 characters).');
          valid = false;
        }
        if (!region) {
          setFieldError(proposalRegionSelect, errorProposalRegion, 'Select an African country or region.');
          valid = false;
        }
        if (!sector) {
          setFieldError(proposalSectorSelect, errorProposalSector, 'Select a focus area.');
          valid = false;
        }
        if (description.length < 25) {
          setFieldError(proposalDescInput, errorProposalDesc, 'Describe what should happen and how (at least 25 characters).');
          valid = false;
        }
        if (directImpact.length < 15) {
          setFieldError(proposalImpactInput, errorProposalImpact, 'Explain how this brings prosperity directly to the people (at least 15 characters).');
          valid = false;
        }
        if (!nonPoliticalConfirmed) {
          setFieldError(proposalNonPoliticalCheckbox, errorProposalPledge, 'Please confirm this proposal contains no political topics.');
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
          if (proposalPolicyViolation && proposalPolicyViolationText) {
            proposalPolicyViolation.hidden = false;
            proposalPolicyViolationText.textContent = `${policyCheck.reason} (Detected: ${policyCheck.matchedCategories.join(', ')})`;
          }
          showAlert(proposalFeedbackAlert, policyCheck.reason, 'error');
          valid = false;
        }

        if (!valid) return;

        const originalLabel = proposalSubmitBtn.textContent;
        proposalSubmitBtn.disabled = true;
        proposalSubmitBtn.textContent = 'Submitting Proposal...';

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
              `Proposal submitted (${res.submission.referenceCode}). Thank you for contributing practical prosperity ideas for Africa.`,
              'success'
            );
          }
        } catch (err) {
          if (err.code === 'POLITICAL_CONTENT_BLOCKED') {
            if (proposalPolicyViolation && proposalPolicyViolationText) {
              proposalPolicyViolation.hidden = false;
              proposalPolicyViolationText.textContent = err.message;
            }
            showAlert(proposalFeedbackAlert, err.message, 'error');
          } else if (err.status === 401) {
            exitPortal();
            showAlert(authGlobalAlert, 'Your session expired. Please sign in again.', 'info');
          } else {
            showAlert(proposalFeedbackAlert, err.message || 'Unable to submit proposal right now.', 'error');
          }
        } finally {
          proposalSubmitBtn.disabled = false;
          proposalSubmitBtn.textContent = originalLabel;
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
