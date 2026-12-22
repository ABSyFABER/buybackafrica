# #buybackafrica

**There is no political solution.**

Full-stack Cloudflare Workers application and landing website for **#buybackafrica** — the Countercyclical System founded by Abû Bakr Sy Faber to eradicate systemic poverty in Africa by keeping ownership and wealth directly inside African communities.

## Features

- **Inclusive Global Member Accounts with Mandatory Email Confirmation**: Open to people of all ethnic backgrounds worldwide who agree that for anyone to be free anywhere, Africa must be defended. Accounts remain inactive until the member confirms their email address via the emailed confirmation link or 6-digit code.
- **Direct Prosperity Proposal Intake**: Confirmed members can sign in to their account portal and submit practical, actionable proposals across four categories:
  1. **Should Be Improved** — what currently exists in Africa that should be improved
  2. **Better Implemented** — what could be better implemented in Africa
  3. **Should Be Built** — what should be built in Africa
  4. **Should Be Done** — what should be done in Africa to bring prosperity directly to the people
- **Strict Non-Political Policy**: Both client-side and server-side screening enforce that no political topics (political parties, elections, politicians, governments, coups, protests, or lobbying) are accepted.

## Project Structure

```text
.
├── index.html                 # Semantic HTML5 single-page site & Member Account Portal
├── css/
│   ├── tokens.css             # Matte-black, white, and restrained gold (#D4A938) tokens
│   └── styles.css             # Responsive layout, wireframe motifs, account portal & forms
├── js/
│   ├── account.js             # Frontend API client & client-side non-political policy mirror
│   └── main.js                # Scroll reveals, counters, donut chart, account & proposal UI
├── src/
│   ├── index.js               # Cloudflare Worker API router + Static Assets handler
│   └── lib/
│       ├── crypto.js          # Web Crypto PBKDF2 hashing, constant-time checks, tokens
│       ├── email.js           # Pluggable confirmation email dispatcher (Cloudflare / Resend / Brevo)
│       └── policy.js          # Authoritative non-political content policy engine
├── migrations/
│   ├── 0001_init.sql          # Initial D1 schema (accounts, verifications, sessions, submissions)
│   └── 0002_inclusive_pledge.sql # Inclusive membership conviction column
├── tests/
│   └── worker.test.mjs        # Automated API & policy test suite (`npm test`)
├── wrangler.jsonc             # Cloudflare Worker config (`DB`, `ASSETS`, observability, Workers Builds)
└── assets/
    ├── logos/                 # Official SVGs, favicon, OG image
    └── images/                # Optimized WebP & JPEG editorial photography
```

## Email Delivery Configuration

Confirmation emails and admin notifications are dispatched automatically by [`src/lib/email.js`](./src/lib/email.js). Whenever a user registers an account or submits a prosperity suggestion, a summary email with their details is sent to `ADMIN_NOTIFY_EMAIL` (`buybackafrica@proton.me` by default) with `Reply-To` set to the member's email address. The Worker is configured to send via **Resend** using the verified `absyfaberconsulting.de` domain:

1. **Resend** (configured default):
   - Variable `EMAIL_FROM` = `noreply@absyfaberconsulting.de` (configured in `wrangler.jsonc`)
   - Variable `EMAIL_FROM_NAME` = `#buybackafrica`
   - Variable `ADMIN_NOTIFY_EMAIL` = `buybackafrica@proton.me`
   - Secret `RESEND_API_KEY` (set via `wrangler secret put RESEND_API_KEY` or Cloudflare Dashboard)
2. **Brevo** (optional alternative):
   - Secret `BREVO_API_KEY`
   - Variable `EMAIL_FROM`
3. **Cloudflare Email Sending** (optional alternative):
   - `send_email` binding named `EMAIL`
   - Variable `EMAIL_FROM`

Until an email provider secret is configured, the Worker operates in transparent **Confirmation Preview Mode** (accounts still strictly require confirmation before sign-in or submitting proposals).

## Development & Testing

```bash
npm test
```
