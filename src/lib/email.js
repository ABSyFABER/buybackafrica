/**
 * #buybackafrica — Transactional Email Verification Dispatcher
 * ============================================================
 * Supports:
 *   1. Resend REST API (env.RESEND_API_KEY + env.EMAIL_FROM)
 *   2. Brevo Transactional Email API (env.BREVO_API_KEY + env.EMAIL_FROM)
 *   3. Cloudflare Email Sending binding (env.EMAIL + env.EMAIL_FROM)
 *   4. Preview fallback when no provider secret is configured yet
 *      (still strictly requires the member to complete email confirmation).
 */

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getEmailDeliveryStatus(env) {
  const fromAddress = (env?.EMAIL_FROM || '').trim();
  const hasCloudflareBinding = Boolean(env?.EMAIL && typeof env.EMAIL.send === 'function');
  if ((env?.RESEND_API_KEY || '').trim() && fromAddress) {
    return {
      configured: true,
      provider: 'resend',
      bindingAttached: hasCloudflareBinding,
      fromConfigured: true,
    };
  }
  if ((env?.BREVO_API_KEY || '').trim() && fromAddress) {
    return {
      configured: true,
      provider: 'brevo',
      bindingAttached: hasCloudflareBinding,
      fromConfigured: true,
    };
  }
  if (hasCloudflareBinding && fromAddress) {
    return {
      configured: true,
      provider: 'cloudflare-email',
      bindingAttached: true,
      fromConfigured: true,
    };
  }
  return {
    configured: false,
    provider: 'preview',
    bindingAttached: hasCloudflareBinding,
    fromConfigured: Boolean(fromAddress),
  };
}

