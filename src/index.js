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
  verifyPassword,
} from './lib/crypto.js';
import { getEmailDeliveryStatus, sendVerificationEmail } from './lib/email.js';
import {
  PROPOSAL_CATEGORIES,
  PROPOSAL_SECTORS,
  checkNonPoliticalPolicy,
} from './lib/policy.js';

const SESSION_COOKIE_NAME = 'bba_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const VERIFICATION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const RESEND_COOLDOWN_MS = 1000 * 45; // 45 seconds
const MAX_JSON_BYTES = 32 * 1024; // 32 KB
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
    `SELECT a.id, a.member_id, a.full_name, a.email, a.country, a.agrees_africa_must_be_defended,
            a.email_verified, a.email_verified_at, a.created_at, s.id AS session_id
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

async function issueEmailVerification(request, env, account) {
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

  const origin = getRequestOrigin(request, env);
  const verificationUrl = `${origin}/?verify=${encodeURIComponent(rawToken)}#join`;

  const delivery = await sendVerificationEmail(env, {
    email: account.email,
    fullName: account.full_name,
    memberId: account.member_id,
    verificationUrl,
    verificationCode: rawCode,
  });

  return {
    delivery,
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

async function handleRegister(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, parsed.status);

  const body = parsed.data;
  const fullName = String(body.fullName || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const country = String(body.country || '').trim();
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
    return jsonResponse({ ok: false, field: 'country', error: 'Please select your country or region.' }, 400);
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
    `SELECT id, member_id, full_name, email, country, agrees_africa_must_be_defended, email_verified, created_at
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
  let account;

  if (existing) {
    await env.DB.prepare(
      `UPDATE accounts
       SET full_name = ?, password_hash = ?, country = ?, agrees_africa_must_be_defended = 1, updated_at = ?
       WHERE id = ?`
    )
      .bind(fullName, passwordHash, country, nowIso, existing.id)
      .run();

    account = {
      ...existing,
      full_name: fullName,
      country,
      agrees_africa_must_be_defended: 1,
    };
  } else {
    const accountId = crypto.randomUUID();
    const memberId = generatePrefixedCode('BBA', 6);

    await env.DB.prepare(
      `INSERT INTO accounts (
         id, member_id, full_name, email, password_hash, country,
         is_african_descent, agrees_africa_must_be_defended, email_verified, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 0, 1, 0, ?, ?)`
    )
      .bind(
        accountId,
        memberId,
        fullName,
        email,
        passwordHash,
        country,
        nowIso,
        nowIso
      )
      .run();

    account = {
      id: accountId,
      member_id: memberId,
      full_name: fullName,
      email,
      country,
      agrees_africa_must_be_defended: 1,
      email_verified: 0,
      email_verified_at: null,
      created_at: nowIso,
    };
  }

  const verification = await issueEmailVerification(request, env, account);

  console.log(
    JSON.stringify({
      event: 'account_registered_pending_verification',
      memberId: account.member_id,
      country: account.country,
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
              a.id, a.member_id, a.full_name, a.email, a.country, a.agrees_africa_must_be_defended,
              a.email_verified, a.email_verified_at, a.created_at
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
              a.id, a.member_id, a.full_name, a.email, a.country, a.agrees_africa_must_be_defended,
              a.email_verified, a.email_verified_at, a.created_at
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

  const account = await env.DB.prepare(
    `SELECT id, member_id, full_name, email, country, agrees_africa_must_be_defended, email_verified
     FROM accounts WHERE email = ? LIMIT 1`
  )
    .bind(email)
    .first();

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

  const verification = await issueEmailVerification(request, env, account);

  return jsonResponse({
    ok: true,
    email: account.email,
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
    `SELECT id, member_id, full_name, email, password_hash, country,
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

async function handleCreateSubmission(request, env) {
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

export default {
  async fetch(request, env) {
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

        if (pathname === '/api/auth/register' && request.method === 'POST') {
          return await handleRegister(request, env);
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
        if (pathname === '/api/submissions' && request.method === 'GET') {
          return await handleListSubmissions(request, env);
        }
        if (pathname === '/api/submissions' && request.method === 'POST') {
          return await handleCreateSubmission(request, env);
        }

        const deleteMatch = pathname.match(/^\/api\/submissions\/([a-f0-9-]{36})$/i);
        if (deleteMatch && request.method === 'DELETE') {
          return await handleDeleteSubmission(request, env, deleteMatch[1]);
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

    // Serve static assets for all non-API requests
    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};
