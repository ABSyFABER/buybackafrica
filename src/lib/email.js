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

function buildConfirmationEmail({ fullName, memberId, verificationUrl, verificationCode, supportEmail }) {
  const safeName = escapeHtml(fullName);
  const safeMemberId = escapeHtml(memberId);
  const safeUrl = escapeHtml(verificationUrl);
  const safeCode = escapeHtml(verificationCode);
  const safeSupport = escapeHtml(supportEmail || 'buybackafrica@proton.me');

  const subject = `Confirm your #buybackafrica account — Code: ${verificationCode}`;

  const text = [
    `#BUYBACKAFRICA — There is no political solution.`,
    ``,
    `Hello ${fullName},`,
    ``,
    `Please confirm your email address to activate your #buybackafrica member account (${memberId}).`,
    `Once confirmed, you can sign in to submit practical, non-political proposals for what should be improved, better implemented, built, or done in Africa to bring prosperity directly to the people.`,
    ``,
    `Confirm using this link (expires in 24 hours):`,
    verificationUrl,
    ``,
    `Or enter this 6-digit confirmation code on the website:`,
    verificationCode,
    ``,
    `If you did not open an account with #buybackafrica, you can safely ignore this email.`,
    `Questions: ${supportEmail || 'buybackafrica@proton.me'}`,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#0A0A0A;color:#FFFFFF;font-family:Montserrat,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0A0A0A;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#111111;border:1px solid #333333;padding:32px;">
          <tr>
            <td style="padding-bottom:18px;border-bottom:1px solid #2A2A2A;">
              <div style="font-size:22px;font-weight:800;letter-spacing:0.06em;color:#FFFFFF;">#BUYBACKAFRICA</div>
              <div style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#C8C8C8;margin-top:4px;">There is no political solution.</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 0 16px 0;font-size:15px;line-height:1.65;color:#E5E5E5;">
              <p style="margin:0 0 14px 0;">Hello <strong>${safeName}</strong>,</p>
              <p style="margin:0 0 14px 0;">
                Confirm your email address to activate your member account (<strong style="color:#D4A938;">${safeMemberId}</strong>).
                Once confirmed, you can submit practical, non-political ideas for what should be improved, better implemented, built, or done in Africa to bring prosperity directly to the people.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0 24px 0;">
              <a href="${safeUrl}" style="display:inline-block;background-color:#D4A938;color:#0A0A0A;text-decoration:none;font-weight:800;font-size:13px;letter-spacing:0.14em;text-transform:uppercase;padding:14px 26px;">
                Confirm Email Address
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:18px;background-color:#000000;border:1px solid #D4A938;">
              <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#C8C8C8;margin-bottom:6px;">
                Or enter your 6-digit confirmation code
              </div>
              <div style="font-size:28px;font-weight:900;letter-spacing:0.28em;color:#D4A938;">
                ${safeCode}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding-top:20px;font-size:12px;line-height:1.6;color:#949494;">
              <p style="margin:0 0 8px 0;">This confirmation link and code expire in 24 hours.</p>
              <p style="margin:0;">If you did not create this account, you can safely ignore this message. Support: <a href="mailto:${safeSupport}" style="color:#C8C8C8;">${safeSupport}</a></p>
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
 * Dispatches an email confirmation message via the configured provider.
 * Uses Resend (env.RESEND_API_KEY + env.EMAIL_FROM) when configured.
 */
export async function sendVerificationEmail(env, payload) {
  const status = getEmailDeliveryStatus(env);
  const fromAddress = (env?.EMAIL_FROM || '').trim();
  const fromName = (env?.EMAIL_FROM_NAME || '#buybackafrica').trim();
  const supportEmail = (env?.SUPPORT_EMAIL || 'buybackafrica@proton.me').trim();
  const content = buildConfirmationEmail({ ...payload, supportEmail });

  if (!status.configured) {
    console.log(
      JSON.stringify({
        event: 'email_verification_preview',
        recipient: payload.email,
        memberId: payload.memberId,
        bindingAttached: status.bindingAttached,
        fromConfigured: status.fromConfigured,
        note: 'Set RESEND_API_KEY (or BREVO_API_KEY / Cloudflare Email Sending) and EMAIL_FROM for live inbox delivery.',
      })
    );
    return {
      delivered: false,
      mode: 'preview',
      provider: 'preview',
    };
  }

  if (status.provider === 'cloudflare-email') {
    try {
      const result = await env.EMAIL.send({
        to: payload.email,
        from: { email: fromAddress, name: fromName },
        replyTo: supportEmail,
        subject: content.subject,
        html: content.html,
        text: content.text,
      });
      console.log(
        JSON.stringify({
          event: 'email_verification_sent',
          provider: 'cloudflare-email',
          recipient: payload.email,
          memberId: payload.memberId,
          messageId: result?.messageId || null,
        })
      );
      return { delivered: true, mode: 'email', provider: 'cloudflare-email' };
    } catch (err) {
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
  }

  if (status.provider === 'resend') {
    const apiKey = (env.RESEND_API_KEY || '').trim();
    let res;
    try {
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${fromName} <${fromAddress}>`,
          to: [payload.email],
          reply_to: supportEmail,
          subject: content.subject,
          html: content.html,
          text: content.text,
        }),
      });
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'resend_email_send_failed',
          recipient: payload.email,
          from: fromAddress,
          error: err instanceof Error ? err.message : String(err),
        })
      );
      const e = new Error('Unable to reach the email delivery service right now. Please try again shortly.');
      e.isEmailDeliveryError = true;
      e.code = 'EMAIL_DELIVERY_FAILED';
      throw e;
    }

    const resText = await res.text().catch(() => '');
    let resJson = null;
    try {
      resJson = resText ? JSON.parse(resText) : null;
    } catch {
      resJson = null;
    }

    if (!res.ok) {
      const errorName = resJson?.name || null;
      const errorMessage = resJson?.message || resText.slice(0, 300);
      console.error(
        JSON.stringify({
          event: 'resend_email_send_failed',
          provider: 'resend',
          status: res.status,
          errorName,
          recipient: payload.email,
          from: fromAddress,
          error: errorMessage,
        })
      );
      const e = new Error('Unable to send confirmation email right now. Please try again shortly.');
      e.isEmailDeliveryError = true;
      e.code = errorName === 'validation_error' ? 'EMAIL_PROVIDER_CONFIG_ERROR' : 'EMAIL_DELIVERY_FAILED';
      throw e;
    }

    console.log(
      JSON.stringify({
        event: 'email_verification_sent',
        provider: 'resend',
        recipient: payload.email,
        memberId: payload.memberId,
        messageId: resJson?.id || null,
      })
    );

    return { delivered: true, mode: 'email', provider: 'resend', messageId: resJson?.id || null };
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
        to: [{ email: payload.email, name: payload.fullName }],
        replyTo: { email: supportEmail, name: fromName },
        subject: content.subject,
        htmlContent: content.html,
        textContent: content.text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error(
        JSON.stringify({
          event: 'email_verification_failed',
          provider: 'brevo',
          status: res.status,
          error: errText.slice(0, 300),
        })
      );
      throw new Error('Unable to send confirmation email right now. Please try again shortly.');
    }

    return { delivered: true, mode: 'email', provider: 'brevo' };
  }

  return { delivered: false, mode: 'preview', provider: 'preview' };
}