const CONFIRMATION_EMAIL_COPY = Object.freeze({
  en: {
    subject: (code) => `Confirm your #buybackafrica account — Code: ${code}`,
    tagline: 'There is no political solution.',
    greeting: (name) => `Hello ${name},`,
    greetingHtml: (safeName) => `Hello <strong>${safeName}</strong>,`,
    introText: (memberId) =>
      `Please confirm your email address to activate your #buybackafrica member account (${memberId}).\nOnce confirmed, you can sign in to submit practical, non-political proposals for what should be improved, better implemented, built, or done in Africa to bring prosperity directly to the people.`,
    introHtml: (safeMemberId) =>
      `Confirm your email address to activate your member account (<strong style="color:#D4A938;">${safeMemberId}</strong>). Once confirmed, you can submit practical, non-political ideas for what should be improved, better implemented, built, or done in Africa to bring prosperity directly to the people.`,
    linkLabel: 'Confirm using this link (expires in 24 hours):',
    ctaLabel: 'Confirm Email Address',
    codeLabelText: 'Or enter this 6-digit confirmation code on the website:',
    codeLabelHtml: 'Or enter your 6-digit confirmation code',
    expiryNote: 'This confirmation link and code expire in 24 hours.',
    ignoreNote: 'If you did not open an account with #buybackafrica, you can safely ignore this email.',
    ignoreHtml: (safeSupport) =>
      `If you did not create this account, you can safely ignore this message. Support: <a href="mailto:${safeSupport}" style="color:#C8C8C8;">${safeSupport}</a>`,
    questionsLabel: 'Questions:',
  },
  fr: {
    subject: (code) => `Confirmez votre compte #buybackafrica — Code : ${code}`,
    tagline: "Il n'y a pas de solution politique.",
    greeting: (name) => `Bonjour ${name},`,
    greetingHtml: (safeName) => `Bonjour <strong>${safeName}</strong>,`,
    introText: (memberId) =>
      `Veuillez confirmer votre adresse e-mail pour activer votre compte membre #buybackafrica (${memberId}).\nUne fois confirmé, vous pourrez vous connecter pour soumettre des propositions pratiques et apolitiques sur ce qui doit être amélioré, mieux mis en œuvre, construit ou fait en Afrique pour apporter la prospérité directement au peuple.`,
    introHtml: (safeMemberId) =>
      `Confirmez votre adresse e-mail pour activer votre compte membre (<strong style="color:#D4A938;">${safeMemberId}</strong>). Une fois confirmé, vous pourrez soumettre des idées pratiques et apolitiques sur ce qui doit être amélioré, mieux mis en œuvre, construit ou fait en Afrique pour apporter la prospérité directement au peuple.`,
    linkLabel: 'Confirmez via ce lien (valable 24 heures) :',
    ctaLabel: "Confirmer l'adresse e-mail",
    codeLabelText: 'Ou saisissez ce code de confirmation à 6 chiffres sur le site :',
    codeLabelHtml: 'Ou saisissez votre code de confirmation à 6 chiffres',
    expiryNote: 'Ce lien et ce code de confirmation expirent dans 24 heures.',
    ignoreNote: "Si vous n'avez pas ouvert de compte sur #buybackafrica, vous pouvez ignorer cet e-mail en toute sécurité.",
    ignoreHtml: (safeSupport) =>
      `Si vous n'avez pas créé ce compte, vous pouvez ignorer ce message en toute sécurité. Support : <a href="mailto:${safeSupport}" style="color:#C8C8C8;">${safeSupport}</a>`,
    questionsLabel: 'Questions :',
  },
  sw: {
    subject: (code) => `Thibitisha akaunti yako ya #buybackafrica — Msimbo: ${code}`,
    tagline: 'Hakuna suluhisho la kisiasa.',
    greeting: (name) => `Habari ${name},`,
    greetingHtml: (safeName) => `Habari <strong>${safeName}</strong>,`,
    introText: (memberId) =>
      `Tafadhali thibitisha anwani yako ya barua pepe ili kuwezesha akaunti yako ya mwanachama wa #buybackafrica (${memberId}).\nUkishathibitisha, unaweza kuingia na kuwasilisha mapendekezo ya vitendo yasiyo ya kisiasa kuhusu kile kinachopaswa kuboreshwa, kutekelezwa vizuri zaidi, kujengwa, au kufanywa barani Afrika ili kuleta ustawi moja kwa moja kwa wananchi.`,
    introHtml: (safeMemberId) =>
      `Thibitisha anwani yako ya barua pepe ili kuwezesha akaunti yako ya mwanachama (<strong style="color:#D4A938;">${safeMemberId}</strong>). Ukishathibitisha, unaweza kuwasilisha mawazo ya vitendo yasiyo ya kisiasa kuhusu kinachopaswa kuboreshwa, kutekelezwa bora zaidi, kujengwa, au kufanywa barani Afrika ili kuleta ustawi moja kwa moja kwa wananchi.`,
    linkLabel: 'Thibitisha kwa kutumia kiungo hiki (muda wake ni saa 24):',
    ctaLabel: 'Thibitisha Barua Pepe',
    codeLabelText: 'Au ingiza msimbo huu wa uthibitisho wa tarakimu 6 kwenye tovuti:',
    codeLabelHtml: 'Au ingiza msimbo wako wa uthibitisho wa tarakimu 6',
    expiryNote: 'Kiungo na msimbo huu wa uthibitisho huisha muda wake baada ya saa 24.',
    ignoreNote: 'Ikiwa hukufungua akaunti na #buybackafrica, unaweza kupuuza barua pepe hii kwa usalama.',
    ignoreHtml: (safeSupport) =>
      `Ikiwa hukuunda akaunti hii, unaweza kupuuza ujumbe huu kwa usalama. Msaada: <a href="mailto:${safeSupport}" style="color:#C8C8C8;">${safeSupport}</a>`,
    questionsLabel: 'Maswali:',
  },
  de: {
    subject: (code) => `Bestätige dein #buybackafrica-Konto — Code: ${code}`,
    tagline: 'Es gibt keine politische Lösung.',
    greeting: (name) => `Hallo ${name},`,
    greetingHtml: (safeName) => `Hallo <strong>${safeName}</strong>,`,
    introText: (memberId) =>
      `Bitte bestätige deine E-Mail-Adresse, um dein #buybackafrica-Mitgliedskonto (${memberId}) zu aktivieren.\nNach der Bestätigung kannst du dich anmelden und praktische, unpolitische Vorschläge einreichen, was in Afrika verbessert, besser umgesetzt, gebaut oder getan werden sollte, um Wohlstand direkt zu den Menschen zu bringen.`,
    introHtml: (safeMemberId) =>
      `Bestätige deine E-Mail-Adresse, um dein Mitgliedskonto (<strong style="color:#D4A938;">${safeMemberId}</strong>) zu aktivieren. Nach der Bestätigung kannst du praktische, unpolitische Ideen einreichen, was in Afrika verbessert, besser umgesetzt, gebaut oder getan werden sollte, um Wohlstand direkt zu den Menschen zu bringen.`,
    linkLabel: 'Über diesen Link bestätigen (24 Stunden gültig):',
    ctaLabel: 'E-Mail-Adresse bestätigen',
    codeLabelText: 'Oder gib diesen 6-stelligen Bestätigungscode auf der Website ein:',
    codeLabelHtml: 'Oder gib deinen 6-stelligen Bestätigungscode ein',
    expiryNote: 'Dieser Bestätigungslink und Code sind 24 Stunden gültig.',
    ignoreNote: 'Wenn du kein Konto bei #buybackafrica eröffnet hast, kannst du diese E-Mail einfach ignorieren.',
    ignoreHtml: (safeSupport) =>
      `Wenn du dieses Konto nicht erstellt hast, kannst du diese Nachricht einfach ignorieren. Support: <a href="mailto:${safeSupport}" style="color:#C8C8C8;">${safeSupport}</a>`,
    questionsLabel: 'Fragen:',
  },
  it: {
    subject: (code) => `Conferma il tuo account #buybackafrica — Codice: ${code}`,
    tagline: 'Non esiste una soluzione politica.',
    greeting: (name) => `Ciao ${name},`,
    greetingHtml: (safeName) => `Ciao <strong>${safeName}</strong>,`,
    introText: (memberId) =>
      `Conferma il tuo indirizzo email per attivare il tuo account membro #buybackafrica (${memberId}).\nUna volta confermato, potrai accedere per inviare proposte pratiche e apolitiche su ciò che dovrebbe essere migliorato, attuato meglio, costruito o fatto in Africa per portare prosperità direttamente alla popolazione.`,
    introHtml: (safeMemberId) =>
      `Conferma il tuo indirizzo email per attivare il tuo account membro (<strong style="color:#D4A938;">${safeMemberId}</strong>). Una volta confermato, potrai inviare idee pratiche e apolitiche su ciò che dovrebbe essere migliorato, attuato meglio, costruito o fatto in Africa per portare prosperità direttamente alla popolazione.`,
    linkLabel: 'Conferma tramite questo link (valido per 24 ore):',
    ctaLabel: 'Conferma indirizzo email',
    codeLabelText: 'Oppure inserisci questo codice di conferma a 6 cifre sul sito:',
    codeLabelHtml: 'Oppure inserisci il tuo codice di conferma a 6 cifre',
    expiryNote: 'Questo link e codice di conferma scadono tra 24 ore.',
    ignoreNote: 'Se non hai aperto un account con #buybackafrica, puoi ignorare tranquillamente questa email.',
    ignoreHtml: (safeSupport) =>
      `Se non hai creato questo account, puoi ignorare tranquillamente questo messaggio. Supporto: <a href="mailto:${safeSupport}" style="color:#C8C8C8;">${safeSupport}</a>`,
    questionsLabel: 'Domande:',
  },
});

