/**
 * #buybackafrica — Cloudflare Worker API & Static Assets Router
 * =============================================================
 * Serves static landing page assets via env.ASSETS and provides
 * full-stack D1-backed member accounts with mandatory email confirmation
 * and strictly non-political African prosperity proposal submissions.
 */

import {
  generatePrefixedCode,
  generateSecureToken,
  generateSixDigitCode,
  hashPassword,
  sha256Hex,
  timingSafeEqualStrings,
  verifyPassword,
} from './lib/crypto.js';
import {
  getEmailDeliveryStatus,
  sendAdminRegistrationNotification,
  sendAdminSubmissionNotification,
  sendVerificationEmail,
} from './lib/email.js';
import {
  PROPOSAL_CATEGORIES,
  PROPOSAL_SECTORS,
  checkNonPoliticalPolicy,
} from './lib/policy.js';
import {
  detectRequestLanguage,
  extractPathLanguage,
  loadLocaleDict,
  localizeHtmlResponse,
  normalizeLanguage,
} from './lib/i18n.js';

const SESSION_COOKIE_NAME = 'bba_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const ADMIN_COOKIE_NAME = 'bba_admin_session';
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const VERIFICATION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const RESEND_COOLDOWN_MS = 1000 * 45; // 45 seconds
const MAX_JSON_BYTES = 32 * 1024; // 32 KB
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ALLOWED_GENDERS = new Set(['male', 'female', 'prefer_not_to_say']);

const BIRTHDAY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function calculateAgeFromBirthday(birthday, referenceDate = new Date()) {
  const match = BIRTHDAY_REGEX.exec(String(birthday || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  let age = referenceDate.getUTCFullYear() - year;
  const refMonth = referenceDate.getUTCMonth() + 1;
  const refDay = referenceDate.getUTCDate();
  if (refMonth < month || (refMonth === month && refDay < day)) {
    age -= 1;
  }
  return age;
}

export function normalizeBirthdayToIso(value, lang = 'en') {
  const raw = String(value || '').trim();
  if (!raw) return null;

  const isoMatch = BIRTHDAY_REGEX.exec(raw);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return null;
  }

  // Dot-separated dates are unambiguously DD.MM.YYYY (e.g., German)
  const dotMatch = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(raw);
  if (dotMatch) {
    const day = Number(dotMatch[1]);
    const month = Number(dotMatch[2]);
    const year = Number(dotMatch[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return null;
  }

  // Slash-separated dates follow the active language (en = MM/DD/YYYY; fr/sw/it/de = DD/MM/YYYY)
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    const isMonthFirst = normalizeLanguage(lang) === 'en';
    const month = isMonthFirst ? first : second;
    const day = isMonthFirst ? second : first;
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return null;
  }

  return null;
}

export function parseBirthday(value, referenceDate = new Date(), lang = 'en') {
  if (value === undefined || value === null || String(value).trim() === '') {
    return { birthday: null, age: null, valid: false };
  }
  const iso = normalizeBirthdayToIso(value, lang);
  if (!iso) {
    return { birthday: String(value).trim(), age: Number.NaN, valid: false };
  }
  const age = calculateAgeFromBirthday(iso, referenceDate);
  if (age === null || !Number.isInteger(age) || age < 13 || age > 120) {
    return { birthday: iso, age: Number.NaN, valid: false };
  }
  return { birthday: iso, age, valid: true };
}

function resolveAccountAge(row, referenceDate = new Date()) {
  if (row && row.birthday) {
    const computed = calculateAgeFromBirthday(row.birthday, referenceDate);
    if (computed !== null && Number.isInteger(computed) && computed >= 0 && computed <= 150) {
      return computed;
    }
  }
  if (row && row.age !== undefined && row.age !== null && row.age !== '') {
    const n = Number(row.age);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function normalizeGender(value) {
  const g = String(value || '').trim().toLowerCase();
  if (!g) return '';
  return ALLOWED_GENDERS.has(g) ? g : null;
}

function buildAdminCookie(rawToken, isSecure, maxAge = ADMIN_SESSION_TTL_SECONDS) {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${rawToken}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      ...extraHeaders,
    },
  });
}

function getRequestOrigin(request, env) {
  try {
    const reqUrl = new URL(request.url);
    if (reqUrl.hostname === 'localhost' || reqUrl.hostname === '127.0.0.1') {
      return reqUrl.origin;
    }
    if (env?.APP_ORIGIN) {
      return String(env.APP_ORIGIN).replace(/\/+$/, '');
    }
    return reqUrl.origin;
  } catch {
    return (env?.APP_ORIGIN || 'https://buybackafrica.buildandprotect.workers.dev').replace(/\/+$/, '');
  }
}

function isHttpsRequest(request) {
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return true;
  }
}

function buildSessionCookie(rawToken, isSecure, maxAge = SESSION_TTL_SECONDS) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${rawToken}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function parseCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  if (!header) return null;
  const pairs = header.split(';');
  for (const part of pairs) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      return part.slice(eqIndex + 1).trim();
    }
  }
  return null;
}

async function readJsonBody(request) {
  const contentLength = Number(request.headers.get('Content-Length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BYTES) {
    return { error: 'Request payload is too large.', status: 413 };
  }

  let text;
  try {
    text = await request.text();
  } catch {
    return { error: 'Unable to read request body.', status: 400 };
  }

  if (text.length > MAX_JSON_BYTES) {
    return { error: 'Request payload is too large.', status: 413 };
  }

  if (!text.trim()) {
    return { data: {} };
  }

  try {
    const data = JSON.parse(text);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      return { error: 'Expected a JSON object.', status: 400 };
    }
    return { data };
  } catch {
    return { error: 'Invalid JSON request body.', status: 400 };
  }
}

function serializeAccount(row) {
  if (!row) return null;
  return {
    id: row.id,
    memberId: row.member_id,
    fullName: row.full_name,
    email: row.email,
    country: row.country,
    birthday: row.birthday || null,
    age: resolveAccountAge(row),
    gender: row.gender || null,
    occupation: row.occupation || null,
    newsletterBuybackAfrica: Boolean(row.newsletter_buybackafrica),
    newsletterAbsyFaber: Boolean(row.newsletter_absyfaber),
    agreesAfricaMustBeDefended: Boolean(row.agrees_africa_must_be_defended ?? 1),
    emailVerified: Boolean(row.email_verified),
    emailVerifiedAt: row.email_verified_at || null,
    createdAt: row.created_at,
  };
}

