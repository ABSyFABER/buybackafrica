/**
 * #buybackafrica — Admin Analytics & Member Directory Controller
 * Displays where members are from, age distribution, male/female counts,
 * what members do, searchable member directory, CSV export, and proposals.
 */

(function () {
  'use strict';

  const loginView = document.getElementById('admin-login-view');
  const dashboardView = document.getElementById('admin-dashboard-view');
  const loginForm = document.getElementById('admin-login-form');
  const passwordInput = document.getElementById('admin-password');
  const togglePwBtn = document.getElementById('admin-toggle-pw');
  const loginBtn = document.getElementById('admin-login-btn');
  const loginAlert = document.getElementById('admin-login-alert');
  const globalAlert = document.getElementById('admin-global-alert');

  const refreshBtn = document.getElementById('admin-refresh-btn');
  const exportBtn = document.getElementById('admin-export-btn');
  const logoutBtn = document.getElementById('admin-logout-btn');
  const lastUpdatedEl = document.getElementById('admin-last-updated');

  // KPI elements
  const kpiTotalMembers = document.getElementById('kpi-total-members');
  const kpiVerifiedSub = document.getElementById('kpi-verified-sub');
  const kpiMaleCount = document.getElementById('kpi-male-count');
  const kpiMalePct = document.getElementById('kpi-male-pct');
  const kpiFemaleCount = document.getElementById('kpi-female-count');
  const kpiFemalePct = document.getElementById('kpi-female-pct');
  const kpiCountriesCount = document.getElementById('kpi-countries-count');
  const kpiTopCountry = document.getElementById('kpi-top-country');
  const kpiAvgAge = document.getElementById('kpi-avg-age');
  const kpiAgeRange = document.getElementById('kpi-age-range');
  const kpiTotalProposals = document.getElementById('kpi-total-proposals');
  const kpiNewsletterBba = document.getElementById('kpi-newsletter-bba');
  const kpiNewsletterSub = document.getElementById('kpi-newsletter-sub');
  const tabProposalsCount = document.getElementById('admin-tab-proposals-count');

  // Chart containers
  const genderRatioBar = document.getElementById('gender-ratio-bar');
  const genderList = document.getElementById('gender-breakdown-list');
  const ageList = document.getElementById('age-breakdown-list');
  const countryList = document.getElementById('country-breakdown-list');
  const occupationList = document.getElementById('occupation-breakdown-list');

  // Tabs
  const tabButtons = Array.from(document.querySelectorAll('[data-admin-tab]'));
  const tabPanels = {
    demographics: document.getElementById('admin-panel-demographics'),
    proposals: document.getElementById('admin-panel-proposals'),
  };

  // Directory filters
  const memberSearchInput = document.getElementById('member-search-input');
  const memberCountryFilter = document.getElementById('member-country-filter');
  const memberGenderFilter = document.getElementById('member-gender-filter');
  const memberStatusFilter = document.getElementById('member-status-filter');
  const memberNewsletterFilter = document.getElementById('member-newsletter-filter');
  const memberTableBody = document.getElementById('member-table-body');
  const directoryCountPill = document.getElementById('directory-count-pill');

  // Proposals filters
  const proposalSearchInput = document.getElementById('proposal-search-input');
  const proposalCategoryFilter = document.getElementById('proposal-category-filter');
  const proposalsListEl = document.getElementById('admin-proposals-list');
  const proposalsCountPill = document.getElementById('admin-proposals-count-pill');

  const state = {
    overview: null,
  };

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

  async function api(path, options = {}) {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || 'Request failed.');
      err.status = res.status;
      err.code = data.code || null;
      throw err;
    }
    return data;
  }

  function formatGender(g) {
    if (g === 'male') return 'Male';
    if (g === 'female') return 'Female';
    if (g === 'prefer_not_to_say') return 'Prefer not to say';
    return '—';
  }

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(iso));
    } catch (_) {
      return iso;
    }
  }

  function renderBarList(container, items, getLabel, getFillClass) {
    if (!container) return;
    container.innerHTML = '';

    const nonEmpty = items.filter((i) => i.count > 0);
    if (nonEmpty.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'analytics-empty';
      empty.textContent = 'No data recorded yet.';
      container.appendChild(empty);
      return;
    }

    const maxCount = Math.max(...items.map((i) => i.count), 1);

    items.forEach((item) => {
      if (item.count === 0 && items.length > 8) return;
      const row = document.createElement('div');
      row.className = 'bar-row';

      const meta = document.createElement('div');
      meta.className = 'bar-row__meta';

      const label = document.createElement('span');
      label.className = 'bar-row__label';
      label.textContent = getLabel(item);

      const value = document.createElement('span');
      value.className = 'bar-row__value';
      value.textContent = `${item.count} (${item.pct}%)`;

      meta.appendChild(label);
      meta.appendChild(value);

      const track = document.createElement('div');
      track.className = 'bar-row__track';

      const fill = document.createElement('div');
      fill.className = `bar-row__fill ${getFillClass ? getFillClass(item) : ''}`.trim();
      fill.style.width = item.count > 0 ? `${Math.max((item.count / maxCount) * 100, 2)}%` : '0%';
      track.appendChild(fill);

      row.appendChild(meta);
      row.appendChild(track);
      container.appendChild(row);
    });
  }

  function formatNewsletters(m) {
    const list = [];
    if (m.newsletterBuybackAfrica) list.push('#buybackafrica');
    if (m.newsletterAbsyFaber) list.push('A-B-Sy FABER');
    return list.length > 0 ? list.join(', ') : '—';
  }

  function getFilteredMembers() {
    const members = state.overview?.members || [];
    const q = (memberSearchInput?.value || '').trim().toLowerCase();
    const country = memberCountryFilter?.value || 'all';
    const gender = memberGenderFilter?.value || 'all';
    const status = memberStatusFilter?.value || 'all';
    const newsletter = memberNewsletterFilter?.value || 'all';

    return members.filter((m) => {
      if (country !== 'all' && m.country !== country) return false;
      if (gender === 'male' && m.gender !== 'male') return false;
      if (gender === 'female' && m.gender !== 'female') return false;
      if (gender === 'other' && (m.gender === 'male' || m.gender === 'female')) return false;
      if (status === 'verified' && !m.emailVerified) return false;
      if (status === 'pending' && m.emailVerified) return false;
      if (newsletter === 'bba' && !m.newsletterBuybackAfrica) return false;
      if (newsletter === 'absy' && !m.newsletterAbsyFaber) return false;
      if (newsletter === 'both' && !(m.newsletterBuybackAfrica && m.newsletterAbsyFaber)) return false;
      if (q) {
        const hay = [m.memberId, m.fullName, m.email, m.country, m.occupation || '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderMembersTable() {
    if (!memberTableBody) return;
    const filtered = getFilteredMembers();
    if (directoryCountPill) directoryCountPill.textContent = `${filtered.length} Shown`;

    memberTableBody.innerHTML = '';
    if (filtered.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 10;
      td.className = 'table-empty';
      td.textContent = 'No members match the current filter.';
      tr.appendChild(td);
      memberTableBody.appendChild(tr);
      return;
    }

    filtered.forEach((m) => {
      const tr = document.createElement('tr');

      const cells = [
        { text: m.memberId, cls: 'td-mono' },
        { text: m.fullName, cls: 'td-strong' },
        { text: m.email },
        { text: m.country || '—', cls: 'td-strong' },
        { text: m.age !== null && m.age !== undefined ? String(m.age) : '—', title: m.birthday ? `Birthday: ${m.birthday}` : '' },
        { text: formatGender(m.gender) },
        { text: m.occupation || '—' },
        { text: formatNewsletters(m) },
      ];

      cells.forEach((c) => {
        const td = document.createElement('td');
        if (c.cls) td.className = c.cls;
        if (c.title) td.title = c.title;
        td.textContent = c.text;
        tr.appendChild(td);
      });

      const statusTd = document.createElement('td');
      const pill = document.createElement('span');
      pill.className = `status-pill ${m.emailVerified ? 'status-pill--verified' : 'status-pill--pending'}`;
      pill.textContent = m.emailVerified ? 'Confirmed' : 'Pending';
      statusTd.appendChild(pill);
      tr.appendChild(statusTd);

      const dateTd = document.createElement('td');
      dateTd.textContent = formatDate(m.createdAt);
      tr.appendChild(dateTd);

      memberTableBody.appendChild(tr);
    });
  }

  function renderProposalsList() {
    if (!proposalsListEl) return;
    const all = state.overview?.proposals || [];
    const q = (proposalSearchInput?.value || '').trim().toLowerCase();
    const cat = proposalCategoryFilter?.value || 'all';

    const filtered = all.filter((p) => {
      if (cat !== 'all' && p.category !== cat) return false;
      if (q) {
        const hay = [
          p.referenceCode,
          p.title,
          p.region,
          p.sector,
          p.description,
          p.directImpact,
          p.authorName,
          p.authorCountry,
          p.authorOccupation || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (proposalsCountPill) proposalsCountPill.textContent = `${filtered.length} Shown`;
    proposalsListEl.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'submissions-empty';
      const t = document.createElement('p');
      t.className = 'submissions-empty__title';
      t.textContent = all.length === 0 ? 'No proposals submitted yet.' : 'No proposals match this filter.';
      const d = document.createElement('p');
      d.className = 'submissions-empty__text';
      d.textContent = 'Verified members can submit practical, non-political proposals for Africa from their account portal.';
      empty.appendChild(t);
      empty.appendChild(d);
      proposalsListEl.appendChild(empty);
      return;
    }

    filtered.forEach((p) => {
      const card = document.createElement('article');
      card.className = 'proposal-card';

      const top = document.createElement('div');
      top.className = 'proposal-card__top';

      const badges = document.createElement('div');
      badges.className = 'proposal-card__badges';

      const tag = document.createElement('span');
      tag.className = 'proposal-tag';
      tag.textContent = p.categoryLabel || p.category;

      const ref = document.createElement('span');
      ref.className = 'proposal-ref';
      ref.textContent = p.referenceCode;

      badges.appendChild(tag);
      badges.appendChild(ref);

      const date = document.createElement('span');
      date.className = 'proposal-date';
      date.textContent = formatDate(p.createdAt);

      top.appendChild(badges);
      top.appendChild(date);

      const title = document.createElement('h3');
      title.className = 'proposal-card__title';
      title.textContent = p.title;

      const meta = document.createElement('p');
      meta.className = 'proposal-card__meta';
      meta.textContent = `${p.region} · ${p.sector}`;

      const descSec = document.createElement('div');
      descSec.className = 'proposal-card__section';
      const descLbl = document.createElement('span');
      descLbl.className = 'proposal-card__label';
      descLbl.textContent = 'Action Proposed';
      const descTxt = document.createElement('p');
      descTxt.className = 'proposal-card__text';
      descTxt.textContent = p.description;
      descSec.appendChild(descLbl);
      descSec.appendChild(descTxt);

      const impSec = document.createElement('div');
      impSec.className = 'proposal-card__section';
      const impLbl = document.createElement('span');
      impLbl.className = 'proposal-card__label';
      impLbl.textContent = 'Direct Prosperity Impact';
      const impTxt = document.createElement('p');
      impTxt.className = 'proposal-card__text';
      impTxt.textContent = p.directImpact;
      impSec.appendChild(impLbl);
      impSec.appendChild(impTxt);

      const author = document.createElement('p');
      author.className = 'admin-proposal-author';
      const strong = document.createElement('strong');
      strong.textContent = p.authorName;
      author.appendChild(document.createTextNode('Submitted by '));
      author.appendChild(strong);
      const authorDetails = [p.authorMemberId, p.authorCountry, p.authorOccupation, p.authorEmail].filter(Boolean);
      author.appendChild(document.createTextNode(` (${authorDetails.join(' · ')})`));

      card.appendChild(top);
      card.appendChild(title);
      card.appendChild(meta);
      card.appendChild(descSec);
      card.appendChild(impSec);
      card.appendChild(author);

      proposalsListEl.appendChild(card);
    });
  }

  function renderOverview(data) {
    state.overview = data;
    const s = data.summary || {};

    if (kpiTotalMembers) kpiTotalMembers.textContent = String(s.totalMembers ?? 0);
    if (kpiVerifiedSub) {
      kpiVerifiedSub.textContent = `${s.verifiedMembers ?? 0} confirmed · ${s.pendingMembers ?? 0} pending`;
    }
    if (kpiMaleCount) kpiMaleCount.textContent = String(s.maleCount ?? 0);
    if (kpiMalePct) kpiMalePct.textContent = `${s.malePct ?? 0}% of members`;
    if (kpiFemaleCount) kpiFemaleCount.textContent = String(s.femaleCount ?? 0);
    if (kpiFemalePct) kpiFemalePct.textContent = `${s.femalePct ?? 0}% of members`;
    if (kpiCountriesCount) kpiCountriesCount.textContent = String(s.countriesCount ?? 0);
    if (kpiTopCountry) {
      const top = data.byCountry?.[0];
      kpiTopCountry.textContent = top ? `Top: ${top.country} (${top.count})` : 'No members yet';
    }
    if (kpiAvgAge) kpiAvgAge.textContent = s.averageAge !== null && s.averageAge !== undefined ? String(s.averageAge) : '—';
    if (kpiAgeRange) {
      kpiAgeRange.textContent =
        s.medianAge !== null && s.medianAge !== undefined
          ? `Median: ${s.medianAge} · Range: ${s.minAge}–${s.maxAge}`
          : 'No ages recorded yet';
    }
    if (kpiTotalProposals) kpiTotalProposals.textContent = String(s.totalProposals ?? 0);
    if (kpiNewsletterBba) kpiNewsletterBba.textContent = String(s.newsletterBuybackAfricaCount ?? 0);
    if (kpiNewsletterSub) {
      kpiNewsletterSub.textContent = `#buybackafrica · ${s.newsletterAbsyFaberCount ?? 0} A-B-Sy FABER`;
    }
    if (tabProposalsCount) tabProposalsCount.textContent = String(s.totalProposals ?? 0);

    // Gender stacked ratio bar
    if (genderRatioBar) {
      genderRatioBar.innerHTML = '';
      const total = s.totalMembers || 0;
      if (total > 0) {
        const segs = [
          { count: s.maleCount || 0, cls: 'gender-ratio-seg--male' },
          { count: s.femaleCount || 0, cls: 'gender-ratio-seg--female' },
          { count: s.otherGenderCount || 0, cls: 'gender-ratio-seg--other' },
        ];
        segs.forEach((seg) => {
          if (seg.count <= 0) return;
          const div = document.createElement('div');
          div.className = seg.cls;
          div.style.width = `${(seg.count / total) * 100}%`;
          genderRatioBar.appendChild(div);
        });
      }
    }

    renderBarList(
      genderList,
      data.byGender || [],
      (item) => item.label,
      (item) =>
        item.key === 'male'
          ? ''
          : item.key === 'female'
          ? 'bar-row__fill--white'
          : 'bar-row__fill--muted'
    );

    renderBarList(
      ageList,
      (data.byAgeBracket || []).filter((b) => b.bracket !== 'Not specified' || b.count > 0),
      (item) => item.bracket
    );

    renderBarList(countryList, data.byCountry || [], (item) => item.country);
    renderBarList(occupationList, data.byOccupation || [], (item) => item.occupation);

    // Populate Country Filter select
    if (memberCountryFilter) {
      const currentVal = memberCountryFilter.value;
      memberCountryFilter.innerHTML = '';
      const allOpt = document.createElement('option');
      allOpt.value = 'all';
      allOpt.textContent = 'All Countries';
      memberCountryFilter.appendChild(allOpt);
      (data.byCountry || []).forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.country;
        opt.textContent = `${c.country} (${c.count})`;
        memberCountryFilter.appendChild(opt);
      });
      memberCountryFilter.value = Array.from(memberCountryFilter.options).some((o) => o.value === currentVal)
        ? currentVal
        : 'all';
    }

    renderMembersTable();
    renderProposalsList();

    if (lastUpdatedEl) {
      lastUpdatedEl.textContent = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
  }

  async function loadOverview() {
    showAlert(globalAlert, '');
    try {
      const data = await api('/api/admin/overview');
      renderOverview(data);
    } catch (err) {
      if (err.status === 401) {
        setSignedIn(false);
        showAlert(loginAlert, 'Your admin session expired. Please sign in again.', 'info');
      } else {
        showAlert(globalAlert, err.message || 'Unable to load admin overview.', 'error');
      }
    }
  }

  function setSignedIn(signedIn) {
    if (loginView) loginView.hidden = signedIn;
    if (dashboardView) dashboardView.hidden = !signedIn;
    if (refreshBtn) refreshBtn.hidden = !signedIn;
    if (exportBtn) exportBtn.hidden = !signedIn;
    if (logoutBtn) logoutBtn.hidden = !signedIn;
  }

  function csvSafeCell(value) {
    let s = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
  }

  function exportMembersCsv() {
    const members = getFilteredMembers();
    const headers = [
      'Member ID',
      'Full Name',
      'Email',
      'Country',
      'Birthday',
      'Age',
      'Gender',
      'What They Do',
      '#buybackafrica Newsletter',
      'A-B-Sy FABER Consulting Newsletter',
      'Email Status',
      'Proposals',
      'Joined',
    ];
    const lines = [headers.map(csvSafeCell).join(',')];
    members.forEach((m) => {
      lines.push(
        [
          m.memberId,
          m.fullName,
          m.email,
          m.country,
          m.birthday || '',
          m.age ?? '',
          formatGender(m.gender),
          m.occupation || '',
          m.newsletterBuybackAfrica ? 'Yes' : 'No',
          m.newsletterAbsyFaber ? 'Yes' : 'No',
          m.emailVerified ? 'Confirmed' : 'Pending',
          m.proposalCount ?? 0,
          m.createdAt,
        ]
          .map(csvSafeCell)
          .join(',')
      );
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `buybackafrica-members-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // Event listeners
  if (togglePwBtn && passwordInput) {
    togglePwBtn.addEventListener('click', () => {
      const isPw = passwordInput.type === 'password';
      passwordInput.type = isPw ? 'text' : 'password';
      togglePwBtn.textContent = isPw ? 'Hide' : 'Show';
      togglePwBtn.setAttribute('aria-label', isPw ? 'Hide password' : 'Show password');
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      showAlert(loginAlert, '');
      const password = passwordInput ? passwordInput.value : '';
      if (!password) {
        showAlert(loginAlert, 'Please enter the admin password.', 'error');
        return;
      }

      const orig = loginBtn.textContent;
      loginBtn.disabled = true;
      loginBtn.textContent = 'Signing In...';

      try {
        await api('/api/admin/login', {
          method: 'POST',
          body: JSON.stringify({ password }),
        });
        loginForm.reset();
        setSignedIn(true);
        await loadOverview();
      } catch (err) {
        showAlert(loginAlert, err.message || 'Invalid admin password.', 'error');
      } finally {
        loginBtn.disabled = false;
        loginBtn.textContent = orig;
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await api('/api/admin/logout', { method: 'POST' });
      } catch (_) {}
      state.overview = null;
      setSignedIn(false);
      showAlert(loginAlert, 'You have signed out of the Admin Dashboard.', 'info');
    });
  }

  if (refreshBtn) refreshBtn.addEventListener('click', loadOverview);
  if (exportBtn) exportBtn.addEventListener('click', exportMembersCsv);

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-admin-tab');
      tabButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      Object.entries(tabPanels).forEach(([key, panel]) => {
        if (panel) panel.hidden = key !== target;
      });
    });
  });

  [memberSearchInput, memberCountryFilter, memberGenderFilter, memberStatusFilter, memberNewsletterFilter].forEach((el) => {
    if (el) {
      el.addEventListener('input', renderMembersTable);
      el.addEventListener('change', renderMembersTable);
    }
  });

  [proposalSearchInput, proposalCategoryFilter].forEach((el) => {
    if (el) {
      el.addEventListener('input', renderProposalsList);
      el.addEventListener('change', renderProposalsList);
    }
  });

  // Boot check
  (async function bootAdmin() {
    try {
      const me = await api('/api/admin/me');
      if (me && me.authenticated) {
        setSignedIn(true);
        await loadOverview();
        return;
      }
    } catch (_) {}
    setSignedIn(false);
  })();
})();