function resolveEmailLanguage(language) {
  const base = String(language || 'en').trim().toLowerCase().split(/[-_]/)[0];
  return Object.prototype.hasOwnProperty.call(CONFIRMATION_EMAIL_COPY, base) ? base : 'en';
}

function buildConfirmationEmail({ fullName, memberId, verificationUrl, verificationCode, supportEmail, language }) {
  const lang = resolveEmailLanguage(language);
  const copy = CONFIRMATION_EMAIL_COPY[lang];
  const safeName = escapeHtml(fullName);
  const safeMemberId = escapeHtml(memberId);
  const safeUrl = escapeHtml(verificationUrl);
  const safeCode = escapeHtml(verificationCode);
  const safeSupport = escapeHtml(supportEmail || 'buybackafrica@proton.me');

  const subject = copy.subject(verificationCode);

  const text = [
    `#BUYBACKAFRICA — ${copy.tagline}`,
    ``,
    copy.greeting(fullName),
    ``,
    copy.introText(memberId),
    ``,
    copy.linkLabel,
    verificationUrl,
    ``,
    copy.codeLabelText,
    verificationCode,
    ``,
    copy.ignoreNote,
    `${copy.questionsLabel} ${supportEmail || 'buybackafrica@proton.me'}`,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="${lang}">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#0A0A0A;color:#FFFFFF;font-family:Montserrat,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0A0A0A;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#111111;border:1px solid #333333;padding:32px;">
          <tr>
            <td style="padding-bottom:18px;border-bottom:1px solid #2A2A2A;">
              <div style="font-size:22px;font-weight:800;letter-spacing:0.06em;color:#FFFFFF;">#BUYBACKAFRICA</div>
              <div style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#C8C8C8;margin-top:4px;">${escapeHtml(copy.tagline)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 0 16px 0;font-size:15px;line-height:1.65;color:#E5E5E5;">
              <p style="margin:0 0 14px 0;">${copy.greetingHtml(safeName)}</p>
              <p style="margin:0 0 14px 0;">
                ${copy.introHtml(safeMemberId)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0 24px 0;">
              <a href="${safeUrl}" style="display:inline-block;background-color:#D4A938;color:#0A0A0A;text-decoration:none;font-weight:800;font-size:13px;letter-spacing:0.14em;text-transform:uppercase;padding:14px 26px;">
                ${escapeHtml(copy.ctaLabel)}
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:18px;background-color:#000000;border:1px solid #D4A938;">
              <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#C8C8C8;margin-bottom:6px;">
                ${escapeHtml(copy.codeLabelHtml)}
              </div>
              <div style="font-size:28px;font-weight:900;letter-spacing:0.28em;color:#D4A938;">
                ${safeCode}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding-top:20px;font-size:12px;line-height:1.6;color:#949494;">
              <p style="margin:0 0 8px 0;">${escapeHtml(copy.expiryNote)}</p>
              <p style="margin:0;">${copy.ignoreHtml(safeSupport)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html, language: lang };
}

function formatGenderLabel(gender) {
  const normalized = String(gender || '').trim().toLowerCase();
  if (normalized === 'male') return 'Male';
  if (normalized === 'female') return 'Female';
  if (normalized === 'prefer_not_to_say') return 'Prefer not to say';
  return 'Not specified';
}

function formatUtcTimestamp(isoString) {
  if (!isoString) return 'Unknown';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  return d.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

function formatNewslettersLabel(newsletterBuybackAfrica, newsletterAbsyFaber) {
  const optedIn = [];
  if (newsletterBuybackAfrica) optedIn.push('#buybackafrica newsletter');
  if (newsletterAbsyFaber) optedIn.push('A-B-Sy FABER Consulting newsletter');
  return optedIn.length > 0 ? optedIn.join(', ') : 'None';
}

function buildAdminRegistrationEmail({
  memberId,
  fullName,
  email,
  country,
  birthday,
  age,
  gender,
  occupation,
  newsletterBuybackAfrica,
  newsletterAbsyFaber,
  agreesAfricaMustBeDefended,
  createdAt,
  isUpdate,
  adminUrl,
}) {
  const genderLabel = formatGenderLabel(gender);
  const birthdayDisplay = String(birthday || '').trim() || 'Not specified';
  const ageDisplay = age !== null && age !== undefined && age !== '' ? String(age) : 'Not specified';
  const occupationDisplay = String(occupation || '').trim() || 'Not specified';
  const countryDisplay = String(country || '').trim() || 'Not specified';
  const newslettersDisplay = formatNewslettersLabel(newsletterBuybackAfrica, newsletterAbsyFaber);
  const registeredAt = formatUtcTimestamp(createdAt);
  const registrationType = isUpdate ? 'Updated unconfirmed registration' : 'New account';
  const pledgeLabel = agreesAfricaMustBeDefended
    ? 'Yes — "For anyone to be free anywhere, Africa must be defended."'
    : 'No';
  const dashboardUrl = adminUrl || 'https://buybackafrica.buildandprotect.workers.dev/admin';

  const subject = isUpdate
    ? `Updated Pending #buybackafrica Registration — ${fullName} (${countryDisplay})`
    : `New #buybackafrica Member Registration — ${fullName} (${countryDisplay})`;

  const text = [
    `#BUYBACKAFRICA — ${isUpdate ? 'Updated Pending Member Registration' : 'New Member Registration'}`,
    ``,
    `A user has registered an account on #buybackafrica:`,
    ``,
    `Full Name:         ${fullName}`,
    `Email Address:     ${email}`,
    `Member ID:         ${memberId}`,
    `Country:           ${countryDisplay}`,
    `Birthday:          ${birthdayDisplay}`,
    `Age (Calculated):  ${ageDisplay}`,
    `Gender:            ${genderLabel}`,
    `Occupation:        ${occupationDisplay}`,
    `Newsletters:       ${newslettersDisplay}`,
    `Conviction Pledge: ${pledgeLabel}`,
    `Registration Type: ${registrationType}`,
    `Email Status:      Pending email confirmation`,
    `Registered At:     ${registeredAt}`,
    ``,
    `You can reply directly to this email to contact ${fullName}.`,
    `Admin Dashboard: ${dashboardUrl}`,
  ].join('\n');

  const safeName = escapeHtml(fullName);
  const safeEmail = escapeHtml(email);
  const safeMemberId = escapeHtml(memberId);
  const safeCountry = escapeHtml(countryDisplay);
  const safeBirthday = escapeHtml(birthdayDisplay);
  const safeAge = escapeHtml(ageDisplay);
  const safeGender = escapeHtml(genderLabel);
  const safeOccupation = escapeHtml(occupationDisplay);
  const safeNewsletters = escapeHtml(newslettersDisplay);
  const safePledge = escapeHtml(pledgeLabel);
  const safeType = escapeHtml(registrationType);
  const safeRegisteredAt = escapeHtml(registeredAt);
  const safeDashboardUrl = escapeHtml(dashboardUrl);
  const headingText = isUpdate ? 'Updated Pending Registration' : 'New Member Registration';

  const row = (label, valueHtml) => `
            <tr>
              <td style="padding:10px 12px;border-bottom:1px solid #242424;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#9E9E9E;width:38%;vertical-align:top;">
                ${label}
              </td>
              <td style="padding:10px 12px;border-bottom:1px solid #242424;font-size:14px;color:#FFFFFF;font-weight:600;vertical-align:top;">
                ${valueHtml}
              </td>
            </tr>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#0A0A0A;color:#FFFFFF;font-family:Montserrat,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0A0A0A;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#111111;border:1px solid #333333;padding:32px;">
          <tr>
            <td style="padding-bottom:18px;border-bottom:1px solid #2A2A2A;">
              <div style="font-size:22px;font-weight:800;letter-spacing:0.06em;color:#FFFFFF;">#BUYBACKAFRICA</div>
              <div style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#D4A938;margin-top:6px;">${headingText}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 0 14px 0;font-size:14px;line-height:1.6;color:#E5E5E5;">
              A member has registered an account on <strong>#buybackafrica</strong>. Here are their submitted details:
            </td>
          </tr>
          <tr>
            <td>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#000000;border:1px solid #2A2A2A;border-collapse:collapse;">
                ${row('Full Name', safeName)}
                ${row('Email', `<a href="mailto:${safeEmail}" style="color:#D4A938;text-decoration:none;">${safeEmail}</a>`)}
                ${row('Member ID', `<span style="color:#D4A938;">${safeMemberId}</span>`)}
                ${row('Country', safeCountry)}
                ${row('Birthday', safeBirthday)}
                ${row('Age', safeAge)}
                ${row('Gender', safeGender)}
                ${row('Occupation', safeOccupation)}
                ${row('Newsletters', safeNewsletters)}
                ${row('Conviction', safePledge)}
                ${row('Type', safeType)}
                ${row('Email Status', 'Pending email confirmation')}
                ${row('Registered At', safeRegisteredAt)}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 0 8px 0;">
              <a href="${safeDashboardUrl}" style="display:inline-block;background-color:#D4A938;color:#0A0A0A;text-decoration:none;font-weight:800;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;padding:12px 22px;">
                Open Admin Dashboard
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding-top:16px;font-size:12px;line-height:1.6;color:#949494;">
              Reply directly to this email to reach ${safeName} at <a href="mailto:${safeEmail}" style="color:#C8C8C8;">${safeEmail}</a>.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

async function dispatchEmailViaProvider(env, status, { to, toName, replyTo, subject, html, text }) {
  const fromAddress = (env?.EMAIL_FROM || '').trim();
  const fromName = (env?.EMAIL_FROM_NAME || '#buybackafrica').trim();

  if (status.provider === 'cloudflare-email') {
    const result = await env.EMAIL.send({
      to,
      from: { email: fromAddress, name: fromName },
      replyTo,
      subject,
      html,
      text,
    });
    return {
      delivered: true,
      mode: 'email',
      provider: 'cloudflare-email',
      messageId: result?.messageId || null,
    };
  }

  if (status.provider === 'resend') {
    const apiKey = (env.RESEND_API_KEY || '').trim();
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${fromName} <${fromAddress}>`,
        to: [to],
        reply_to: replyTo,
        subject,
        html,
        text,
      }),
    });

    const resText = await res.text().catch(() => '');
    let resJson = null;
    try {
      resJson = resText ? JSON.parse(resText) : null;
    } catch {
      resJson = null;
    }

    if (!res.ok) {
      const error = new Error(resJson?.message || resText.slice(0, 300) || `HTTP ${res.status}`);
      error.provider = 'resend';
      error.status = res.status;
      error.errorName = resJson?.name || null;
      throw error;
    }

    return {
      delivered: true,
      mode: 'email',
      provider: 'resend',
      messageId: resJson?.id || null,
    };
  }

  if (status.provider === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: fromName, email: fromAddress },
        to: [{ email: to, name: toName || to }],
        replyTo: { email: replyTo, name: toName || fromName },
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const error = new Error(errText.slice(0, 300) || `HTTP ${res.status}`);
      error.provider = 'brevo';
      error.status = res.status;
      throw error;
    }

    return { delivered: true, mode: 'email', provider: 'brevo', messageId: null };
  }

  return { delivered: false, mode: 'preview', provider: 'preview' };
}

