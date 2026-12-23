import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import worker, { calculateAgeFromBirthday, normalizeBirthdayToIso, parseBirthday } from '../src/index.js';
import { checkNonPoliticalPolicy } from '../src/lib/policy.js';

function birthdayForAge(targetAge, now = new Date()) {
  const year = now.getUTCFullYear() - targetAge;
  return `${year}-01-01`;
}

/**
 * Minimal D1-compatible adapter backed by Node 22's built-in SQLite engine.
 */
function createTestD1() {
  const db = new DatabaseSync(':memory:');
  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'migrations/0001_init.sql'),
    'utf8'
  );
  db.exec(migrationSql);

  function wrapStatement(sql, bound = []) {
    return {
      bind(...params) {
        return wrapStatement(sql, params);
      },
      async first() {
        const stmt = db.prepare(sql);
        const row = stmt.get(...bound);
        return row === undefined ? null : row;
      },
      async all() {
        const stmt = db.prepare(sql);
        const results = stmt.all(...bound);
        return { results, success: true };
      },
      async run() {
        const stmt = db.prepare(sql);
        const info = stmt.run(...bound);
        return { success: true, meta: { changes: Number(info.changes || 0) } };
      },
    };
  }

  return {
    prepare(sql) {
      return wrapStatement(sql, []);
    },
    async batch(statements) {
      const results = [];
      for (const stmt of statements) {
        results.push(await stmt.run());
      }
      return results;
    },
  };
}

function makeEnv(overrides = {}) {
  return {
    DB: createTestD1(),
    APP_ORIGIN: 'https://buybackafrica.buildandprotect.workers.dev',
    SUPPORT_EMAIL: 'buybackafrica@proton.me',
    ASSETS: {
      async fetch() {
        return new Response('<html>static ok</html>', {
          headers: { 'Content-Type': 'text/html' },
        });
      },
    },
    ...overrides,
  };
}