function serializeSubmission(row) {
  const meta = PROPOSAL_CATEGORIES[row.category] || { label: row.category };
  return {
    id: row.id,
    referenceCode: row.reference_code,
    category: row.category,
    categoryLabel: meta.label,
    title: row.title,
    region: row.region,
    sector: row.sector,
    description: row.description,
    directImpact: row.direct_impact,
    status: row.status,
    createdAt: row.created_at,
  };
}

async function getAuthenticatedAccount(request, env) {
  const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
  if (!rawToken || rawToken.length < 32 || rawToken.length > 128) {
    return null;
  }

  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();

  const row = await env.DB.prepare(
    `SELECT a.id, a.member_id, a.full_name, a.email, a.country, a.birthday, a.age, a.gender, a.occupation,
            a.newsletter_buybackafrica, a.newsletter_absyfaber,
            a.agrees_africa_must_be_defended, a.email_verified, a.email_verified_at,
            a.created_at, s.id AS session_id
     FROM sessions s
     INNER JOIN accounts a ON a.id = s.account_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND a.email_verified = 1
     LIMIT 1`
  )
    .bind(tokenHash, nowIso)
    .first();

  return row || null;
}

async function createSession(env, accountId) {
  const sessionId = crypto.randomUUID();
  const rawToken = generateSecureToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();

  await env.DB.prepare(
    `INSERT INTO sessions (id, account_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(sessionId, accountId, tokenHash, expiresAt, now.toISOString())
    .run();

  return { sessionId, rawToken, expiresAt };
}

function isMissingPreferredLanguageColumn(err) {
  const msg = String(err instanceof Error ? err.message : err || '');
  return /no such column/i.test(msg) && /preferred_language/i.test(msg);
}

async function issueEmailVerification(request, env, account, languageOverride) {
  const verificationId = crypto.randomUUID();
  const rawToken = generateSecureToken(24);
  const rawCode = generateSixDigitCode();
  const [tokenHash, codeHash] = await Promise.all([
    sha256Hex(rawToken),
    sha256Hex(rawCode),
  ]);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + VERIFICATION_TTL_MS).toISOString();

  // Invalidate any earlier pending tokens for this account
  await env.DB.prepare(
    `UPDATE email_verifications
     SET consumed_at = ?
     WHERE account_id = ? AND consumed_at IS NULL`
  )
    .bind(now.toISOString(), account.id)
    .run();

  await env.DB.prepare(
    `INSERT INTO email_verifications (id, account_id, token_hash, code_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(verificationId, account.id, tokenHash, codeHash, expiresAt, now.toISOString())
    .run();

  const emailLanguage =
    normalizeLanguage(languageOverride) ||
    normalizeLanguage(account.preferred_language) ||
    detectRequestLanguage(request) ||
    'en';

  const origin = getRequestOrigin(request, env);
  const langPath = emailLanguage === 'en' ? '/' : `/${emailLanguage}`;
  const verificationUrl = `${origin}${langPath}?verify=${encodeURIComponent(rawToken)}#join`;

  const delivery = await sendVerificationEmail(env, {
    email: account.email,
    fullName: account.full_name,
    memberId: account.member_id,
    verificationUrl,
    verificationCode: rawCode,
    language: emailLanguage,
  });

  return {
    delivery,
    language: emailLanguage,
    expiresAt,
    // Only expose preview verification details when no real email provider secret is configured.
    verificationPreview:
      delivery.mode === 'preview'
        ? {
            code: rawCode,
            url: verificationUrl,
          }
        : undefined,
  };
}

async function handleRegister(request, env, ctx) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, parsed.status);

  const body = parsed.data;
  const fullName = String(body.fullName || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const country = String(body.country || '').trim();
  const preferredLanguage = detectRequestLanguage(request, body.language);
  const parsedBirthday = parseBirthday(body.birthday, new Date(), preferredLanguage);
  const gender = normalizeGender(body.gender);
  const occupation = String(body.occupation || '').trim();
  const newsletterBuybackAfrica = body.newsletterBuybackAfrica === true;
  const newsletterAbsyFaber = body.newsletterAbsyFaber === true;
  const agreesAfricaMustBeDefended = body.agreesAfricaMustBeDefended === true;

  if (fullName.length < 2 || fullName.length > 120) {
    return jsonResponse({ ok: false, field: 'fullName', error: 'Please enter your full name (2–120 characters).' }, 400);
  }
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return jsonResponse({ ok: false, field: 'email', error: 'Please enter a valid email address.' }, 400);
  }
  if (password.length < 8 || password.length > 128) {
    return jsonResponse({ ok: false, field: 'password', error: 'Password must be at least 8 characters long.' }, 400);
  }
  if (country.length < 2 || country.length > 100) {
    return jsonResponse({ ok: false, field: 'country', error: 'Please select your country.' }, 400);
  }
  if (!parsedBirthday.valid) {
    return jsonResponse(
      { ok: false, field: 'birthday', error: 'Please enter a valid birthday (age must be 13–120).' },
      400
    );
  }
  const { birthday, age } = parsedBirthday;
  if (!gender) {
    return jsonResponse({ ok: false, field: 'gender', error: 'Please select male, female, or prefer not to say.' }, 400);
  }
  if (occupation.length < 2 || occupation.length > 120) {
    return jsonResponse({ ok: false, field: 'occupation', error: 'Please share what you do (2–120 characters).' }, 400);
  }
  if (!agreesAfricaMustBeDefended) {
    return jsonResponse(
      {
        ok: false,
        field: 'agreesAfricaMustBeDefended',
        error: 'To open an account, please confirm that you agree that for anyone to be free anywhere, Africa must be defended.',
      },
      400
    );
  }

  const existing = await env.DB.prepare(
    `SELECT id, member_id, full_name, email, country, birthday, age, gender, occupation,
            newsletter_buybackafrica, newsletter_absyfaber,
            agrees_africa_must_be_defended, email_verified, created_at
     FROM accounts WHERE email = ? LIMIT 1`
  )
    .bind(email)
    .first();

  if (existing && existing.email_verified === 1) {
    return jsonResponse(
      {
        ok: false,
        code: 'ACCOUNT_EXISTS',
        field: 'email',
        error: 'An account with this email is already confirmed. Please sign in instead.',
      },
      409
    );
  }

  const passwordHash = await hashPassword(password);
  const nowIso = new Date().toISOString();
  const newsletterBbaInt = newsletterBuybackAfrica ? 1 : 0;
  const newsletterAbsyInt = newsletterAbsyFaber ? 1 : 0;
  let account;

  if (existing) {
    try {
      await env.DB.prepare(
        `UPDATE accounts
         SET full_name = ?, password_hash = ?, country = ?, birthday = ?, age = ?, gender = ?, occupation = ?,
             newsletter_buybackafrica = ?, newsletter_absyfaber = ?,
             preferred_language = ?, agrees_africa_must_be_defended = 1, updated_at = ?
         WHERE id = ?`
      )
        .bind(
          fullName,
          passwordHash,
          country,
          birthday,
          age,
          gender,
          occupation,
          newsletterBbaInt,
          newsletterAbsyInt,
          preferredLanguage,
          nowIso,
          existing.id
        )
        .run();
    } catch (err) {
      if (!isMissingPreferredLanguageColumn(err)) throw err;
      await env.DB.prepare(
        `UPDATE accounts
         SET full_name = ?, password_hash = ?, country = ?, birthday = ?, age = ?, gender = ?, occupation = ?,
             newsletter_buybackafrica = ?, newsletter_absyfaber = ?,
             agrees_africa_must_be_defended = 1, updated_at = ?
         WHERE id = ?`
      )
        .bind(
          fullName,
          passwordHash,
          country,
          birthday,
          age,
          gender,
          occupation,
          newsletterBbaInt,
          newsletterAbsyInt,
          nowIso,
          existing.id
        )
        .run();
    }

    account = {
      ...existing,
      full_name: fullName,
      country,
      birthday,
      age,
      gender,
      occupation,
      newsletter_buybackafrica: newsletterBbaInt,
      newsletter_absyfaber: newsletterAbsyInt,
      preferred_language: preferredLanguage,
      agrees_africa_must_be_defended: 1,
    };
  } else {
    const accountId = crypto.randomUUID();
    const memberId = generatePrefixedCode('BBA', 6);

    try {
      await env.DB.prepare(
        `INSERT INTO accounts (
           id, member_id, full_name, email, password_hash, country, birthday, age, gender, occupation,
           newsletter_buybackafrica, newsletter_absyfaber,
           preferred_language, is_african_descent, agrees_africa_must_be_defended, email_verified, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 0, ?, ?)`
      )
        .bind(
          accountId,
          memberId,
          fullName,
          email,
          passwordHash,
          country,
          birthday,
          age,
          gender,
          occupation,
          newsletterBbaInt,
          newsletterAbsyInt,
          preferredLanguage,
          nowIso,
          nowIso
        )
        .run();
    } catch (err) {
      if (!isMissingPreferredLanguageColumn(err)) throw err;
      await env.DB.prepare(
        `INSERT INTO accounts (
           id, member_id, full_name, email, password_hash, country, birthday, age, gender, occupation,
           newsletter_buybackafrica, newsletter_absyfaber,
           is_african_descent, agrees_africa_must_be_defended, email_verified, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 0, ?, ?)`
      )
        .bind(
          accountId,
          memberId,
          fullName,
          email,
          passwordHash,
          country,
          birthday,
          age,
          gender,
          occupation,
          newsletterBbaInt,
          newsletterAbsyInt,
          nowIso,
          nowIso
        )
        .run();
    }

    account = {
      id: accountId,
      member_id: memberId,
      full_name: fullName,
      email,
      country,
      birthday,
      age,
      gender,
      occupation,
      newsletter_buybackafrica: newsletterBbaInt,
      newsletter_absyfaber: newsletterAbsyInt,
      preferred_language: preferredLanguage,
      agrees_africa_must_be_defended: 1,
      email_verified: 0,
      email_verified_at: null,
      created_at: nowIso,
    };
  }

  const verification = await issueEmailVerification(request, env, account, preferredLanguage);

  const origin = getRequestOrigin(request, env);
  const adminNotificationPromise = sendAdminRegistrationNotification(env, {
    memberId: account.member_id,
    fullName: account.full_name,
    email: account.email,
    country: account.country,
    birthday: account.birthday,
    age: account.age,
    gender: account.gender,
    occupation: account.occupation,
    newsletterBuybackAfrica,
    newsletterAbsyFaber,
    agreesAfricaMustBeDefended: Boolean(account.agrees_africa_must_be_defended),
    createdAt: account.created_at,
    isUpdate: Boolean(existing),
    adminUrl: `${origin}/admin`,
  }).catch((err) => {
    console.error(
      JSON.stringify({
        event: 'admin_registration_notification_failed',
        memberId: account.member_id,
        error: err instanceof Error ? err.message : String(err),
      })
    );
  });

  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(adminNotificationPromise);
  } else {
    await adminNotificationPromise;
  }

  console.log(
    JSON.stringify({
      event: 'account_registered_pending_verification',
      memberId: account.member_id,
      country: account.country,
      language: preferredLanguage,
      deliveryMode: verification.delivery.mode,
    })
  );

  return jsonResponse(
    {
      ok: true,
      requiresEmailConfirmation: true,
      memberId: account.member_id,
      email: account.email,
      fullName: account.full_name,
      country: account.country,
      language: preferredLanguage,
      deliveryMode: verification.delivery.mode,
      deliveryProvider: verification.delivery.provider,
      expiresAt: verification.expiresAt,
      ...(verification.verificationPreview ? { verificationPreview: verification.verificationPreview } : {}),
    },
    201
  );
}