/**
 * Dispatches an email confirmation message via the configured provider.
 * Uses Resend (env.RESEND_API_KEY + env.EMAIL_FROM) when configured.
 */
export async function sendVerificationEmail(env, payload) {
  const status = getEmailDeliveryStatus(env);
  const fromAddress = (env?.EMAIL_FROM || '').trim();
  const supportEmail = (env?.SUPPORT_EMAIL || 'buybackafrica@proton.me').trim();
  const content = buildConfirmationEmail({ ...payload, supportEmail });

  if (!status.configured) {
    console.log(
      JSON.stringify({
        event: 'email_verification_preview',
        recipient: payload.email,
        memberId: payload.memberId,
        language: content.language,
        bindingAttached: status.bindingAttached,
        fromConfigured: status.fromConfigured,
        note: 'Set RESEND_API_KEY (or BREVO_API_KEY / Cloudflare Email Sending) and EMAIL_FROM for live inbox delivery.',
      })
    );
    return {
      delivered: false,
      mode: 'preview',
      provider: 'preview',
      language: content.language,
    };
  }

  try {
    const result = await dispatchEmailViaProvider(env, status, {
      to: payload.email,
      toName: payload.fullName,
      replyTo: supportEmail,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });

    console.log(
      JSON.stringify({
        event: 'email_verification_sent',
        provider: result.provider,
        recipient: payload.email,
        memberId: payload.memberId,
        language: content.language,
        messageId: result.messageId || null,
      })
    );
    return { ...result, language: content.language };
  } catch (err) {
    if (status.provider === 'cloudflare-email') {
      const code = err?.code || null;
      const message = err instanceof Error ? err.message : String(err);
      console.error(
        JSON.stringify({
          event: 'cloudflare_email_send_failed',
          code,
          recipient: payload.email,
          from: fromAddress,
          error: message,
        })
      );
      if (code === 'E_RECIPIENT_PLAN_RESTRICTED') {
        const e = new Error(
          'Email delivery is restricted to verified addresses on the current Cloudflare Workers Free plan. Upgrade to Workers Paid or verify this address in Cloudflare Email Routing.'
        );
        e.isEmailDeliveryError = true;
        e.code = code;
        throw e;
      }
      if (code === 'E_SENDER_NOT_VERIFIED') {
        const e = new Error(
          'The sender domain is not yet verified for Cloudflare Email Sending. Complete domain onboarding in Cloudflare Email Service.'
        );
        e.isEmailDeliveryError = true;
        e.code = code;
        throw e;
      }
      const e = new Error('Unable to send confirmation email via Cloudflare Email Service right now. Please try again shortly.');
      e.isEmailDeliveryError = true;
      e.code = code || 'EMAIL_DELIVERY_FAILED';
      throw e;
    }

    if (status.provider === 'resend') {
      const errorName = err?.errorName || null;
      const errorMessage = err instanceof Error ? err.message : String(err);
      console.error(
        JSON.stringify({
          event: 'resend_email_send_failed',
          provider: 'resend',
          status: err?.status || null,
          errorName,
          recipient: payload.email,
          from: fromAddress,
          error: errorMessage,
        })
      );
      const e = new Error(
        err?.status
          ? 'Unable to send confirmation email right now. Please try again shortly.'
          : 'Unable to reach the email delivery service right now. Please try again shortly.'
      );
      e.isEmailDeliveryError = true;
      e.code = errorName === 'validation_error' ? 'EMAIL_PROVIDER_CONFIG_ERROR' : 'EMAIL_DELIVERY_FAILED';
      throw e;
    }

    if (status.provider === 'brevo') {
      console.error(
        JSON.stringify({
          event: 'email_verification_failed',
          provider: 'brevo',
          status: err?.status || null,
          error: err instanceof Error ? err.message : String(err),
        })
      );
      throw new Error('Unable to send confirmation email right now. Please try again shortly.');
    }

    throw err;
  }
}