async function callApi(env, pathname, { method = 'GET', body, cookie, ctx } = {}) {
  const headers = new Headers();
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (cookie) {
    headers.set('Cookie', cookie);
  }
  const req = new Request(`https://buybackafrica.buildandprotect.workers.dev${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const res = await worker.fetch(req, env, ctx);
  const data = await res.json();
  const setCookie = res.headers.get('Set-Cookie');
  return { status: res.status, data, setCookie };
}

test('Non-political policy allows practical prosperity proposals and blocks political topics', () => {
  const practicalIdeas = [
    {
      title: 'Solar-powered cold storage hubs for mango farmers in Casamance',
      description:
        'Build community-owned modular solar refrigeration units near rural farms so harvested mangoes and tomatoes stay fresh for local markets instead of spoiling.',
      directImpact:
        'Farmers cut post-harvest losses by half and keep direct income inside their villages.',
    },
    {
      title: 'Local cashew nutshell liquid (CNSL) refining cooperatives',
      description:
        'Improve village-level extraction and filtering of cashew nutshell liquid to supply low-cost diesel substitute for agricultural tractors and grain mills.',
      directImpact:
        'Workers and farmers save up to 70 percent on local fuel and transport expenses.',
    },
    {
      title: 'Community public toilets, clean boreholes, and fish ponds',
      description:
        'Implement a local trades apprenticeship building durable wells, sanitation blocks, and aquaculture ponds funded through the Community Development Fund.',
      directImpact:
        'Families gain clean drinking water, dignified sanitation, and local protein supply.',
    },
  ];

  for (const idea of practicalIdeas) {
    const result = checkNonPoliticalPolicy(idea);
    assert.equal(result.allowed, true, `Expected practical idea to be allowed: ${idea.title}`);
  }

  const politicalIdeas = [
    {
      title: 'Form a new political party before the 2027 election',
      description: 'We should campaign and vote out the ruling party across the country.',
      directImpact: 'Electing new lawmakers in parliament will fix things.',
    },
    {
      title: 'Lobby the president and cabinet ministers to pass a law',
      description: 'Organize street protests against the government until they amend the constitution.',
      directImpact: 'Regime change will help.',
    },
    {
      title: 'Réforme du gouvernement et élections présidentielles',
      description: 'Il faut créer un parti politique pour gagner les élections au parlement.',
      directImpact: 'Changer le président.',
    },
  ];

  for (const idea of politicalIdeas) {
    const result = checkNonPoliticalPolicy(idea);
    assert.equal(result.allowed, false, `Expected political idea to be blocked: ${idea.title}`);
    assert.ok(result.matchedCategories.length > 0);
  }
});

test('Full account lifecycle: mandatory email confirmation + prosperity proposals + policy enforcement', async () => {
  const env = makeEnv();

  // 0. Register without agreeing to the uniting conviction -> rejected (400)
  const missingPledge = await callApi(env, '/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Lukas Weber',
      email: 'lukas@example.com',
      password: 'StrongPassword123!',
      country: 'Germany',
      birthday: birthdayForAge(34),
      gender: 'male',
      occupation: 'Mechanical Engineer',
      agreesAfricaMustBeDefended: false,
    },
  });
  assert.equal(missingPledge.status, 400);
  assert.equal(missingPledge.data.field, 'agreesAfricaMustBeDefended');

  // 1. Register new account from anywhere in the world with birthday, newsletters & pledge confirmed
  const aminataBirthday = birthdayForAge(29);
  const reg = await callApi(env, '/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Aminata Diallo',
      email: 'aminata@example.com',
      password: 'StrongPassword123!',
      country: 'Germany',
      birthday: aminataBirthday,
      age: 99, // Must be ignored; age is strictly calculated from birthday
      gender: 'female',
      occupation: 'Solar Engineer',
      newsletterBuybackAfrica: true,
      newsletterAbsyFaber: false,
      agreesAfricaMustBeDefended: true,
    },
  });

  assert.equal(reg.status, 201);
  assert.equal(reg.data.ok, true);
  assert.equal(reg.data.requiresEmailConfirmation, true);
  assert.match(reg.data.memberId, /^BBA-[A-Z0-9]{6}$/);
  assert.equal(reg.data.deliveryMode, 'preview');
  assert.match(reg.data.verificationPreview.code, /^\d{6}$/);

  // 2. Unconfirmed account MUST NOT be allowed to sign in
  const blockedLogin = await callApi(env, '/api/auth/login', {
    method: 'POST',
    body: { email: 'aminata@example.com', password: 'StrongPassword123!' },
  });
  assert.equal(blockedLogin.status, 403);
  assert.equal(blockedLogin.data.code, 'EMAIL_NOT_VERIFIED');

  // 3. Unauthenticated request MUST NOT submit proposals
  const unauthSubmit = await callApi(env, '/api/submissions', {
    method: 'POST',
    body: {
      category: 'build',
      title: 'Local cocoa workshop',
      region: 'Ghana',
      sector: 'Agriculture & Local Refining',
      description: 'Build a community-owned cocoa roasting and chocolate packaging workshop.',
      directImpact: 'Farmers earn higher value from finished chocolate rather than raw beans.',
      nonPoliticalConfirmed: true,
    },
  });
  assert.equal(unauthSubmit.status, 401);

  // 4. Wrong confirmation code fails
  const wrongCode = await callApi(env, '/api/auth/verify-email', {
    method: 'POST',
    body: { email: 'aminata@example.com', code: '999999' },
  });
  if (reg.data.verificationPreview.code !== '999999') {
    assert.equal(wrongCode.status, 400);
  }

  // 5. Confirm email with valid 6-digit code
  const verified = await callApi(env, '/api/auth/verify-email', {
    method: 'POST',
    body: {
      email: 'aminata@example.com',
      code: reg.data.verificationPreview.code,
    },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.data.ok, true);
  assert.equal(verified.data.account.emailVerified, true);
  assert.equal(verified.data.account.birthday, aminataBirthday);
  assert.equal(verified.data.account.age, 29);
  assert.equal(verified.data.account.gender, 'female');
  assert.equal(verified.data.account.occupation, 'Solar Engineer');
  assert.equal(verified.data.account.newsletterBuybackAfrica, true);
  assert.equal(verified.data.account.newsletterAbsyFaber, false);
  assert.ok(verified.setCookie && verified.setCookie.includes('bba_session='));

  const sessionCookie = verified.setCookie.split(';')[0];

  // 6. Session check returns verified account with birthday, auto-calculated age, and newsletters
  const me = await callApi(env, '/api/auth/me', { cookie: sessionCookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.authenticated, true);
  assert.equal(me.data.account.email, 'aminata@example.com');
  assert.equal(me.data.account.birthday, aminataBirthday);
  assert.equal(me.data.account.age, 29);
  assert.equal(me.data.account.occupation, 'Solar Engineer');
  assert.equal(me.data.account.newsletterBuybackAfrica, true);
  assert.equal(me.data.account.newsletterAbsyFaber, false);

  // 6b. Member can update profile birthday & newsletter opt-ins via PATCH /api/account/profile (manual age is ignored)
  const updatedBirthday = birthdayForAge(30);
  const updated = await callApi(env, '/api/account/profile', {
    method: 'PATCH',
    cookie: sessionCookie,
    body: {
      country: 'Senegal',
      birthday: updatedBirthday,
      age: 77, // Must be ignored; age is strictly calculated from birthday
      gender: 'female',
      occupation: 'Renewable Energy Engineer',
      newsletterBuybackAfrica: true,
      newsletterAbsyFaber: true,
    },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.account.country, 'Senegal');
  assert.equal(updated.data.account.birthday, updatedBirthday);
  assert.equal(updated.data.account.age, 30);
  assert.equal(updated.data.account.occupation, 'Renewable Energy Engineer');
  assert.equal(updated.data.account.newsletterBuybackAfrica, true);
  assert.equal(updated.data.account.newsletterAbsyFaber, true);

  // 7. Submit a political proposal -> strictly rejected (422)
  const politicalSubmit = await callApi(env, '/api/submissions', {
    method: 'POST',
    cookie: sessionCookie,
    body: {
      category: 'do',
      title: 'Support opposition political party in the presidential election',
      region: 'Senegal',
      sector: 'Other Practical Prosperity Initiative',
      description:
        'We should organize a political campaign and lobby parliament to change the president in the next election.',
      directImpact: 'New politicians might create better laws for citizens.',
      nonPoliticalConfirmed: true,
    },
  });
  assert.equal(politicalSubmit.status, 422);
  assert.equal(politicalSubmit.data.code, 'POLITICAL_CONTENT_BLOCKED');

  // 8. Submit valid practical proposals across all 4 categories
  const validCategories = ['improve', 'implement', 'build', 'do'];
  const createdIds = [];
  for (const cat of validCategories) {
    const sub = await callApi(env, '/api/submissions', {
      method: 'POST',
      cookie: sessionCookie,
      body: {
        category: cat,
        title: `Practical ${cat} initiative for local village workshops`,
        region: 'Senegal',
        sector: 'Agriculture & Local Refining',
        description:
          'Establish worker-owned local grain milling, cashew shell fuel processing, and solar cold storage cooperatives managed directly by village tradespeople.',
        directImpact:
          'Keeps profits inside the village, raises worker household income past the $800 self-sufficiency threshold, and cuts transport costs.',
        nonPoliticalConfirmed: true,
      },
    });
    assert.equal(sub.status, 201, `Expected category ${cat} to succeed`);
    assert.match(sub.data.submission.referenceCode, /^PRO-[A-Z0-9]{6}$/);
    createdIds.push(sub.data.submission.id);
  }

  // 9. List member proposals
  const list = await callApi(env, '/api/submissions', { cookie: sessionCookie });
  assert.equal(list.status, 200);
  assert.equal(list.data.total, 4);
  assert.equal(list.data.countsByCategory.improve, 1);
  assert.equal(list.data.countsByCategory.implement, 1);
  assert.equal(list.data.countsByCategory.build, 1);
  assert.equal(list.data.countsByCategory.do, 1);

  // 10. Withdraw one proposal
  const del = await callApi(env, `/api/submissions/${createdIds[0]}`, {
    method: 'DELETE',
    cookie: sessionCookie,
  });
  assert.equal(del.status, 200);

  const listAfterDel = await callApi(env, '/api/submissions', { cookie: sessionCookie });
  assert.equal(listAfterDel.data.total, 3);

  // 11. Sign out and sign back in with confirmed account
  const logout = await callApi(env, '/api/auth/logout', {
    method: 'POST',
    cookie: sessionCookie,
  });
  assert.equal(logout.status, 200);

  const loginAgain = await callApi(env, '/api/auth/login', {
    method: 'POST',
    body: { email: 'aminata@example.com', password: 'StrongPassword123!' },
  });
  assert.equal(loginAgain.status, 200);
  assert.equal(loginAgain.data.account.emailVerified, true);
});

test('Cloudflare Email Service send_email binding sends confirmation email and omits preview payload', async () => {
  const sentMessages = [];
  const env = makeEnv({
    EMAIL_FROM: 'noreply@buybackafrica.org',
    EMAIL_FROM_NAME: '#buybackafrica',
    EMAIL: {
      async send(msg) {
        sentMessages.push(msg);
        return { messageId: 'cf-msg-123' };
      },
    },
  });

  const health = await callApi(env, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.emailDeliveryConfigured, true);
  assert.equal(health.data.emailProvider, 'cloudflare-email');
  assert.equal(health.data.emailBindingAttached, true);
  assert.equal(health.data.emailFromConfigured, true);

  const reg = await callApi(env, '/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Samuel Osei',
      email: 'samuel@example.com',
      password: 'StrongPassword123!',
      country: 'Ghana',
      birthday: birthdayForAge(41),
      gender: 'male',
      occupation: 'Agronomist',
      newsletterBuybackAfrica: true,
      newsletterAbsyFaber: true,
      agreesAfricaMustBeDefended: true,
    },
  });

  assert.equal(reg.status, 201);
  assert.equal(reg.data.deliveryMode, 'email');
  assert.equal(reg.data.deliveryProvider, 'cloudflare-email');
  assert.equal(reg.data.verificationPreview, undefined);
  assert.equal(sentMessages.length, 2);
  assert.equal(sentMessages[0].to, 'samuel@example.com');
  assert.equal(sentMessages[0].from.email, 'noreply@buybackafrica.org');
  assert.ok(sentMessages[0].html.includes('Confirm Email Address'));
  assert.ok(sentMessages[0].text.includes('?verify='));

  // Second message is the admin registration notification to buybackafrica@proton.me
  assert.equal(sentMessages[1].to, 'buybackafrica@proton.me');
  assert.equal(sentMessages[1].replyTo, 'samuel@example.com');
  assert.ok(sentMessages[1].subject.includes('Samuel Osei'));
  assert.ok(sentMessages[1].text.includes('Samuel Osei'));
  assert.ok(sentMessages[1].text.includes('samuel@example.com'));
  assert.ok(sentMessages[1].text.includes('Ghana'));
  assert.ok(sentMessages[1].text.includes(birthdayForAge(41)));
  assert.ok(sentMessages[1].text.includes('41'));
  assert.ok(sentMessages[1].text.includes('Male'));
  assert.ok(sentMessages[1].text.includes('Agronomist'));
  assert.ok(sentMessages[1].text.includes('#buybackafrica newsletter'));
  assert.ok(sentMessages[1].text.includes('A-B-Sy FABER Consulting newsletter'));

  const codeMatch = sentMessages[0].subject.match(/Code:\s*(\d{6})/);
  assert.ok(codeMatch, 'Expected 6-digit code in email subject');

  const ver = await callApi(env, '/api/auth/verify-email', {
    method: 'POST',
    body: { email: 'samuel@example.com', code: codeMatch[1] },
  });
  assert.equal(ver.status, 200);
  assert.equal(ver.data.account.emailVerified, true);
});

test('Resend API sends confirmation email from absyfaberconsulting.de, takes priority over send_email binding, and handles failures cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const resendCalls = [];
  let shouldFailResend = false;

  globalThis.fetch = async (url, init) => {
    if (String(url) === 'https://api.resend.com/emails') {
      resendCalls.push({
        url: String(url),
        method: init?.method,
        headers: init?.headers,
        body: JSON.parse(init?.body || '{}'),
      });
      if (shouldFailResend) {
        return new Response(
          JSON.stringify({ statusCode: 400, name: 'validation_error', message: 'API key is invalid' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ id: 're_msg_987654' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return originalFetch(url, init);
  };

  try {
    const cfSent = [];
    const env = makeEnv({
      RESEND_API_KEY: 're_test_valid_key_123456',
      EMAIL_FROM: 'noreply@absyfaberconsulting.de',
      EMAIL_FROM_NAME: '#buybackafrica',
      // Even if a Cloudflare send_email binding is attached, Resend must take priority
      EMAIL: {
        async send(msg) {
          cfSent.push(msg);
          return { messageId: 'should-not-be-used' };
        },
      },
    });

    const health = await callApi(env, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.emailDeliveryConfigured, true);
    assert.equal(health.data.emailProvider, 'resend');
    assert.equal(health.data.emailFromConfigured, true);

    const reg = await callApi(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Fatou Ndiaye',
        email: 'fatou@example.com',
        password: 'StrongPassword123!',
        country: 'Senegal',
        birthday: birthdayForAge(28),
        gender: 'female',
        occupation: 'Software Engineer',
        agreesAfricaMustBeDefended: true,
      },
    });

    assert.equal(reg.status, 201);
    assert.equal(reg.data.deliveryMode, 'email');
    assert.equal(reg.data.deliveryProvider, 'resend');
    assert.equal(reg.data.verificationPreview, undefined);
    assert.equal(cfSent.length, 0);
    assert.equal(resendCalls.length, 2);
    assert.equal(resendCalls[0].headers.Authorization, 'Bearer re_test_valid_key_123456');
    assert.equal(resendCalls[0].body.from, '#buybackafrica <noreply@absyfaberconsulting.de>');
    assert.deepEqual(resendCalls[0].body.to, ['fatou@example.com']);
    assert.equal(resendCalls[0].body.reply_to, 'buybackafrica@proton.me');
    assert.ok(resendCalls[0].body.html.includes('Confirm Email Address'));
    assert.ok(resendCalls[0].body.text.includes('?verify='));

    // Second Resend call notifies buybackafrica@proton.me with member details
    assert.deepEqual(resendCalls[1].body.to, ['buybackafrica@proton.me']);
    assert.equal(resendCalls[1].body.from, '#buybackafrica <noreply@absyfaberconsulting.de>');
    assert.equal(resendCalls[1].body.reply_to, 'fatou@example.com');
    assert.ok(resendCalls[1].body.subject.includes('New #buybackafrica Member Registration'));
    assert.ok(resendCalls[1].body.subject.includes('Fatou Ndiaye'));
    assert.ok(resendCalls[1].body.text.includes(reg.data.memberId));
    assert.ok(resendCalls[1].body.text.includes('Senegal'));
    assert.ok(resendCalls[1].body.text.includes('28'));
    assert.ok(resendCalls[1].body.text.includes('Female'));
    assert.ok(resendCalls[1].body.text.includes('Software Engineer'));
    assert.ok(resendCalls[1].body.html.includes('https://buybackafrica.buildandprotect.workers.dev/admin'));

    const codeMatch = resendCalls[0].body.subject.match(/Code:\s*(\d{6})/);
    assert.ok(codeMatch, 'Expected 6-digit code in Resend email subject');

    const ver = await callApi(env, '/api/auth/verify-email', {
      method: 'POST',
      body: { email: 'fatou@example.com', code: codeMatch[1] },
    });
    assert.equal(ver.status, 200);
    assert.equal(ver.data.account.emailVerified, true);

    // Resend API error maps to structured 502 delivery error
    shouldFailResend = true;
    const failedReg = await callApi(env, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Kwame Mensah',
        email: 'kwame@example.com',
        password: 'StrongPassword123!',
        country: 'Ghana',
        birthday: birthdayForAge(35),
        gender: 'male',
        occupation: 'Electrician',
        agreesAfricaMustBeDefended: true,
      },
    });
    assert.equal(failedReg.status, 502);
    assert.equal(failedReg.data.ok, false);
    assert.equal(failedReg.data.code, 'EMAIL_PROVIDER_CONFIG_ERROR');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Admin dashboard API enforces password auth and computes demographics breakdown accurately', async () => {
  const env = makeEnv({ ADMIN_PASSWORD: 'SuperSecretAdmin2026!' });

  // Unauthenticated admin overview rejected
  const unauth = await callApi(env, '/api/admin/overview');
  assert.equal(unauth.status, 401);

  // Wrong password rejected
  const badLogin = await callApi(env, '/api/admin/login', {
    method: 'POST',
    body: { password: 'wrong-password' },
  });
  assert.equal(badLogin.status, 401);

  // Seed 3 diverse members
  const m1 = await callApi(env, '/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Aisha Bello',
      email: 'aisha@example.com',
      password: 'Password123!',
      country: 'Nigeria',
      birthday: birthdayForAge(26),
      gender: 'female',
      occupation: 'Nurse',
      newsletterBuybackAfrica: true,
      newsletterAbsyFaber: false,
      agreesAfricaMustBeDefended: true,
    },
  });
  await callApi(env, '/api/auth/verify-email', {
    method: 'POST',
    body: { email: 'aisha@example.com', code: m1.data.verificationPreview.code },
  });

  await callApi(env, '/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Jonas Becker',
      email: 'jonas@example.com',
      password: 'Password123!',
      country: 'Germany',
      birthday: birthdayForAge(38),
      gender: 'male',
      occupation: 'Civil Engineer',
      newsletterBuybackAfrica: true,
      newsletterAbsyFaber: true,
      agreesAfricaMustBeDefended: true,
    },
  });

  await callApi(env, '/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Marie Diop',
      email: 'marie@example.com',
      password: 'Password123!',
      country: 'Senegal',
      birthday: birthdayForAge(32),
      gender: 'female',
      occupation: 'Nurse',
      newsletterBuybackAfrica: false,
      newsletterAbsyFaber: true,
      agreesAfricaMustBeDefended: true,
    },
  });

  // Admin sign in
  const login = await callApi(env, '/api/admin/login', {
    method: 'POST',
    body: { password: 'SuperSecretAdmin2026!' },
  });
  assert.equal(login.status, 200);
  assert.ok(login.setCookie && login.setCookie.includes('bba_admin_session='));
  const adminCookie = login.setCookie.split(';')[0];

  const overview = await callApi(env, '/api/admin/overview', { cookie: adminCookie });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.summary.totalMembers, 3);
  assert.equal(overview.data.summary.verifiedMembers, 1);
  assert.equal(overview.data.summary.pendingMembers, 2);
  assert.equal(overview.data.summary.maleCount, 1);
  assert.equal(overview.data.summary.femaleCount, 2);
  assert.equal(overview.data.summary.countriesCount, 3);
  assert.equal(overview.data.summary.averageAge, 32);
  assert.equal(overview.data.summary.medianAge, 32);
  assert.equal(overview.data.summary.newsletterBuybackAfricaCount, 2);
  assert.equal(overview.data.summary.newsletterAbsyFaberCount, 2);
  assert.equal(overview.data.byOccupation[0].occupation, 'Nurse');
  assert.equal(overview.data.byOccupation[0].count, 2);
  assert.equal(overview.data.members.length, 3);

  // Admin logout invalidates session
  await callApi(env, '/api/admin/logout', { method: 'POST', cookie: adminCookie });
  const afterLogout = await callApi(env, '/api/admin/overview', { cookie: adminCookie });
  assert.equal(afterLogout.status, 401);
});

test('Admin registration notification uses ctx.waitUntil, escapes HTML, notes updates, and never blocks registration on failure', async () => {
  const originalFetch = globalThis.fetch;
  const resendCalls = [];
  let failAdminEmail = false;

  globalThis.fetch = async (url, init) => {
    if (String(url) === 'https://api.resend.com/emails') {
      const payload = JSON.parse(init?.body || '{}');
      resendCalls.push(payload);
      if (failAdminEmail && Array.isArray(payload.to) && payload.to.includes('buybackafrica@proton.me')) {
        return new Response(
          JSON.stringify({ statusCode: 500, name: 'application_error', message: 'Transient provider outage' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ id: `re_msg_${resendCalls.length}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return originalFetch(url, init);
  };

  try {
    const env = makeEnv({
      RESEND_API_KEY: 're_test_valid_key_123456',
      EMAIL_FROM: 'noreply@absyfaberconsulting.de',
      EMAIL_FROM_NAME: '#buybackafrica',
      ADMIN_NOTIFY_EMAIL: 'buybackafrica@proton.me',
    });

    const backgroundTasks = [];
    const ctx = {
      waitUntil(promise) {
        backgroundTasks.push(promise);
      },
    };

    // 1. New registration with special characters uses ctx.waitUntil and escapes HTML
    const reg = await callApi(env, '/api/auth/register', {
      method: 'POST',
      ctx,
      body: {
        fullName: 'Kofi <Script> & Mensah',
        email: 'kofi@example.com',
        password: 'StrongPassword123!',
        country: 'Ghana',
        birthday: birthdayForAge(31),
        gender: 'prefer_not_to_say',
        occupation: 'Solar & Water <Builder>',
        agreesAfricaMustBeDefended: true,
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(backgroundTasks.length, 1);
    await Promise.all(backgroundTasks);

    assert.equal(resendCalls.length, 2);
    const adminMsg = resendCalls[1];
    assert.deepEqual(adminMsg.to, ['buybackafrica@proton.me']);
    assert.equal(adminMsg.reply_to, 'kofi@example.com');
    assert.ok(adminMsg.subject.startsWith('New #buybackafrica Member Registration'));
    assert.ok(adminMsg.text.includes('Prefer not to say'));
    assert.ok(adminMsg.html.includes('Kofi &lt;Script&gt; &amp; Mensah'));
    assert.ok(adminMsg.html.includes('Solar &amp; Water &lt;Builder&gt;'));
    assert.ok(!adminMsg.html.includes('<Script>'));

    // 2. Re-registering unconfirmed email sends an updated pending registration alert
    backgroundTasks.length = 0;
    const regUpdate = await callApi(env, '/api/auth/register', {
      method: 'POST',
      ctx,
      body: {
        fullName: 'Kofi Mensah',
        email: 'kofi@example.com',
        password: 'StrongPassword123!',
        country: 'Senegal',
        birthday: birthdayForAge(32),
        gender: 'male',
        occupation: 'Agronomist',
        agreesAfricaMustBeDefended: true,
      },
    });
    assert.equal(regUpdate.status, 201);
    await Promise.all(backgroundTasks);

    const updateAdminMsg = resendCalls[3];
    assert.deepEqual(updateAdminMsg.to, ['buybackafrica@proton.me']);
    assert.ok(updateAdminMsg.subject.startsWith('Updated Pending #buybackafrica Registration'));
    assert.ok(updateAdminMsg.text.includes('Senegal'));
    assert.ok(updateAdminMsg.text.includes('Updated unconfirmed registration'));

    // 3. Admin notification failure must NOT break user registration
    failAdminEmail = true;
    backgroundTasks.length = 0;
    const resilientReg = await callApi(env, '/api/auth/register', {
      method: 'POST',
      ctx,
      body: {
        fullName: 'Nadia Traore',
        email: 'nadia@example.com',
        password: 'StrongPassword123!',
        country: 'Mali',
        birthday: birthdayForAge(27),
        gender: 'female',
        occupation: 'Pharmacist',
        agreesAfricaMustBeDefended: true,
      },
    });
    assert.equal(resilientReg.status, 201);
    assert.equal(resilientReg.data.ok, true);
    await Promise.all(backgroundTasks);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Suggestion submission notifies buybackafrica@proton.me via ctx.waitUntil, skips blocked political drafts, and never blocks submission on email error', async () => {
  const originalFetch = globalThis.fetch;
  const resendCalls = [];
  let failAdminEmail = false;

  globalThis.fetch = async (url, init) => {
    if (String(url) === 'https://api.resend.com/emails') {
      const payload = JSON.parse(init?.body || '{}');
      resendCalls.push(payload);
      if (failAdminEmail && Array.isArray(payload.to) && payload.to.includes('buybackafrica@proton.me')) {
        return new Response(
          JSON.stringify({ statusCode: 500, name: 'application_error', message: 'Temporary mail outage' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ id: `re_sub_${resendCalls.length}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return originalFetch(url, init);
  };

  try {
    const env = makeEnv({
      RESEND_API_KEY: 're_test_valid_key_123456',
      EMAIL_FROM: 'noreply@absyfaberconsulting.de',
      EMAIL_FROM_NAME: '#buybackafrica',
      ADMIN_NOTIFY_EMAIL: 'buybackafrica@proton.me',
    });

    const backgroundTasks = [];
    const ctx = {
      waitUntil(promise) {
        backgroundTasks.push(promise);
      },
    };

    // Register & confirm member first
    const reg = await callApi(env, '/api/auth/register', {
      method: 'POST',
      ctx,
      body: {
        fullName: 'Ibrahima Fall',
        email: 'ibrahima@example.com',
        password: 'StrongPassword123!',
        country: 'Senegal',
        birthday: birthdayForAge(36),
        gender: 'male',
        occupation: 'Solar Technician',
        agreesAfricaMustBeDefended: true,
      },
    });
    assert.equal(reg.status, 201);
    await Promise.all(backgroundTasks);
    backgroundTasks.length = 0;

    const codeMatch = resendCalls[0].subject.match(/Code:\s*(\d{6})/);
    assert.ok(codeMatch);

    const ver = await callApi(env, '/api/auth/verify-email', {
      method: 'POST',
      body: { email: 'ibrahima@example.com', code: codeMatch[1] },
    });
    assert.equal(ver.status, 200);
    const sessionCookie = ver.setCookie.split(';')[0];

    const callsBeforeSubmit = resendCalls.length;

    // 1. Blocked political submission must NOT trigger an admin email
    const blocked = await callApi(env, '/api/submissions', {
      method: 'POST',
      cookie: sessionCookie,
      ctx,
      body: {
        category: 'do',
        title: 'Campaign for a new political party in the election',
        region: 'Senegal',
        sector: 'Other Practical Prosperity Initiative',
        description: 'We should organize a political campaign and lobby parliament to change the president.',
        directImpact: 'Electing new politicians will help.',
        nonPoliticalConfirmed: true,
      },
    });
    assert.equal(blocked.status, 422);
    assert.equal(backgroundTasks.length, 0);
    assert.equal(resendCalls.length, callsBeforeSubmit);

    // 2. Valid practical suggestion triggers email to buybackafrica@proton.me with full details
    const sub = await callApi(env, '/api/submissions', {
      method: 'POST',
      cookie: sessionCookie,
      ctx,
      body: {
        category: 'build',
        title: 'Community <Solar> Cold Storage & Ice Hubs',
        region: 'Senegal',
        sector: 'Agriculture & Local Refining',
        description: 'Line 1: Build modular solar cold rooms near fishing villages.\nLine 2: Train local technicians <24/7> to maintain them.',
        directImpact: 'Cuts fish & produce spoilage by 50% and increases direct fisherfolk household income.',
        nonPoliticalConfirmed: true,
      },
    });
    assert.equal(sub.status, 201);
    assert.equal(backgroundTasks.length, 1);
    await Promise.all(backgroundTasks);
    backgroundTasks.length = 0;

    assert.equal(resendCalls.length, callsBeforeSubmit + 1);
    const notifyMsg = resendCalls[resendCalls.length - 1];
    assert.deepEqual(notifyMsg.to, ['buybackafrica@proton.me']);
    assert.equal(notifyMsg.reply_to, 'ibrahima@example.com');
    assert.ok(notifyMsg.subject.includes(sub.data.submission.referenceCode));
    assert.ok(notifyMsg.subject.includes('Community <Solar> Cold Storage & Ice Hubs'));
    assert.ok(notifyMsg.text.includes('Should Be Built'));
    assert.ok(notifyMsg.text.includes('Senegal'));
    assert.ok(notifyMsg.text.includes('Agriculture & Local Refining'));
    assert.ok(notifyMsg.text.includes('Ibrahima Fall'));
    assert.ok(notifyMsg.text.includes('Solar Technician'));
    assert.ok(notifyMsg.text.includes(reg.data.memberId));
    assert.ok(notifyMsg.html.includes('Community &lt;Solar&gt; Cold Storage &amp; Ice Hubs'));
    assert.ok(notifyMsg.html.includes('<br />Line 2: Train local technicians &lt;24/7&gt;'));
    assert.ok(!notifyMsg.html.includes('<Solar>'));
    assert.ok(notifyMsg.html.includes('https://buybackafrica.buildandprotect.workers.dev/admin'));

    // 3. Email failure must NOT block suggestion submission
    failAdminEmail = true;
    const resilientSub = await callApi(env, '/api/submissions', {
      method: 'POST',
      cookie: sessionCookie,
      ctx,
      body: {
        category: 'improve',
        title: 'Local grain mill cooperative spare parts workshop',
        region: 'Mali',
        sector: 'Manufacturing & Local Industry',
        description: 'Equip rural machine shops to fabricate replacement belts, bearings, and screens for local grain mills.',
        directImpact: 'Eliminates weeks of downtime for village mills and keeps repair money in local hands.',
        nonPoliticalConfirmed: true,
      },
    });
    assert.equal(resilientSub.status, 201);
    assert.equal(resilientSub.data.ok, true);
    await Promise.all(backgroundTasks);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('i18n dictionaries have 100% key parity across en, fr, sw, de, it and cover all index.html keys', () => {
  const langs = ['en', 'fr', 'sw', 'de', 'it'];
  function flatten(obj, prefix = '') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        Object.assign(out, flatten(v, key));
      } else {
        out[key] = v;
      }
    }
    return out;
  }

  const dicts = {};
  for (const lang of langs) {
    const raw = fs.readFileSync(path.resolve(process.cwd(), `i18n/${lang}.json`), 'utf8');
    dicts[lang] = flatten(JSON.parse(raw));
  }

  const enKeys = Object.keys(dicts.en).sort();
  assert.ok(enKeys.length > 200, 'Expected full translation dictionary');

  for (const lang of langs) {
    const keys = Object.keys(dicts[lang]).sort();
    assert.deepEqual(keys, enKeys, `Key mismatch in i18n/${lang}.json`);
    for (const k of enKeys) {
      assert.equal(typeof dicts[lang][k], 'string', `Expected string at ${lang}:${k}`);
      assert.ok(dicts[lang][k].trim().length > 0, `Empty translation at ${lang}:${k}`);
    }
  }

  // Verify every data-i18n* key referenced in index.html exists in en.json
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const attrRegex = /data-i18n(?:-(?:html|placeholder|aria|alt|label|donut))?="([^"]+)"/g;
  const usedKeys = new Set();
  let m;
  while ((m = attrRegex.exec(html)) !== null) {
    usedKeys.add(m[1]);
  }
  assert.ok(usedKeys.size > 150, 'Expected index.html to contain data-i18n attributes');
  for (const key of usedKeys) {
    assert.ok(key in dicts.en, `index.html references missing i18n key: ${key}`);
  }
});

test('Worker edge localization serves /fr, /sw, /de, /it with localized HTML & meta while keeping /admin English', async () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const adminHtml = fs.readFileSync(path.resolve(process.cwd(), 'admin.html'), 'utf8');
  const env = makeEnv({
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url);
        if (u.pathname === '/' || u.pathname === '/index.html') {
          return new Response(indexHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }
        if (u.pathname === '/admin' || u.pathname === '/admin.html') {
          return new Response(adminHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }
        const dictMatch = u.pathname.match(/^\/i18n\/(en|fr|sw|de|it)\.json$/);
        if (dictMatch) {
          const raw = fs.readFileSync(path.resolve(process.cwd(), `i18n/${dictMatch[1]}.json`), 'utf8');
          return new Response(raw, { headers: { 'Content-Type': 'application/json' } });
        }
        return new Response('Not Found', { status: 404 });
      },
    },
  });

  const expectations = [
    { lang: 'fr', ogLocale: 'fr_FR', tagline: "IL N'Y A PAS DE SOLUTION POLITIQUE.", country: 'Allemagne' },
    { lang: 'sw', ogLocale: 'sw_KE', tagline: 'HAKUNA SULUHISHO LA KISIASA.', country: 'Ujerumani' },
    { lang: 'de', ogLocale: 'de_DE', tagline: 'ES GIBT KEINE POLITISCHE LÖSUNG.', country: 'Deutschland' },
    { lang: 'it', ogLocale: 'it_IT', tagline: 'NON ESISTE UNA SOLUZIONE POLITICA.', country: 'Germania' },
  ];

  for (const exp of expectations) {
    const req = new Request(`https://buybackafrica.buildandprotect.workers.dev/${exp.lang}`);
    const res = await worker.fetch(req, env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Content-Language'), exp.lang);
    const body = await res.text();
    assert.ok(body.includes(`<html lang="${exp.lang}">`), `Expected lang="${exp.lang}"`);
    assert.ok(body.includes(`content="${exp.ogLocale}"`), `Expected og:locale=${exp.ogLocale}`);
    assert.ok(
      body.includes(`href="https://buybackafrica.buildandprotect.workers.dev/${exp.lang}"`),
      `Expected localized canonical URL for ${exp.lang}`
    );
    assert.ok(body.includes(exp.tagline), `Expected localized hero tagline for ${exp.lang}`);
    assert.ok(
      body.includes(`value="Germany" data-iso="DE">${exp.country}</option>`),
      `Expected Intl.DisplayNames country "${exp.country}" while preserving canonical English value="Germany"`
    );
  }

  // /admin stays untouched in English
  const adminRes = await worker.fetch(
    new Request('https://buybackafrica.buildandprotect.workers.dev/admin'),
    env
  );
  assert.equal(adminRes.status, 200);
  const adminBody = await adminRes.text();
  assert.ok(adminBody.includes('<html lang="en">'));
  assert.ok(adminBody.includes('Admin Dashboard'));
});

test('Confirmation emails are sent in the member signup language while admin notifications stay in English', async () => {
  const sentEmails = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === 'https://api.resend.com/emails') {
      sentEmails.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: `re_lang_${sentEmails.length}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return originalFetch(url, init);
  };

  try {
    const env = makeEnv({
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: 'noreply@absyfaberconsulting.de',
      EMAIL_FROM_NAME: '#buybackafrica',
      ADMIN_NOTIFY_EMAIL: 'buybackafrica@proton.me',
    });

    const cases = [
      { lang: 'fr', email: 'aminata@example.com', name: 'Aminata Diallo', subjectPart: 'Confirmez votre compte', cta: 'Confirmer l&#39;adresse e-mail' },
      { lang: 'sw', email: 'juma@example.com', name: 'Juma Mwangi', subjectPart: 'Thibitisha akaunti yako', cta: 'Thibitisha Barua Pepe' },
      { lang: 'de', email: 'hannah@example.com', name: 'Hannah Klein', subjectPart: 'Bestätige dein #buybackafrica-Konto', cta: 'E-Mail-Adresse bestätigen' },
      { lang: 'it', email: 'marco@example.com', name: 'Marco Rossi', subjectPart: 'Conferma il tuo account', cta: 'Conferma indirizzo email' },
    ];

    for (const c of cases) {
      const before = sentEmails.length;
      const tasks = [];
      const ctx = { waitUntil: (p) => tasks.push(p) };
      const reg = await callApi(env, '/api/auth/register', {
        method: 'POST',
        ctx,
        body: {
          fullName: c.name,
          email: c.email,
          password: 'SecurePassword123!',
          country: 'Senegal',
          birthday: birthdayForAge(29),
          gender: 'female',
          occupation: 'Engineer',
          agreesAfricaMustBeDefended: true,
          language: c.lang,
        },
      });
      await Promise.all(tasks);

      assert.equal(reg.status, 201);
      assert.equal(reg.data.language, c.lang);

      const newMessages = sentEmails.slice(before);
      const userEmail = newMessages.find((m) => m.to.includes(c.email));
      const adminEmail = newMessages.find((m) => m.to.includes('buybackafrica@proton.me'));

      assert.ok(userEmail, `Expected confirmation email for ${c.lang}`);
      assert.ok(userEmail.subject.includes(c.subjectPart), `Expected ${c.lang} subject, got: ${userEmail.subject}`);
      assert.ok(userEmail.html.includes(`<html lang="${c.lang}">`), `Expected html lang="${c.lang}"`);
      assert.ok(userEmail.html.includes(c.cta), `Expected localized CTA "${c.cta}"`);
      assert.ok(
        userEmail.text.includes(`https://buybackafrica.buildandprotect.workers.dev/${c.lang}?verify=`),
        `Expected localized verification URL for ${c.lang}`
      );

      assert.ok(adminEmail, 'Expected admin notification email');
      assert.ok(adminEmail.subject.includes('New #buybackafrica Member'));
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Non-political policy blocks Swahili and Italian political topics while allowing practical ideas', () => {
  const blocked = [
    {
      title: 'Kuanzisha chama cha siasa kabla ya uchaguzi',
      description: 'Tupige kura kubadilisha serikali na wabunge katika bunge.',
      directImpact: 'Siasa mpya itasaidia.',
    },
    {
      title: 'Creare un partito politico per le prossime elezioni',
      description: 'Dobbiamo cambiare il governo e il parlamento con nuovi politici.',
      directImpact: 'Riforma politica.',
    },
  ];
  for (const item of blocked) {
    const res = checkNonPoliticalPolicy(item);
    assert.equal(res.allowed, false, `Expected blocked: ${item.title}`);
  }

  const allowed = [
    {
      title: 'Kiwanda cha kijiji cha kusindika kakao na korosho',
      description: 'Kujenga karakana ya ndani ya kusindika mazao ili wakulima wauze bidhaa zilizokamilika badala ya malighafi.',
      directImpact: 'Familia za wakulima zitaongeza kipato chao moja kwa moja kijijini.',
    },
    {
      title: 'Celle frigorifere solari di villaggio per agricoltori locali',
      description: 'Costruire impianti di refrigerazione solare gestiti da cooperative locali per ridurre gli sprechi di mango e pomodori.',
      directImpact: 'I lavoratori e le famiglie mantengono il reddito nella comunità.',
    },
  ];
  for (const item of allowed) {
    const res = checkNonPoliticalPolicy(item);
    assert.equal(res.allowed, true, `Expected allowed: ${item.title}`);
  }
});

test('Birthday parsing and automatic age calculation handle exact birthday boundaries, leap years, and invalid dates', () => {
  const ref = new Date(Date.UTC(2026, 11, 23)); // 2026-12-23

  // Exact birthday today
  assert.equal(calculateAgeFromBirthday('2000-12-23', ref), 26);
  // Birthday tomorrow -> still 25
  assert.equal(calculateAgeFromBirthday('2000-12-24', ref), 25);
  // Birthday yesterday -> already 26
  assert.equal(calculateAgeFromBirthday('2000-12-22', ref), 26);
  // Leap year Feb 29 valid in 2000, invalid in 1999
  assert.equal(calculateAgeFromBirthday('2000-02-29', new Date(Date.UTC(2026, 1, 28))), 25);
  assert.equal(calculateAgeFromBirthday('2000-02-29', new Date(Date.UTC(2026, 2, 1))), 26);
  assert.equal(calculateAgeFromBirthday('1999-02-29', ref), null);
  assert.equal(calculateAgeFromBirthday('2000-02-30', ref), null);
  assert.equal(calculateAgeFromBirthday('not-a-date', ref), null);

  // parseBirthday enforces 13-120 age bounds
  assert.equal(parseBirthday('2013-12-23', ref).valid, true);
  assert.equal(parseBirthday('2013-12-23', ref).age, 13);
  assert.equal(parseBirthday('2013-12-24', ref).valid, false); // 12 years old
  assert.equal(parseBirthday('2030-01-01', ref).valid, false); // future
  assert.equal(parseBirthday('1900-01-01', ref).valid, false); // > 120
  assert.equal(parseBirthday('', ref).valid, false);
});

test('Member profile enforces birthday-derived age (cannot enter manual age) and independent newsletter opt-ins', async () => {
  const env = makeEnv();

  // Registration with manual age only (no birthday) is rejected
  const ageOnlyReg = await callApi(env, '/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Mariam Kone',
      email: 'mariam@example.com',
      password: 'StrongPassword123!',
      country: 'Ivory Coast',
      age: 25,
      gender: 'female',
      occupation: 'Entrepreneur',
      agreesAfricaMustBeDefended: true,
    },
  });
  assert.equal(ageOnlyReg.status, 400);
  assert.equal(ageOnlyReg.data.field, 'birthday');

  // Register validly with neither newsletter selected
  const reg = await callApi(env, '/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Mariam Kone',
      email: 'mariam@example.com',
      password: 'StrongPassword123!',
      country: 'Ivory Coast',
      birthday: birthdayForAge(25),
      gender: 'female',
      occupation: 'Entrepreneur',
      agreesAfricaMustBeDefended: true,
    },
  });
  assert.equal(reg.status, 201);

  const ver = await callApi(env, '/api/auth/verify-email', {
    method: 'POST',
    body: { email: 'mariam@example.com', code: reg.data.verificationPreview.code },
  });
  assert.equal(ver.status, 200);
  assert.equal(ver.data.account.age, 25);
  assert.equal(ver.data.account.newsletterBuybackAfrica, false);
  assert.equal(ver.data.account.newsletterAbsyFaber, false);
  const cookie = ver.setCookie.split(';')[0];

  // Profile update without birthday (trying to pass manual age) is rejected
  const manualAgeProfile = await callApi(env, '/api/account/profile', {
    method: 'PATCH',
    cookie,
    body: {
      country: 'Ivory Coast',
      age: 40,
      gender: 'female',
      occupation: 'Entrepreneur',
    },
  });
  assert.equal(manualAgeProfile.status, 400);
  assert.equal(manualAgeProfile.data.field, 'birthday');

  // Opt into #buybackafrica newsletter only
  const optInBba = await callApi(env, '/api/account/profile', {
    method: 'PATCH',
    cookie,
    body: {
      country: 'Ivory Coast',
      birthday: birthdayForAge(27),
      age: 18, // ignored
      gender: 'female',
      occupation: 'Entrepreneur',
      newsletterBuybackAfrica: true,
      newsletterAbsyFaber: false,
    },
  });
  assert.equal(optInBba.status, 200);
  assert.equal(optInBba.data.account.age, 27);
  assert.equal(optInBba.data.account.newsletterBuybackAfrica, true);
  assert.equal(optInBba.data.account.newsletterAbsyFaber, false);

  // Switch to A-B-Sy FABER Consulting newsletter only
  const optInAbsy = await callApi(env, '/api/account/profile', {
    method: 'PATCH',
    cookie,
    body: {
      country: 'Ivory Coast',
      birthday: birthdayForAge(27),
      gender: 'female',
      occupation: 'Entrepreneur',
      newsletterBuybackAfrica: false,
      newsletterAbsyFaber: true,
    },
  });
  assert.equal(optInAbsy.status, 200);
  assert.equal(optInAbsy.data.account.newsletterBuybackAfrica, false);
  assert.equal(optInAbsy.data.account.newsletterAbsyFaber, true);

  // Verify persistence via /api/auth/me
  const me = await callApi(env, '/api/auth/me', { cookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.account.birthday, birthdayForAge(27));
  assert.equal(me.data.account.age, 27);
  assert.equal(me.data.account.newsletterBuybackAfrica, false);
  assert.equal(me.data.account.newsletterAbsyFaber, true);
});

test('index.html prevents manual age entry and provides localized birthday + read-only age + both newsletter opt-ins', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.ok(!/name="age"/i.test(html), 'Expected no editable name="age" input in index.html');
  assert.ok(html.includes('id="profile-birthday"'), 'Expected #profile-birthday input');
  assert.ok(html.includes('data-i18n-placeholder="auth.birthdayPh"'), 'Expected localized birthday placeholder');
  assert.ok(html.includes('id="profile-birthday-picker-btn"'), 'Expected calendar picker trigger button');
  assert.ok(html.includes('id="profile-age-display"'), 'Expected read-only #profile-age-display output');
  assert.ok(html.includes('id="profile-newsletter-bba"'), 'Expected #buybackafrica newsletter checkbox in profile');
  assert.ok(html.includes('id="profile-newsletter-absy"'), 'Expected A-B-Sy FABER Consulting newsletter checkbox in profile');
  assert.ok(html.includes('A-B-Sy FABER Consulting newsletter'), 'Expected exact A-B-Sy FABER Consulting newsletter label');
});

test('Localized birthday formats (en MM/DD/YYYY, de DD.MM.YYYY, fr/sw/it DD/MM/YYYY) normalize accurately', () => {
  const ref = new Date(Date.UTC(2026, 11, 23)); // 2026-12-23
  assert.equal(normalizeBirthdayToIso('07/31/1980', 'en'), '1980-07-31');
  assert.equal(normalizeBirthdayToIso('31/07/1980', 'en'), null); // month 31 invalid in en MM/DD/YYYY
  assert.equal(normalizeBirthdayToIso('31.07.1980', 'de'), '1980-07-31');
  assert.equal(normalizeBirthdayToIso('31/07/1980', 'fr'), '1980-07-31');
  assert.equal(normalizeBirthdayToIso('31/07/1980', 'sw'), '1980-07-31');
  assert.equal(normalizeBirthdayToIso('31/07/1980', 'it'), '1980-07-31');
  assert.equal(normalizeBirthdayToIso('1980-07-31', 'en'), '1980-07-31');

  const deParsed = parseBirthday('31.07.1980', ref, 'de');
  assert.equal(deParsed.valid, true);
  assert.equal(deParsed.birthday, '1980-07-31');
  assert.equal(deParsed.age, 46);

  const enParsed = parseBirthday('07/31/1980', ref, 'en');
  assert.equal(enParsed.valid, true);
  assert.equal(enParsed.birthday, '1980-07-31');
  assert.equal(enParsed.age, 46);
});

test('Legacy database without migration 0005 auto-adds birthday and newsletter columns and preserves legacy member age', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE accounts (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      country TEXT NOT NULL,
      age INTEGER,
      gender TEXT,
      occupation TEXT,
      preferred_language TEXT NOT NULL DEFAULT 'en',
      is_african_descent INTEGER NOT NULL DEFAULT 0,
      agrees_africa_must_be_defended INTEGER NOT NULL DEFAULT 1,
      email_verified INTEGER NOT NULL DEFAULT 0,
      email_verified_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE email_verifications (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const wrap = (sql, bound = []) => ({
    bind: (...p) => wrap(sql, p),
    first: async () => {
      const r = db.prepare(sql).get(...bound);
      return r === undefined ? null : r;
    },
    all: async () => ({ results: db.prepare(sql).all(...bound), success: true }),
    run: async () => ({ success: true, meta: { changes: Number(db.prepare(sql).run(...bound).changes || 0) } }),
  });

  const legacyEnv = makeEnv({
    DB: {
      prepare: (sql) => wrap(sql),
      batch: async (stmts) => Promise.all(stmts.map((s) => s.run())),
    },
  });

  // Register a new user against the legacy DB (before manual migration 0005)
  const reg = await callApi(legacyEnv, '/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Ousmane Sow',
      email: 'ousmane@example.com',
      password: 'StrongPassword123!',
      country: 'Senegal',
      birthday: birthdayForAge(33),
      gender: 'male',
      occupation: 'Architect',
      newsletterBuybackAfrica: true,
      newsletterAbsyFaber: true,
      agreesAfricaMustBeDefended: true,
    },
  });
  assert.equal(reg.status, 201);

  const ver = await callApi(legacyEnv, '/api/auth/verify-email', {
    method: 'POST',
    body: { email: 'ousmane@example.com', code: reg.data.verificationPreview.code },
  });
  assert.equal(ver.status, 200);
  assert.equal(ver.data.account.birthday, birthdayForAge(33));
  assert.equal(ver.data.account.age, 33);
  assert.equal(ver.data.account.newsletterBuybackAfrica, true);
  assert.equal(ver.data.account.newsletterAbsyFaber, true);
});