async function handleVerifyEmail(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, parsed.status);

  const body = parsed.data;
  const rawToken = String(body.token || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const rawCode = String(body.code || '').replace(/\s+/g, '').trim();
  const nowIso = new Date().toISOString();

  let record = null;

  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    record = await env.DB.prepare(
      `SELECT v.id AS verification_id, v.account_id, v.expires_at, v.consumed_at,
              a.id, a.member_id, a.full_name, a.email, a.country, a.birthday, a.age, a.gender, a.occupation,
              a.newsletter_buybackafrica, a.newsletter_absyfaber,
              a.agrees_africa_must_be_defended, a.email_verified, a.email_verified_at, a.created_at
       FROM email_verifications v
       INNER JOIN accounts a ON a.id = v.account_id
       WHERE v.token_hash = ?
       LIMIT 1`
    )
      .bind(tokenHash)
      .first();
  } else if (email && rawCode) {
    if (!EMAIL_REGEX.test(email) || !/^\d{6}$/.test(rawCode)) {
      return jsonResponse(
        { ok: false, error: 'Enter your email address and the 6-digit confirmation code.' },
        400
      );
    }
    const codeHash = await sha256Hex(rawCode);
    record = await env.DB.prepare(
      `SELECT v.id AS verification_id, v.account_id, v.expires_at, v.consumed_at,
              a.id, a.member_id, a.full_name, a.email, a.country, a.birthday, a.age, a.gender, a.occupation,
              a.newsletter_buybackafrica, a.newsletter_absyfaber,
              a.agrees_africa_must_be_defended, a.email_verified, a.email_verified_at, a.created_at
       FROM email_verifications v
       INNER JOIN accounts a ON a.id = v.account_id
       WHERE a.email = ? AND v.code_hash = ? AND v.consumed_at IS NULL
       ORDER BY v.created_at DESC
       LIMIT 1`
    )
      .bind(email, codeHash)
      .first();
  } else {
    return jsonResponse(
      { ok: false, error: 'Provide either a confirmation link token or your email and 6-digit code.' },
      400
    );
  }

  if (!record) {
    return jsonResponse(
      { ok: false, code: 'INVALID_VERIFICATION', error: 'Invalid confirmation code or link. Please check and try again, or request a new one.' },
      400
    );
  }

  if (record.consumed_at) {
    if (record.email_verified === 1) {
      return jsonResponse(
        { ok: false, code: 'ALREADY_VERIFIED', error: 'This email address is already confirmed. Please sign in to your account.' },
        409
      );
    }
    return jsonResponse(
      { ok: false, code: 'TOKEN_REPLACED', error: 'This confirmation code has already been used or replaced. Request a fresh code.' },
      400
    );
  }

  if (record.expires_at <= nowIso) {
    return jsonResponse(
      { ok: false, code: 'TOKEN_EXPIRED', error: 'This confirmation code has expired. Please request a new confirmation email.' },
      400
    );
  }

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE email_verifications SET consumed_at = ? WHERE id = ?`
    ).bind(nowIso, record.verification_id),
    env.DB.prepare(
      `UPDATE accounts SET email_verified = 1, email_verified_at = ?, updated_at = ? WHERE id = ?`
    ).bind(nowIso, nowIso, record.account_id),
  ]);

  const session = await createSession(env, record.account_id);
  const cookieHeader = buildSessionCookie(session.rawToken, isHttpsRequest(request));

  const verifiedAccount = serializeAccount({
    ...record,
    email_verified: 1,
    email_verified_at: nowIso,
  });

  console.log(
    JSON.stringify({
      event: 'account_email_confirmed',
      memberId: verifiedAccount.memberId,
    })
  );

  return jsonResponse(
    {
      ok: true,
      message: 'Your email address is confirmed. Welcome to #buybackafrica.',
      account: verifiedAccount,
    },
    200,
    { 'Set-Cookie': cookieHeader }
  );
}

async function handleResendVerification(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, parsed.status);

  const email = String(parsed.data.email || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    return jsonResponse({ ok: false, error: 'Please enter a valid email address.' }, 400);
  }

  let account;
  try {
    account = await env.DB.prepare(
      `SELECT id, member_id, full_name, email, country, preferred_language,
              agrees_africa_must_be_defended, email_verified
       FROM accounts WHERE email = ? LIMIT 1`
    )
      .bind(email)
      .first();
  } catch (err) {
    if (!isMissingPreferredLanguageColumn(err)) throw err;
    account = await env.DB.prepare(
      `SELECT id, member_id, full_name, email, country,
              agrees_africa_must_be_defended, email_verified
       FROM accounts WHERE email = ? LIMIT 1`
    )
      .bind(email)
      .first();
  }

  if (!account) {
    return jsonResponse(
      {
        ok: true,
        message: 'If an unconfirmed account exists for that email, a fresh confirmation message has been sent.',
      },
      200
    );
  }

  if (account.email_verified === 1) {
    return jsonResponse(
      {
        ok: false,
        code: 'ALREADY_VERIFIED',
        error: 'This email address is already confirmed. You can sign in now.',
      },
      409
    );
  }

  const latest = await env.DB.prepare(
    `SELECT created_at FROM email_verifications
     WHERE account_id = ?
     ORDER BY created_at DESC LIMIT 1`
  )
    .bind(account.id)
    .first();

  if (latest?.created_at) {
    const elapsedMs = Date.now() - Date.parse(latest.created_at);
    if (elapsedMs >= 0 && elapsedMs < RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      return jsonResponse(
        {
          ok: false,
          code: 'RATE_LIMITED',
          retryAfterSeconds: waitSeconds,
          error: `Please wait ${waitSeconds} seconds before requesting another confirmation email.`,
        },
        429
      );
    }
  }

  const explicitLang = normalizeLanguage(parsed.data.language);
  const resendLanguage = explicitLang || normalizeLanguage(account.preferred_language) || detectRequestLanguage(request);
  const verification = await issueEmailVerification(request, env, account, resendLanguage);

  return jsonResponse({
    ok: true,
    email: account.email,
    language: verification.language,
    deliveryMode: verification.delivery.mode,
    deliveryProvider: verification.delivery.provider,
    expiresAt: verification.expiresAt,
    message: 'A new confirmation link and 6-digit code have been issued.',
    ...(verification.verificationPreview ? { verificationPreview: verification.verificationPreview } : {}),
  });
}

async function handleLogin(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, parsed.status);

  const email = String(parsed.data.email || '').trim().toLowerCase();
  const password = String(parsed.data.password || '');

  if (!EMAIL_REGEX.test(email) || !password) {
    return jsonResponse({ ok: false, error: 'Please enter both your email address and password.' }, 400);
  }

  const account = await env.DB.prepare(
    `SELECT id, member_id, full_name, email, password_hash, country, birthday, age, gender, occupation,
            newsletter_buybackafrica, newsletter_absyfaber,
            agrees_africa_must_be_defended, email_verified, email_verified_at, created_at
     FROM accounts WHERE email = ? LIMIT 1`
  )
    .bind(email)
    .first();

  if (!account) {
    return jsonResponse({ ok: false, error: 'Invalid email address or password.' }, 401);
  }

  const validPassword = await verifyPassword(password, account.password_hash);
  if (!validPassword) {
    return jsonResponse({ ok: false, error: 'Invalid email address or password.' }, 401);
  }

  if (account.email_verified !== 1) {
    return jsonResponse(
      {
        ok: false,
        code: 'EMAIL_NOT_VERIFIED',
        email: account.email,
        error: 'You must confirm your email address before signing in. Check your inbox for your confirmation link or 6-digit code.',
      },
      403
    );
  }

  const session = await createSession(env, account.id);
  const cookieHeader = buildSessionCookie(session.rawToken, isHttpsRequest(request));

  console.log(
    JSON.stringify({
      event: 'account_signed_in',
      memberId: account.member_id,
    })
  );

  return jsonResponse(
    {
      ok: true,
      account: serializeAccount(account),
    },
    200,
    { 'Set-Cookie': cookieHeader }
  );
}

async function handleLogout(request, env) {
  const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
  }

  return jsonResponse(
    { ok: true },
    200,
    { 'Set-Cookie': buildSessionCookie('', isHttpsRequest(request), 0) }
  );
}

async function handleGetMe(request, env) {
  const account = await getAuthenticatedAccount(request, env);
  if (!account) {
    return jsonResponse({ ok: true, authenticated: false, account: null });
  }
  return jsonResponse({
    ok: true,
    authenticated: true,
    account: serializeAccount(account),
  });
}

async function handleListSubmissions(request, env) {
  const account = await getAuthenticatedAccount(request, env);
  if (!account) {
    return jsonResponse(
      { ok: false, code: 'UNAUTHORIZED', error: 'Sign in with a confirmed email account to view your submissions.' },
      401
    );
  }

  const { results } = await env.DB.prepare(
    `SELECT id, reference_code, category, title, region, sector, description, direct_impact, status, created_at
     FROM prosperity_submissions
     WHERE account_id = ?
     ORDER BY created_at DESC
     LIMIT 100`
  )
    .bind(account.id)
    .all();

  const submissions = (results || []).map(serializeSubmission);
  const countsByCategory = { improve: 0, implement: 0, build: 0, do: 0 };
  for (const item of submissions) {
    if (Object.prototype.hasOwnProperty.call(countsByCategory, item.category)) {
      countsByCategory[item.category] += 1;
    }
  }

  return jsonResponse({
    ok: true,
    submissions,
    countsByCategory,
    total: submissions.length,
  });
}

async function handleCreateSubmission(request, env, ctx) {
  const account = await getAuthenticatedAccount(request, env);
  if (!account) {
    return jsonResponse(
      { ok: false, code: 'UNAUTHORIZED', error: 'Sign in with a confirmed email account to submit a prosperity proposal.' },
      401
    );
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, parsed.status);

  const body = parsed.data;
  const category = String(body.category || '').trim().toLowerCase();
  const title = String(body.title || '').trim();
  const region = String(body.region || '').trim();
  const sector = String(body.sector || '').trim();
  const description = String(body.description || '').trim();
  const directImpact = String(body.directImpact || '').trim();
  const nonPoliticalConfirmed = body.nonPoliticalConfirmed === true;

  if (!Object.prototype.hasOwnProperty.call(PROPOSAL_CATEGORIES, category)) {
    return jsonResponse(
      { ok: false, field: 'category', error: 'Choose what type of proposal you are submitting (improve, implement, build, or do).' },
      400
    );
  }

  if (title.length < 5 || title.length > 140) {
    return jsonResponse(
      { ok: false, field: 'title', error: 'Enter a clear proposal title (5–140 characters).' },
      400
    );
  }

  if (region.length < 2 || region.length > 100) {
    return jsonResponse(
      { ok: false, field: 'region', error: 'Select the African country or region this applies to.' },
      400
    );
  }

  if (!PROPOSAL_SECTORS.includes(sector)) {
    return jsonResponse(
      { ok: false, field: 'sector', error: 'Select a valid focus area / sector.' },
      400
    );
  }

  if (description.length < 25 || description.length > 2500) {
    return jsonResponse(
      { ok: false, field: 'description', error: 'Describe your practical proposal in detail (25–2,500 characters).' },
      400
    );
  }

  if (directImpact.length < 15 || directImpact.length > 1500) {
    return jsonResponse(
      { ok: false, field: 'directImpact', error: 'Explain how this brings prosperity directly to the people (15–1,500 characters).' },
      400
    );
  }

  if (!nonPoliticalConfirmed) {
    return jsonResponse(
      { ok: false, field: 'nonPoliticalConfirmed', error: 'You must confirm that your submission contains no political topics.' },
      400
    );
  }

  // Authoritative server-side non-political screening
  const policyCheck = checkNonPoliticalPolicy({
    title,
    description,
    directImpact,
    sector,
    region,
  });

  if (!policyCheck.allowed) {
    console.log(
      JSON.stringify({
        event: 'proposal_blocked_non_political_policy',
        memberId: account.member_id,
        categories: policyCheck.matchedCategories,
      })
    );
    return jsonResponse(
      {
        ok: false,
        code: 'POLITICAL_CONTENT_BLOCKED',
        error: policyCheck.reason,
        matchedCategories: policyCheck.matchedCategories,
      },
      422
    );
  }

  const submissionId = crypto.randomUUID();
  const referenceCode = generatePrefixedCode('PRO', 6);
  const createdAt = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO prosperity_submissions (
       id, reference_code, account_id, category, title, region, sector,
       description, direct_impact, non_political_confirmed, status, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'received', ?)`
  )
    .bind(
      submissionId,
      referenceCode,
      account.id,
      category,
      title,
      region,
      sector,
      description,
      directImpact,
      createdAt
    )
    .run();

  const submission = serializeSubmission({
    id: submissionId,
    reference_code: referenceCode,
    category,
    title,
    region,
    sector,
    description,
    direct_impact: directImpact,
    status: 'received',
    created_at: createdAt,
  });

  const origin = getRequestOrigin(request, env);
  const adminNotificationPromise = sendAdminSubmissionNotification(env, {
    referenceCode: submission.referenceCode,
    categoryLabel: submission.categoryLabel,
    title: submission.title,
    region: submission.region,
    sector: submission.sector,
    description: submission.description,
    directImpact: submission.directImpact,
    createdAt: submission.createdAt,
    authorName: account.full_name,
    authorEmail: account.email,
    authorMemberId: account.member_id,
    authorCountry: account.country,
    authorOccupation: account.occupation,
    adminUrl: `${origin}/admin`,
  }).catch((err) => {
    console.error(
      JSON.stringify({
        event: 'admin_submission_notification_failed',
        referenceCode: submission.referenceCode,
        memberId: account.member_id,
        error: err instanceof Error ? err.message : String(err),
      })
    );
  });

  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(adminNotificationPromise);
  } else {
    await adminNotificationPromise;
  }

  console.log(
    JSON.stringify({
      event: 'prosperity_proposal_submitted',
      memberId: account.member_id,
      referenceCode,
      category,
      region,
      sector,
    })
  );

  return jsonResponse({ ok: true, submission }, 201);
}

