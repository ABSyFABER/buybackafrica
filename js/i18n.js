/**
 * #buybackafrica — Lightweight Zero-Dependency i18n Runtime
 * =========================================================
 * Supports English (en), French (fr), Swahili (sw), German (de), and Italian (it).
 * - Pairs with Cloudflare Workers HTMLRewriter edge localization on /fr, /sw, /de, /it.
 * - Lazy-loads only the active language JSON (~5 KB compressed); 0 KB fetched for English on /.
 * - Uses native Intl.DisplayNames for ~200 country labels (0 bytes of country translation data).
 */

(function () {
  'use strict';

  const SUPPORTED_LANGS = ['en', 'fr', 'sw', 'de', 'it'];
  const STORAGE_KEY = 'bba_lang';
  const COOKIE_NAME = 'bba_lang';

  const REGION_KEY_MAP = {
    'Pan-African (All of Africa)': 'portal.regionPanAfrican',
    'West Africa': 'portal.regionWest',
    'East Africa': 'portal.regionEast',
    'Central Africa': 'portal.regionCentral',
    'Southern Africa': 'portal.regionSouthern',
    'North Africa': 'portal.regionNorth',
    'Other / Global': 'auth.countryOther',
  };

  const SECTOR_KEY_MAP = {
    'Agriculture & Local Refining': 'portal.sector0',
    'Gold & Responsible Resource Ownership': 'portal.sector1',
    'Local Energy & Fuel Independence (e.g. CNSL / Solar)': 'portal.sector2',
    'Clean Water & Community Sanitation': 'portal.sector3',
    'Manufacturing & Local Industry': 'portal.sector4',
    'Practical Education, Trades & Apprenticeships': 'portal.sector5',
    'Healthcare & Community Clinics': 'portal.sector6',
    'Transport, Roads & Logistics': 'portal.sector7',
    'Local Markets, Trade & Cooperatives': 'portal.sector8',
    'Technology, Connectivity & Digital Tools': 'portal.sector9',
    'Waste Management & Recycling': 'portal.sector10',
    'Housing & Community Infrastructure': 'portal.sector11',
    'Other Practical Prosperity Initiative': 'portal.sector12',
  };

  const CATEGORY_KEY_MAP = {
    improve: 'portal.catImproveTitle',
    implement: 'portal.catImplementTitle',
    build: 'portal.catBuildTitle',
    do: 'portal.catDoTitle',
  };

  const POLICY_CATEGORY_KEY_MAP = {
    'Political Topics & Partisanship': 'msg.policyCatTopics',
    'Elections, Voting & Campaigns': 'msg.policyCatElections',
    'Politicians, Parties & State Office': 'msg.policyCatOfficials',
    'Regime Change, Coups, Protests & Lobbying': 'msg.policyCatProtests',
  };

  const dictCache = Object.create(null);
  const displayNamesCache = Object.create(null);
  const countryToIso = Object.create(null);
  const listeners = new Set();

  let currentLang = 'en';
  let initialized = false;

  function normalizeLang(value) {
    const raw = String(value || '').trim().toLowerCase();
    if (!raw) return null;
    const base = raw.split(/[-_]/)[0];
    return SUPPORTED_LANGS.includes(base) ? base : null;
  }

  function getPathLang() {
    const match = window.location.pathname.match(/^\/(fr|sw|de|it)(?:\/|$)/i);
    return match ? match[1].toLowerCase() : null;
  }

  function getStoredLang() {
    try {
      return normalizeLang(window.localStorage.getItem(STORAGE_KEY));
    } catch (_) {
      return null;
    }
  }

  function persistLang(lang) {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch (_) {
      // Ignore storage errors in restricted browsing modes
    }
    try {
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${COOKIE_NAME}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    } catch (_) {
      // Ignore cookie errors
    }
  }

  function detectBrowserLang() {
    const prefs = Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language || 'en'];
    for (const pref of prefs) {
      const match = normalizeLang(pref);
      if (match) return match;
    }
    return 'en';
  }

  function indexCountryIsoCodes() {
    document.querySelectorAll('option[data-iso]').forEach((opt) => {
      const val = opt.getAttribute('value');
      const iso = opt.getAttribute('data-iso');
      if (val && iso && !countryToIso[val]) {
        countryToIso[val] = iso;
      }
    });
  }

  function getRegionDisplayNames(lang) {
    if (displayNamesCache[lang] !== undefined) {
      return displayNamesCache[lang];
    }
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
        displayNamesCache[lang] = new Intl.DisplayNames([lang], { type: 'region' });
      } else {
        displayNamesCache[lang] = null;
      }
    } catch (_) {
      displayNamesCache[lang] = null;
    }
    return displayNamesCache[lang];
  }

  function lookupKey(dict, key) {
    if (!dict || !key) return undefined;
    const parts = key.split('.');
    let cur = dict;
    for (let i = 0; i < parts.length; i++) {
      if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, parts[i])) {
        cur = cur[parts[i]];
      } else {
        return undefined;
      }
    }
    return typeof cur === 'string' ? cur : undefined;
  }

  function interpolate(str, params) {
    if (!params || typeof str !== 'string') return str;
    return str.replace(/\{(\w+)\}/g, (match, name) =>
      Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
    );
  }

  async function loadDict(lang) {
    if (dictCache[lang]) return dictCache[lang];
    const res = await fetch(`/i18n/${lang}.json`, { credentials: 'same-origin' });
    if (!res.ok) {
      throw new Error(`Failed to load /i18n/${lang}.json (${res.status})`);
    }
    const json = await res.json();
    dictCache[lang] = json;
    return json;
  }

  function t(key, params, fallback) {
    const active = dictCache[currentLang];
    let val = lookupKey(active, key);
    if (val === undefined && dictCache.en) {
      val = lookupKey(dictCache.en, key);
    }
    if (val === undefined) {
      val = fallback !== undefined ? fallback : key;
    }
    return interpolate(val, params);
  }

  function updateLanguageControls(lang) {
    const codeEl = document.getElementById('lang-switcher-code');
    if (codeEl) {
      codeEl.textContent = lang.toUpperCase();
    }
    document.querySelectorAll('[data-lang-option]').forEach((el) => {
      const isMatch = el.getAttribute('data-lang-option') === lang;
      el.classList.toggle('is-active', isMatch);
      if (isMatch) {
        el.setAttribute('aria-current', 'true');
      } else {
        el.removeAttribute('aria-current');
      }
    });
  }

  function translateCountryOptions(lang) {
    const dn = getRegionDisplayNames(lang);
    if (!dn) return;
    document.querySelectorAll('option[data-iso]').forEach((opt) => {
      const iso = opt.getAttribute('data-iso');
      if (!iso) return;
      try {
        const localized = dn.of(iso);
        if (localized && localized !== iso) {
          opt.textContent = localized;
        }
      } catch (_) {
        // Keep existing label on unsupported code
      }
    });
  }

  function updateKofiButton() {
    const kofiBtn = document.querySelector('.social-kofi a.kofi-button');
    if (!kofiBtn) return;
    const title = t('footer.kofiTitle', null, 'Support #buybackafrica');
    const label = t('footer.kofiLabel', null, 'DONATE');
    kofiBtn.setAttribute('title', title);
    kofiBtn.setAttribute('aria-label', title);
    const span = kofiBtn.querySelector('.kofitext');
    if (span) {
      for (const node of Array.from(span.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim()) {
          node.nodeValue = label;
          break;
        }
      }
    }
  }

  function applyDomTranslations(lang, dict) {
    document.documentElement.lang = lang;

    const title = lookupKey(dict, 'meta.title');
    if (title) document.title = title;

    const desc = lookupKey(dict, 'meta.description');
    if (desc) {
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) metaDesc.setAttribute('content', desc);
    }

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      const val = lookupKey(dict, key);
      if (val !== undefined) el.textContent = val;
    });

    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const key = el.getAttribute('data-i18n-html');
      const val = lookupKey(dict, key);
      if (val !== undefined) el.innerHTML = val;
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      const val = lookupKey(dict, key);
      if (val !== undefined) el.setAttribute('placeholder', val);
    });

    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria');
      const val = lookupKey(dict, key);
      if (val !== undefined) el.setAttribute('aria-label', val);
    });

    document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
      const key = el.getAttribute('data-i18n-alt');
      const val = lookupKey(dict, key);
      if (val !== undefined) el.setAttribute('alt', val);
    });

    document.querySelectorAll('[data-i18n-label]').forEach((el) => {
      const key = el.getAttribute('data-i18n-label');
      const val = lookupKey(dict, key);
      if (val !== undefined) el.setAttribute('label', val);
    });

    document.querySelectorAll('[data-i18n-donut]').forEach((el) => {
      const key = el.getAttribute('data-i18n-donut');
      const val = lookupKey(dict, key);
      if (val !== undefined) el.setAttribute('data-label', val);
    });

    // Keep the currently selected donut center label synchronized
    const activeLegend = document.querySelector('.legend-item.is-active');
    const centerLabel = document.getElementById('donut-center-label');
    if (activeLegend && centerLabel) {
      const activeKey = activeLegend.getAttribute('data-target');
      const activeSeg = document.querySelector(`.donut-segment[data-key="${activeKey}"]`);
      if (activeSeg) {
        centerLabel.textContent = activeSeg.getAttribute('data-label') || centerLabel.textContent;
      }
    }

    translateCountryOptions(lang);
    updateKofiButton();
    updateLanguageControls(lang);
  }

  function syncUrlPath(lang) {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    try {
      const url = new URL(window.location.href);
      // Only rewrite root or /<lang> landing paths (never /admin or other routes)
      if (/^\/(?:(?:fr|sw|de|it)\/?)?$/i.test(url.pathname)) {
        url.pathname = lang === 'en' ? '/' : `/${lang}`;
        url.searchParams.delete('lang');
        window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
      }
    } catch (_) {
      // Ignore history API errors
    }
  }

  function notifyChange(lang) {
    listeners.forEach((fn) => {
      try {
        fn(lang);
      } catch (_) {
        // Isolate subscriber errors
      }
    });
    try {
      window.dispatchEvent(new CustomEvent('bba:langchange', { detail: { lang } }));
    } catch (_) {
      // Ignore event errors
    }
  }

  async function setLang(nextLang, options = {}) {
    const lang = normalizeLang(nextLang) || 'en';
    const { updateUrl = true, persist = true, applyDom = true } = options;

    if (persist) {
      persistLang(lang);
    }

    const htmlLang = normalizeLang(document.documentElement.lang) || 'en';
    const needsDict = lang !== 'en' || htmlLang !== 'en' || Boolean(dictCache.en);

    if (needsDict) {
      try {
        const dict = await loadDict(lang);
        currentLang = lang;
        if (applyDom) {
          applyDomTranslations(lang, dict);
        } else {
          updateKofiButton();
          updateLanguageControls(lang);
        }
      } catch (err) {
        console.error('[i18n]', err);
        return currentLang;
      }
    } else {
      currentLang = 'en';
      updateLanguageControls('en');
    }

    if (updateUrl) {
      syncUrlPath(lang);
    }

    notifyChange(lang);
    return lang;
  }

  function formatRegion(canonicalValue) {
    if (!canonicalValue) return '';
    if (REGION_KEY_MAP[canonicalValue]) {
      return t(REGION_KEY_MAP[canonicalValue], null, canonicalValue);
    }
    const iso = countryToIso[canonicalValue];
    if (iso) {
      const dn = getRegionDisplayNames(currentLang);
      if (dn) {
        try {
          const localized = dn.of(iso);
          if (localized && localized !== iso) return localized;
        } catch (_) {
          // Fall through
        }
      }
    }
    return canonicalValue;
  }

  function formatSector(canonicalValue) {
    if (!canonicalValue) return '';
    const key = SECTOR_KEY_MAP[canonicalValue];
    return key ? t(key, null, canonicalValue) : canonicalValue;
  }

  function formatCategory(categoryKey, fallbackLabel) {
    const key = CATEGORY_KEY_MAP[categoryKey];
    return key ? t(key, null, fallbackLabel || categoryKey) : (fallbackLabel || categoryKey || '');
  }

  function formatPolicyCategories(categories) {
    if (!Array.isArray(categories)) return '';
    return categories
      .map((cat) => {
        const key = POLICY_CATEGORY_KEY_MAP[cat];
        return key ? t(key, null, cat) : cat;
      })
      .join(', ');
  }

  function translateError(err, fallbackKey, fallbackText) {
    if (err && err.code) {
      const codeKey = `msg.errCode_${err.code}`;
      const params = err.retryAfterSeconds ? { seconds: err.retryAfterSeconds } : null;
      const translated = lookupKey(dictCache[currentLang], codeKey)
        || (currentLang === 'en' ? undefined : lookupKey(dictCache.en, codeKey));
      if (translated) {
        return interpolate(translated, params);
      }
    }
    if (currentLang === 'en' && err && err.message) {
      return err.message;
    }
    if (fallbackKey) {
      return t(fallbackKey, null, (err && err.message) || fallbackText || 'Request failed. Please try again.');
    }
    return (err && err.message) || fallbackText || t('msg.errGenericRequest', null, 'Request failed. Please try again.');
  }

  function formatNumber(num) {
    try {
      return new Intl.NumberFormat(currentLang).format(num);
    } catch (_) {
      return String(num);
    }
  }

  function formatDate(isoString) {
    try {
      return new Intl.DateTimeFormat(currentLang, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(isoString));
    } catch (_) {
      return '';
    }
  }

  function wireLanguageSwitcherUi() {
    const switcher = document.getElementById('lang-switcher');
    const btn = document.getElementById('lang-switcher-btn');
    const menu = document.getElementById('lang-switcher-menu');

    function setMenuOpen(open) {
      if (!btn || !menu) return;
      btn.setAttribute('aria-expanded', String(open));
      menu.hidden = !open;
    }

    if (btn && menu) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = btn.getAttribute('aria-expanded') === 'true';
        setMenuOpen(!isOpen);
      });

      document.addEventListener('click', (e) => {
        if (switcher && !switcher.contains(e.target)) {
          setMenuOpen(false);
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !menu.hidden) {
          setMenuOpen(false);
          btn.focus();
        }
      });
    }

    document.querySelectorAll('[data-lang-option]').forEach((link) => {
      link.addEventListener('click', (e) => {
        const targetLang = normalizeLang(link.getAttribute('data-lang-option'));
        if (!targetLang) return;
        // Let middle-click / Cmd+click open in new tab normally
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        setMenuOpen(false);
        setLang(targetLang, { updateUrl: true, persist: true, applyDom: true });
      });
    });
  }

  function init() {
    if (initialized) return;
    initialized = true;

    indexCountryIsoCodes();
    wireLanguageSwitcherUi();

    const htmlLang = normalizeLang(document.documentElement.lang) || 'en';
    const pathLang = getPathLang();
    const params = new URLSearchParams(window.location.search);
    const queryLang = normalizeLang(params.get('lang'));
    const storedLang = getStoredLang();

    // Priority: explicit URL path (/fr) or ?lang= -> edge-rendered htmlLang -> saved preference -> browser language
    let targetLang = pathLang || queryLang || (htmlLang !== 'en' ? htmlLang : null) || storedLang;
    if (!targetLang) {
      targetLang = detectBrowserLang();
    }

    currentLang = htmlLang;
    updateLanguageControls(targetLang);

    const alreadyEdgeRendered = targetLang === htmlLang;
    if (targetLang !== 'en') {
      // Load dictionary so dynamic JS messages are localized; only rewrite DOM if not already edge-rendered
      setLang(targetLang, {
        updateUrl: Boolean(queryLang),
        persist: Boolean(pathLang || queryLang || storedLang),
        applyDom: !alreadyEdgeRendered,
      });
    } else if (htmlLang !== 'en') {
      setLang('en', { updateUrl: false, persist: false, applyDom: true });
    }
  }

  window.BuyBackAfricaI18n = {
    SUPPORTED_LANGS,
    getLang: () => currentLang,
    setLang,
    t,
    translateError,
    formatRegion,
    formatSector,
    formatCategory,
    formatPolicyCategories,
    formatNumber,
    formatDate,
    onChange(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