/**
 * Sends a registration notification email to buybackafrica@proton.me (or env.ADMIN_NOTIFY_EMAIL)
 * containing the newly registered user's details.
 * Never throws so an admin notification failure cannot block member registration.
 */
export async function sendAdminRegistrationNotification(env, payload) {
  const status = getEmailDeliveryStatus(env);
  const adminEmail = (env?.ADMIN_NOTIFY_EMAIL || env?.SUPPORT_EMAIL || 'buybackafrica@proton.me').trim();
  const fromAddress = (env?.EMAIL_FROM || '').trim();

  if (!adminEmail) {
    return { delivered: false, mode: 'skipped', provider: status.provider };
  }

  if (!status.configured) {
    console.log(
      JSON.stringify({
        event: 'admin_registration_notification_preview',
        recipient: adminEmail,
        memberId: payload.memberId,
        memberEmail: payload.email,
      })
    );
    return { delivered: false, mode: 'preview', provider: 'preview' };
  }

  const content = buildAdminRegistrationEmail(payload);

  try {
    const result = await dispatchEmailViaProvider(env, status, {
      to: adminEmail,
      toName: '#buybackafrica Admin',
      replyTo: payload.email,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });

    console.log(
      JSON.stringify({
        event: 'admin_registration_notification_sent',
        provider: result.provider,
        recipient: adminEmail,
        memberId: payload.memberId,
        memberEmail: payload.email,
        messageId: result.messageId || null,
      })
    );
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(
      JSON.stringify({
        event: 'admin_registration_notification_failed',
        provider: status.provider,
        status: err?.status || null,
        errorName: err?.errorName || null,
        recipient: adminEmail,
        from: fromAddress,
        memberId: payload.memberId,
        error: message,
      })
    );
    return {
      delivered: false,
      mode: 'error',
      provider: status.provider,
      error: message,
    };
  }
}