async function handleDeleteSubmission(request, env, submissionId) {
  const account = await getAuthenticatedAccount(request, env);
  if (!account) {
    return jsonResponse(
      { ok: false, code: 'UNAUTHORIZED', error: 'Sign in with a confirmed email account first.' },
      401
    );
  }

  const result = await env.DB.prepare(
    `DELETE FROM prosperity_submissions WHERE id = ? AND account_id = ?`
  )
    .bind(submissionId, account.id)
    .run();

  const changes = result?.meta?.changes ?? 0;
  if (changes === 0) {
    return jsonResponse({ ok: false, error: 'Submission not found.' }, 404);
  }

  return jsonResponse({ ok: true, deletedId: submissionId });
}

async function handleUpdateProfile(request, env) {
  const account = await getAuthenticatedAccount(request, env);
  if (!account) {
    return jsonResponse(
      { ok: false, code: 'UNAUTHORIZED', error: 'Sign in with a confirmed email account first.' },
      401
    );
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, parsed.status);

  const body = parsed.data;
  const country = String(body.country ?? account.country ?? '').trim();
  const requestLang = detectRequestLanguage(request, body.language);
  const parsedBirthday = parseBirthday(body.birthday, new Date(), requestLang);
  const gender = normalizeGender(body.gender);
  const occupation = String(body.occupation || '').trim();
  const newsletterBuybackAfrica =
    body.newsletterBuybackAfrica !== undefined
      ? body.newsletterBuybackAfrica === true
      : Boolean(account.newsletter_buybackafrica);
  const newsletterAbsyFaber =
    body.newsletterAbsyFaber !== undefined
      ? body.newsletterAbsyFaber === true
      : Boolean(account.newsletter_absyfaber);

  if (country.length < 2 || country.length > 100) {
    return jsonResponse({ ok: false, field: 'country', error: 'Please select your country.' }, 400);
  }
  if (!parsedBirthday.valid) {
    return jsonResponse(
      { ok: false, field: 'birthday', error: 'Please enter a valid birthday (age must be 13–120).' },
      400
    );
  }
  const { birthday, age } = parsedBirthday;
  if (!gender) {
    return jsonResponse({ ok: false, field: 'gender', error: 'Please select male, female, or prefer not to say.' }, 400);
  }
  if (occupation.length < 2 || occupation.length > 120) {
    return jsonResponse({ ok: false, field: 'occupation', error: 'Please share what you do (2–120 characters).' }, 400);
  }

  const nowIso = new Date().toISOString();
  const newsletterBbaInt = newsletterBuybackAfrica ? 1 : 0;
  const newsletterAbsyInt = newsletterAbsyFaber ? 1 : 0;

  await env.DB.prepare(
    `UPDATE accounts
     SET country = ?, birthday = ?, age = ?, gender = ?, occupation = ?,
         newsletter_buybackafrica = ?, newsletter_absyfaber = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(country, birthday, age, gender, occupation, newsletterBbaInt, newsletterAbsyInt, nowIso, account.id)
    .run();

  const updated = serializeAccount({
    ...account,
    country,
    birthday,
    age,
    gender,
    occupation,
    newsletter_buybackafrica: newsletterBbaInt,
    newsletter_absyfaber: newsletterAbsyInt,
  });

  return jsonResponse({
    ok: true,
    message: 'Your member profile has been updated.',
    account: updated,
  });
}

async function isAdminAuthenticated(request, env) {
  const rawToken = parseCookie(request, ADMIN_COOKIE_NAME);
  if (!rawToken || rawToken.length < 32 || rawToken.length > 128) {
    return false;
  }
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const row = await env.DB.prepare(
    `SELECT id FROM admin_sessions WHERE token_hash = ? AND expires_at > ? LIMIT 1`
  )
    .bind(tokenHash, nowIso)
    .first();
  return Boolean(row);
}

async function handleAdminLogin(request, env) {
  const expectedPassword = String(env?.ADMIN_PASSWORD || '');
  if (!expectedPassword) {
    return jsonResponse(
      {
        ok: false,
        code: 'ADMIN_NOT_CONFIGURED',
        error: 'Admin access is not configured yet. Set the ADMIN_PASSWORD Worker secret in Cloudflare.',
      },
      503
    );
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, parsed.status);

  const provided = String(parsed.data.password || '');
  if (!provided) {
    return jsonResponse({ ok: false, error: 'Please enter the admin password.' }, 400);
  }

  const matches = await timingSafeEqualStrings(provided, expectedPassword);
  if (!matches) {
    return jsonResponse({ ok: false, error: 'Invalid admin password.' }, 401);
  }

  const sessionId = crypto.randomUUID();
  const rawToken = generateSecureToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ADMIN_SESSION_TTL_SECONDS * 1000).toISOString();

  await env.DB.prepare(
    `INSERT INTO admin_sessions (id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)`
  )
    .bind(sessionId, tokenHash, expiresAt, now.toISOString())
    .run();

  console.log(JSON.stringify({ event: 'admin_signed_in' }));

  return jsonResponse(
    { ok: true, authenticated: true },
    200,
    { 'Set-Cookie': buildAdminCookie(rawToken, isHttpsRequest(request)) }
  );
}

async function handleAdminLogout(request, env) {
  const rawToken = parseCookie(request, ADMIN_COOKIE_NAME);
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    await env.DB.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?`).bind(tokenHash).run();
  }
  return jsonResponse(
    { ok: true, authenticated: false },
    200,
    { 'Set-Cookie': buildAdminCookie('', isHttpsRequest(request), 0) }
  );
}

