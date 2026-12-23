/**
 * #buybackafrica — Member Account, Email Confirmation & Prosperity Proposal Client
 * ================================================================================
 * Connects the #buybackafrica UI to the Cloudflare Worker + D1 backend API.
 * Enforces mandatory email confirmation and strictly non-political proposals.
 */

(function () {
  'use strict';

  const PROPOSAL_CATEGORIES = {
    improve: {
      key: 'improve',
      label: 'Should Be Improved',
      shortLabel: 'Improve',
      prompt: 'What currently exists in Africa that should be improved',
    },
    implement: {
      key: 'implement',
      label: 'Better Implemented',
      shortLabel: 'Implement',
      prompt: 'What could be better implemented in Africa',
    },
    build: {
      key: 'build',
      label: 'Should Be Built',
      shortLabel: 'Build',
      prompt: 'What should be built in Africa',
    },
    do: {
      key: 'do',
      label: 'Should Be Done',
      shortLabel: 'Do',
      prompt: 'What should be done in Africa to bring prosperity directly to the people',
    },
  };

  const PROPOSAL_SECTORS = [
    'Agriculture & Local Refining',
    'Gold & Responsible Resource Ownership',
    'Local Energy & Fuel Independence (e.g. CNSL / Solar)',
    'Clean Water & Community Sanitation',
    'Manufacturing & Local Industry',
    'Practical Education, Trades & Apprenticeships',
    'Healthcare & Community Clinics',
    'Transport, Roads & Logistics',
    'Local Markets, Trade & Cooperatives',
    'Technology, Connectivity & Digital Tools',
    'Waste Management & Recycling',
    'Housing & Community Infrastructure',
    'Other Practical Prosperity Initiative',
  ];

  // Client-side mirror of server-side non-political policy (server always enforces authoritatively)
  const POLITICAL_RULE_GROUPS = [
    {
      category: 'Political Topics & Partisanship',
      patterns: [
        /\bpolitic(?:s|al|ally|ian|ians|ized|izing|isation|ization)\b/i,
        /\bgeopolitic(?:s|al|ally)\b/i,
        /\bpartisan(?:ship)?\b/i,
        /\bbipartisan\b/i,
        /\bpolitical\s+part(?:y|ies)\b/i,
        /\b(?:ruling|opposition|coalition|nationalist|populist|marxist|socialist|communist|fascist|conservative|liberal|neoliberal)\s+(?:part(?:y|ies)|movement|agenda|faction|bloc|wing)\b/i,
        /\b(?:left[\s-]?wing|right[\s-]?wing|far[\s-]?left|far[\s-]?right)\b/i,
        /\b(?:socialism|communism|marxism|fascism|authoritarianism|dictatorship|totalitarianism)\b/i,
        /\b(?:politique|politiques|parti\s+politique|política|partido\s+político|politik|politische|partei|partito\s+politico|siasa|chama\s+cha\s+siasa|vyama\s+vya\s+siasa)\b/i,
      ],
    },
    {
      category: 'Elections, Voting & Campaigns',
      patterns: [
        /\belection(?:s|eering)?\b/i,
        /\belectoral\b/i,
        /\b(?:vote|voting|voter|voters|ballot|ballots)\s+(?:for|out|against|in|box|boxes|campaign|reform|registration|rigging|fraud)\b/i,
        /\b(?:vote\s+him|vote\s+her|vote\s+them|cast\s+(?:a|your)\s+ballot|rigged\s+election)\b/i,
        /\breferendum(?:s)?\b/i,
        /\bpolling\s+(?:station|unit|booth)s?\b/i,
        /\b(?:presidential|parliamentary|senatorial|gubernatorial|mayoral|general|primary)\s+(?:race|campaign|candidate|debate|poll|vote)s?\b/i,
        /\brun\s+for\s+(?:office|president|parliament|senate|governor|mayor)\b/i,
        /\b(?:élection|élections|scrutin|eleição|eleições|wahl|wahlen|wahlkampf|elezioni|elezione|voto\s+politico|uchaguzi|kupiga\s+kura|kampeni\s+za\s+uchaguzi)\b/i,
      ],
    },
    {
      category: 'Politicians, Parties & State Office',
      patterns: [
        /\b(?:president|presidency|presidential|prime\s+minister|head\s+of\s+state|chancellor|vice\s+president)\b/i,
        /\b(?:parliament|parliamentary|parliamentarian|senate|senator|senators|congress|congressman|congresswoman|lawmaker|lawmakers|legislator|legislators|legislature|national\s+assembly)\b/i,
        /\b(?:cabinet\s+minister|foreign\s+minister|finance\s+minister|minister\s+of|ministry\s+of|governor|governorship|mayor|mayoral)\b/i,
        /\b(?:government\s+(?:reform|corruption|officials|policy|policies|collapse|failure|change|overthrow|shutdown|funding|subsidy|intervention|should|must)|the\s+government|our\s+government|african\s+governments)\b/i,
        /\b(?:state\s+house|house\s+of\s+representatives|members?\s+of\s+parliament)\b/i,
        /\b(?:président|gouvernement|parlement|ministre|député|sénateur|governo|parlamento|ministro|senatore|deputato|politici|regierung|bundestag|serikali|bunge|mbunge|wabunge|waziri|mawaziri|mwanasiasa|wanasiasa|rais\s+wa)\b/i,
        /\b(?:ZANU[\s-]?PF|PASTEF|FRELIMO|SWAPO|MPLA|RENAMO|UDPS|RPF|NRM|ANC\s+party|EFF\s+party|APC\s+party|PDP\s+party|NDC\s+party|NPP\s+party|ODM\s+party|UDA\s+party)\b/i,
      ],
    },
    {
      category: 'Regime Change, Coups, Protests & Lobbying',
      patterns: [
        /\b(?:coup|coups|coup\s+d['’]?\s*[eé]tat|military\s+junta|junta|military\s+takeover|military\s+rule)\b/i,
        /\b(?:regime\s+change|topple\s+the\s+regime|overthrow\s+(?:the|our)|impeach(?:ment)?)\b/i,
        /\b(?:political\s+protest|street\s+protest|protest(?:s|ing|ers)?\s+against|demonstration(?:s)?\s+against|riot(?:s|ing)?|insurrection|rebellion|uprising)\b/i,
        /\b(?:lobby(?:ing|ist|ists)?|legislation|pass\s+a\s+law|change\s+the\s+law|amend\s+the\s+constitution|constitutional\s+(?:reform|amendment|crisis))\b/i,
        /\b(?:economic\s+sanctions|diplomatic\s+(?:ties|relations|pressure)|foreign\s+policy|treaty\s+negotiation|united\s+nations\s+resolution|african\s+union\s+summit)\b/i,
        /\b(?:manifestation\s+politique|coup\s+d['’]état|colpo\s+di\s+stato|protesta\s+politica|mapinduzi\s+ya\s+serikali|maandamano\s+ya\s+kisiasa)\b/i,
      ],
    },
  ];

  function checkNonPoliticalPolicy(fields) {
    const combined = [
      fields?.title || '',
      fields?.description || '',
      fields?.directImpact || '',
      fields?.sector || '',
    ].join('\n');

    const matchedCategories = [];
    for (const group of POLITICAL_RULE_GROUPS) {
      if (group.patterns.some((regex) => regex.test(combined))) {
        matchedCategories.push(group.category);
      }
    }

    if (matchedCategories.length > 0) {
      return {
        allowed: false,
        matchedCategories,
        reason:
          'Political topics are not allowed on #buybackafrica. Please remove political references (politics, elections, politicians, parties, governments, or lobbying) and focus strictly on practical building, enterprise, skills, or infrastructure that brings prosperity directly to the people.',
      };
    }

    return { allowed: true, matchedCategories: [], reason: null };
  }

  function getActiveLanguage() {
    if (window.BuyBackAfricaI18n && typeof window.BuyBackAfricaI18n.getLang === 'function') {
      return window.BuyBackAfricaI18n.getLang();
    }
    return (document.documentElement.lang || 'en').slice(0, 2).toLowerCase() || 'en';
  }

  async function apiRequest(path, options = {}) {
    const response = await fetch(path, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-BBA-Lang': getActiveLanguage(),
        ...(options.headers || {}),
      },
      ...options,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      const error = new Error(data.error || 'Request failed. Please try again.');
      error.status = response.status;
      error.code = data.code || null;
      error.field = data.field || null;
      error.email = data.email || null;
      error.matchedCategories = data.matchedCategories || [];
      error.retryAfterSeconds = data.retryAfterSeconds || null;
      throw error;
    }

    return data;
  }

  async function createAccount(formData) {
    return apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: String(formData.fullName || '').trim(),
        email: String(formData.email || '').trim().toLowerCase(),
        password: String(formData.password || ''),
        country: String(formData.country || '').trim(),
        birthday: String(formData.birthday || '').trim(),
        gender: String(formData.gender || '').trim().toLowerCase(),
        occupation: String(formData.occupation || '').trim(),
        newsletterBuybackAfrica: Boolean(formData.newsletterBuybackAfrica),
        newsletterAbsyFaber: Boolean(formData.newsletterAbsyFaber),
        agreesAfricaMustBeDefended: Boolean(formData.agreesAfricaMustBeDefended),
        language: formData.language || getActiveLanguage(),
      }),
    });
  }

  async function updateProfile(payload) {
    return apiRequest('/api/account/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        country: String(payload.country || '').trim(),
        birthday: String(payload.birthday || '').trim(),
        gender: String(payload.gender || '').trim().toLowerCase(),
        occupation: String(payload.occupation || '').trim(),
        newsletterBuybackAfrica: Boolean(payload.newsletterBuybackAfrica),
        newsletterAbsyFaber: Boolean(payload.newsletterAbsyFaber),
      }),
    });
  }

  async function verifyEmail(payload) {
    return apiRequest('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async function resendVerification(email, language) {
    return apiRequest('/api/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({
        email: String(email || '').trim().toLowerCase(),
        language: language || getActiveLanguage(),
      }),
    });
  }

  async function signIn({ email, password }) {
    return apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: String(email || '').trim().toLowerCase(),
        password: String(password || ''),
      }),
    });
  }

  async function signOut() {
    return apiRequest('/api/auth/logout', { method: 'POST' });
  }

  async function getSession() {
    return apiRequest('/api/auth/me', { method: 'GET' });
  }

  async function listSubmissions() {
    return apiRequest('/api/submissions', { method: 'GET' });
  }

  async function createSubmission(payload) {
    return apiRequest('/api/submissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async function deleteSubmission(id) {
    return apiRequest(`/api/submissions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  window.BuyBackAfricaAccount = {
    PROPOSAL_CATEGORIES,
    PROPOSAL_SECTORS,
    checkNonPoliticalPolicy,
    createAccount,
    updateProfile,
    verifyEmail,
    resendVerification,
    signIn,
    signOut,
    getSession,
    listSubmissions,
    createSubmission,
    deleteSubmission,
  };
})();