function formatMultilineHtml(value) {
  return escapeHtml(value).replace(/\r\n|\r|\n/g, '<br />');
}

function buildAdminSubmissionEmail({
  referenceCode,
  categoryLabel,
  title,
  region,
  sector,
  description,
  directImpact,
  createdAt,
  authorName,
  authorEmail,
  authorMemberId,
  authorCountry,
  authorOccupation,
  adminUrl,
}) {
  const submittedAt = formatUtcTimestamp(createdAt);
  const dashboardUrl = adminUrl || 'https://buybackafrica.buildandprotect.workers.dev/admin';
  const occupationDisplay = String(authorOccupation || '').trim() || 'Not specified';
  const authorCountryDisplay = String(authorCountry || '').trim() || 'Not specified';

  const subject = `New #buybackafrica Suggestion [${referenceCode}] — ${title}`;

  const text = [
    `#BUYBACKAFRICA — New Prosperity Suggestion Submitted`,
    ``,
    `Reference:    ${referenceCode}`,
    `Category:     ${categoryLabel}`,
    `Title:        ${title}`,
    `Region:       ${region}`,
    `Sector:       ${sector}`,
    `Submitted At: ${submittedAt}`,
    ``,
    `--- Practical Proposal ---`,
    description,
    ``,
    `--- Direct Impact for the People ---`,
    directImpact,
    ``,
    `--- Submitted By ---`,
    `Full Name:    ${authorName}`,
    `Email:        ${authorEmail}`,
    `Member ID:    ${authorMemberId}`,
    `Country:      ${authorCountryDisplay}`,
    `Occupation:   ${occupationDisplay}`,
    ``,
    `You can reply directly to this email to contact ${authorName}.`,
    `Admin Dashboard: ${dashboardUrl}`,
  ].join('\n');

  const safeRef = escapeHtml(referenceCode);
  const safeCategory = escapeHtml(categoryLabel);
  const safeTitle = escapeHtml(title);
  const safeRegion = escapeHtml(region);
  const safeSector = escapeHtml(sector);
  const safeDescriptionHtml = formatMultilineHtml(description);
  const safeImpactHtml = formatMultilineHtml(directImpact);
  const safeSubmittedAt = escapeHtml(submittedAt);
  const safeAuthorName = escapeHtml(authorName);
  const safeAuthorEmail = escapeHtml(authorEmail);
  const safeAuthorMemberId = escapeHtml(authorMemberId);
  const safeAuthorCountry = escapeHtml(authorCountryDisplay);
  const safeAuthorOccupation = escapeHtml(occupationDisplay);
  const safeDashboardUrl = escapeHtml(dashboardUrl);

  const row = (label, valueHtml) => `
            <tr>
              <td style="padding:10px 12px;border-bottom:1px solid #242424;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#9E9E9E;width:36%;vertical-align:top;">
                ${label}
              </td>
              <td style="padding:10px 12px;border-bottom:1px solid #242424;font-size:14px;color:#FFFFFF;font-weight:600;vertical-align:top;">
                ${valueHtml}
              </td>
            </tr>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#0A0A0A;color:#FFFFFF;font-family:Montserrat,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0A0A0A;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#111111;border:1px solid #333333;padding:32px;">
          <tr>
            <td style="padding-bottom:18px;border-bottom:1px solid #2A2A2A;">
              <div style="font-size:22px;font-weight:800;letter-spacing:0.06em;color:#FFFFFF;">#BUYBACKAFRICA</div>
              <div style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#D4A938;margin-top:6px;">New Prosperity Suggestion</div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 0 12px 0;">
              <div style="font-size:18px;font-weight:800;color:#FFFFFF;line-height:1.35;">${safeTitle}</div>
              <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#D4A938;margin-top:6px;">${safeRef} &middot; ${safeCategory}</div>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom:18px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#000000;border:1px solid #2A2A2A;border-collapse:collapse;">
                ${row('Reference', `<span style="color:#D4A938;">${safeRef}</span>`)}
                ${row('Category', safeCategory)}
                ${row('Region', safeRegion)}
                ${row('Sector', safeSector)}
                ${row('Submitted At', safeSubmittedAt)}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom:16px;">
              <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#D4A938;margin-bottom:8px;">Practical Proposal</div>
              <div style="background-color:#000000;border:1px solid #2A2A2A;padding:16px;font-size:14px;line-height:1.65;color:#E5E5E5;">
                ${safeDescriptionHtml}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom:20px;">
              <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#D4A938;margin-bottom:8px;">Direct Impact for the People</div>
              <div style="background-color:#000000;border:1px solid #2A2A2A;padding:16px;font-size:14px;line-height:1.65;color:#E5E5E5;">
                ${safeImpactHtml}
              </div>
            </td>
          </tr>
          <tr>
            <td>
              <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#9E9E9E;margin-bottom:8px;">Submitted By</div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#000000;border:1px solid #2A2A2A;border-collapse:collapse;">
                ${row('Full Name', safeAuthorName)}
                ${row('Email', `<a href="mailto:${safeAuthorEmail}" style="color:#D4A938;text-decoration:none;">${safeAuthorEmail}</a>`)}
                ${row('Member ID', `<span style="color:#D4A938;">${safeAuthorMemberId}</span>`)}
                ${row('Country', safeAuthorCountry)}
                ${row('Occupation', safeAuthorOccupation)}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 0 8px 0;">
              <a href="${safeDashboardUrl}" style="display:inline-block;background-color:#D4A938;color:#0A0A0A;text-decoration:none;font-weight:800;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;padding:12px 22px;">
                Open Admin Dashboard
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding-top:16px;font-size:12px;line-height:1.6;color:#949494;">
              Reply directly to this email to reach ${safeAuthorName} at <a href="mailto:${safeAuthorEmail}" style="color:#C8C8C8;">${safeAuthorEmail}</a>.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

/**
 * Sends a notification email to buybackafrica@proton.me (or env.ADMIN_NOTIFY_EMAIL)
 * whenever a member submits a prosperity suggestion/proposal.
 * Never throws so an admin notification failure cannot block proposal submission.
 */
export async function sendAdminSubmissionNotification(env, payload) {
  const status = getEmailDeliveryStatus(env);
  const adminEmail = (env?.ADMIN_NOTIFY_EMAIL || env?.SUPPORT_EMAIL || 'buybackafrica@proton.me').trim();
  const fromAddress = (env?.EMAIL_FROM || '').trim();

  if (!adminEmail) {
    return { delivered: false, mode: 'skipped', provider: status.provider };
  }

  if (!status.configured) {
    console.log(
      JSON.stringify({
        event: 'admin_submission_notification_preview',
        recipient: adminEmail,
        referenceCode: payload.referenceCode,
        memberId: payload.authorMemberId,
        memberEmail: payload.authorEmail,
      })
    );
    return { delivered: false, mode: 'preview', provider: 'preview' };
  }

  const content = buildAdminSubmissionEmail(payload);

  try {
    const result = await dispatchEmailViaProvider(env, status, {
      to: adminEmail,
      toName: '#buybackafrica Admin',
      replyTo: payload.authorEmail,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });

    console.log(
      JSON.stringify({
        event: 'admin_submission_notification_sent',
        provider: result.provider,
        recipient: adminEmail,
        referenceCode: payload.referenceCode,
        memberId: payload.authorMemberId,
        memberEmail: payload.authorEmail,
        messageId: result.messageId || null,
      })
    );
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(
      JSON.stringify({
        event: 'admin_submission_notification_failed',
        provider: status.provider,
        status: err?.status || null,
        errorName: err?.errorName || null,
        recipient: adminEmail,
        from: fromAddress,
        referenceCode: payload.referenceCode,
        memberId: payload.authorMemberId,
        error: message,
      })
    );
    return {
      delivered: false,
      mode: 'error',
      provider: status.provider,
      error: message,
    };
  }
}