async function handleAdminMe(request, env) {
  const authenticated = await isAdminAuthenticated(request, env);
  return jsonResponse({ ok: true, authenticated });
}

function getAgeBracket(age) {
  if (age === null || age === undefined || Number.isNaN(Number(age))) return 'Not specified';
  const n = Number(age);
  if (n < 18) return 'Under 18';
  if (n <= 24) return '18–24';
  if (n <= 34) return '25–34';
  if (n <= 44) return '35–44';
  if (n <= 54) return '45–54';
  if (n <= 64) return '55–64';
  return '65+';
}

function pctOf(count, total) {
  if (!total) return 0;
  return Math.round((count / total) * 1000) / 10;
}

async function handleAdminOverview(request, env) {
  const authenticated = await isAdminAuthenticated(request, env);
  if (!authenticated) {
    return jsonResponse({ ok: false, code: 'UNAUTHORIZED', error: 'Admin sign-in required.' }, 401);
  }

  const [accountsRes, proposalsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT a.id, a.member_id, a.full_name, a.email, a.country, a.birthday, a.age, a.gender, a.occupation,
              a.newsletter_buybackafrica, a.newsletter_absyfaber,
              a.email_verified, a.email_verified_at, a.created_at,
              COUNT(p.id) AS proposal_count
       FROM accounts a
       LEFT JOIN prosperity_submissions p ON p.account_id = a.id
       GROUP BY a.id
       ORDER BY a.created_at DESC`
    ).all(),
    env.DB.prepare(
      `SELECT p.id, p.reference_code, p.category, p.title, p.region, p.sector,
              p.description, p.direct_impact, p.status, p.created_at,
              a.full_name AS author_name, a.email AS author_email,
              a.country AS author_country, a.occupation AS author_occupation,
              a.member_id AS author_member_id
       FROM prosperity_submissions p
       INNER JOIN accounts a ON a.id = p.account_id
       ORDER BY p.created_at DESC
       LIMIT 250`
    ).all(),
  ]);

  const rows = accountsRes?.results || [];
  const proposalRows = proposalsRes?.results || [];
  const totalMembers = rows.length;

  let verifiedMembers = 0;
  let maleCount = 0;
  let femaleCount = 0;
  let otherGenderCount = 0;
  let newsletterBuybackAfricaCount = 0;
  let newsletterAbsyFaberCount = 0;
  const ages = [];
  const countryMap = new Map();
  const occupationMap = new Map();
  const bracketOrder = ['Under 18', '18–24', '25–34', '35–44', '45–54', '55–64', '65+', 'Not specified'];
  const bracketMap = new Map(bracketOrder.map((b) => [b, 0]));

  for (const row of rows) {
    if (row.email_verified === 1) verifiedMembers += 1;
    if (row.newsletter_buybackafrica) newsletterBuybackAfricaCount += 1;
    if (row.newsletter_absyfaber) newsletterAbsyFaberCount += 1;

    const g = String(row.gender || '').toLowerCase();
    if (g === 'male') maleCount += 1;
    else if (g === 'female') femaleCount += 1;
    else otherGenderCount += 1;

    const ageVal = resolveAccountAge(row);
    if (ageVal !== null && Number.isFinite(ageVal)) {
      ages.push(ageVal);
    }
    const bracket = getAgeBracket(ageVal);
    bracketMap.set(bracket, (bracketMap.get(bracket) || 0) + 1);

    const country = String(row.country || 'Not specified').trim() || 'Not specified';
    countryMap.set(country, (countryMap.get(country) || 0) + 1);

    const rawOcc = String(row.occupation || '').trim();
    if (rawOcc) {
      const key = rawOcc.toLowerCase();
      const entry = occupationMap.get(key) || { label: rawOcc, count: 0 };
      entry.count += 1;
      occupationMap.set(key, entry);
    } else {
      const entry = occupationMap.get('__unspecified__') || { label: 'Not specified', count: 0 };
      entry.count += 1;
      occupationMap.set('__unspecified__', entry);
    }
  }

  ages.sort((a, b) => a - b);
  const averageAge = ages.length > 0 ? Math.round((ages.reduce((s, v) => s + v, 0) / ages.length) * 10) / 10 : null;
  const medianAge =
    ages.length > 0
      ? ages.length % 2 === 1
        ? ages[Math.floor(ages.length / 2)]
        : Math.round(((ages[ages.length / 2 - 1] + ages[ages.length / 2]) / 2) * 10) / 10
      : null;

  const byCountry = Array.from(countryMap.entries())
    .map(([country, count]) => ({ country, count, pct: pctOf(count, totalMembers) }))
    .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country));

  const byOccupation = Array.from(occupationMap.values())
    .map(({ label, count }) => ({ occupation: label, count, pct: pctOf(count, totalMembers) }))
    .sort((a, b) => b.count - a.count || a.occupation.localeCompare(b.occupation));

  const byAgeBracket = bracketOrder.map((bracket) => {
    const count = bracketMap.get(bracket) || 0;
    return { bracket, count, pct: pctOf(count, totalMembers) };
  });

  const byGender = [
    { key: 'male', label: 'Male', count: maleCount, pct: pctOf(maleCount, totalMembers) },
    { key: 'female', label: 'Female', count: femaleCount, pct: pctOf(femaleCount, totalMembers) },
    { key: 'other', label: 'Prefer not to say / Unspecified', count: otherGenderCount, pct: pctOf(otherGenderCount, totalMembers) },
  ];

  const members = rows.map((row) => ({
    id: row.id,
    memberId: row.member_id,
    fullName: row.full_name,
    email: row.email,
    country: row.country,
    birthday: row.birthday || null,
    age: resolveAccountAge(row),
    gender: row.gender || null,
    occupation: row.occupation || null,
    newsletterBuybackAfrica: Boolean(row.newsletter_buybackafrica),
    newsletterAbsyFaber: Boolean(row.newsletter_absyfaber),
    emailVerified: Boolean(row.email_verified),
    proposalCount: Number(row.proposal_count || 0),
    createdAt: row.created_at,
  }));

  const proposals = proposalRows.map((p) => {
    const meta = PROPOSAL_CATEGORIES[p.category] || { label: p.category };
    return {
      id: p.id,
      referenceCode: p.reference_code,
      category: p.category,
      categoryLabel: meta.label,
      title: p.title,
      region: p.region,
      sector: p.sector,
      description: p.description,
      directImpact: p.direct_impact,
      status: p.status,
      createdAt: p.created_at,
      authorName: p.author_name,
      authorEmail: p.author_email,
      authorCountry: p.author_country,
      authorOccupation: p.author_occupation || null,
      authorMemberId: p.author_member_id,
    };
  });

  return jsonResponse({
    ok: true,
    summary: {
      totalMembers,
      verifiedMembers,
      pendingMembers: totalMembers - verifiedMembers,
      maleCount,
      malePct: pctOf(maleCount, totalMembers),
      femaleCount,
      femalePct: pctOf(femaleCount, totalMembers),
      otherGenderCount,
      countriesCount: byCountry.filter((c) => c.country !== 'Not specified').length,
      averageAge,
      medianAge,
      minAge: ages.length > 0 ? ages[0] : null,
      maxAge: ages.length > 0 ? ages[ages.length - 1] : null,
      newsletterBuybackAfricaCount,
      newsletterBuybackAfricaPct: pctOf(newsletterBuybackAfricaCount, totalMembers),
      newsletterAbsyFaberCount,
      newsletterAbsyFaberPct: pctOf(newsletterAbsyFaberCount, totalMembers),
      totalProposals: proposals.length,
    },
    byCountry,
    byAgeBracket,
    byGender,
    byOccupation,
    members,
    proposals,
  });
}

const verifiedProfileSchemaDbs = new WeakSet();

async function ensureProfileSchema(env) {
  if (!env?.DB || verifiedProfileSchemaDbs.has(env.DB)) return;
  try {
    const { results } = await env.DB.prepare(`PRAGMA table_info(accounts)`).all();
    const existing = new Set((results || []).map((col) => String(col.name || '').toLowerCase()));
    const missing = [
      ['birthday', 'ALTER TABLE accounts ADD COLUMN birthday TEXT'],
      ['newsletter_buybackafrica', 'ALTER TABLE accounts ADD COLUMN newsletter_buybackafrica INTEGER NOT NULL DEFAULT 0'],
      ['newsletter_absyfaber', 'ALTER TABLE accounts ADD COLUMN newsletter_absyfaber INTEGER NOT NULL DEFAULT 0'],
    ].filter(([colName]) => !existing.has(colName));

    for (const [, sql] of missing) {
      try {
        await env.DB.prepare(sql).run();
      } catch (err) {
        const msg = String(err instanceof Error ? err.message : err || '');
        if (!/duplicate column name/i.test(msg)) throw err;
      }
    }
    verifiedProfileSchemaDbs.add(env.DB);
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'profile_schema_check_failed',
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      try {
        if (pathname === '/api/health' && request.method === 'GET') {
          const emailStatus = getEmailDeliveryStatus(env);
          return jsonResponse({
            ok: true,
            emailDeliveryConfigured: emailStatus.configured,
            emailProvider: emailStatus.provider,
            emailBindingAttached: emailStatus.bindingAttached,
            emailFromConfigured: emailStatus.fromConfigured,
          });
        }

        await ensureProfileSchema(env);

        if (pathname === '/api/auth/register' && request.method === 'POST') {
          return await handleRegister(request, env, ctx);
        }
        if (pathname === '/api/auth/verify-email' && request.method === 'POST') {
          return await handleVerifyEmail(request, env);
        }
        if (pathname === '/api/auth/resend-verification' && request.method === 'POST') {
          return await handleResendVerification(request, env);
        }
        if (pathname === '/api/auth/login' && request.method === 'POST') {
          return await handleLogin(request, env);
        }
        if (pathname === '/api/auth/logout' && request.method === 'POST') {
          return await handleLogout(request, env);
        }
        if (pathname === '/api/auth/me' && request.method === 'GET') {
          return await handleGetMe(request, env);
        }
        if (pathname === '/api/account/profile' && request.method === 'PATCH') {
          return await handleUpdateProfile(request, env);
        }
        if (pathname === '/api/submissions' && request.method === 'GET') {
          return await handleListSubmissions(request, env);
        }
        if (pathname === '/api/submissions' && request.method === 'POST') {
          return await handleCreateSubmission(request, env, ctx);
        }

        const deleteMatch = pathname.match(/^\/api\/submissions\/([a-f0-9-]{36})$/i);
        if (deleteMatch && request.method === 'DELETE') {
          return await handleDeleteSubmission(request, env, deleteMatch[1]);
        }

        // Admin API endpoints
        if (pathname === '/api/admin/login' && request.method === 'POST') {
          return await handleAdminLogin(request, env);
        }
        if (pathname === '/api/admin/logout' && request.method === 'POST') {
          return await handleAdminLogout(request, env);
        }
        if (pathname === '/api/admin/me' && request.method === 'GET') {
          return await handleAdminMe(request, env);
        }
        if (pathname === '/api/admin/overview' && request.method === 'GET') {
          return await handleAdminOverview(request, env);
        }

        return jsonResponse({ ok: false, error: 'API route not found.' }, 404);
      } catch (error) {
        if (error && error.isEmailDeliveryError) {
          return jsonResponse(
            {
              ok: false,
              code: error.code || 'EMAIL_DELIVERY_FAILED',
              error: error.message,
            },
            502
          );
        }
        console.error(
          JSON.stringify({
            event: 'api_unhandled_error',
            method: request.method,
            path: pathname,
            error: error instanceof Error ? error.message : String(error),
          })
        );
        return jsonResponse(
          { ok: false, error: 'An unexpected server error occurred. Please try again.' },
          500
        );
      }
    }

    // Edge-localized landing page routes (/fr, /sw, /de, /it or /?lang=<lang>)
    // Admin (/admin) and English (/) without ?lang= pass directly through to static assets.
    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      if (request.method === 'GET' || request.method === 'HEAD') {
        const pathLang = extractPathLanguage(pathname);
        const queryLang = pathname === '/' ? normalizeLanguage(url.searchParams.get('lang')) : null;
        const targetLang = pathLang || (queryLang && queryLang !== 'en' ? queryLang : null);

        if (targetLang) {
          const indexUrl = new URL('/', request.url);
          const assetRes = await env.ASSETS.fetch(
            new Request(indexUrl.toString(), {
              method: 'GET',
              headers: { Accept: 'text/html' },
            })
          );
          if (assetRes.ok) {
            const dict = await loadLocaleDict(env, request.url, targetLang);
            if (dict) {
              const origin = getRequestOrigin(request, env);
              const localizedRes = await localizeHtmlResponse(assetRes, dict, targetLang, origin);
              if (request.method === 'HEAD') {
                return new Response(null, {
                  status: localizedRes.status,
                  statusText: localizedRes.statusText,
                  headers: localizedRes.headers,
                });
              }
              return localizedRes;
            }
          }
          return assetRes;
        }
      }

      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};
