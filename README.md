# #buybackafrica

**There is no political solution.**

Single-page landing website for **#buybackafrica** — the Countercyclical System founded by Abû Bakr Sy Faber to eradicate systemic poverty in Africa by keeping ownership and wealth directly inside African communities.

## Project Structure

```text
.
├── index.html                 # Semantic HTML5 single-page site (Sections 1–9)
├── css/
│   ├── tokens.css             # Matte-black, white, and restrained gold (#D4A938) tokens
│   └── styles.css             # Responsive mobile-first layout, wireframe motifs, animations
├── js/
│   ├── account.js             # Account creation stub (`createAccount(formData)`)
│   └── main.js                # Scroll reveals, animated counters, donut chart, signup UX
└── assets/
    ├── logos/                 # White-on-black, black-on-white, transparent SVGs, favicon, OG image
    └── images/                # Optimized WebP & JPEG editorial documentary photography
```

## Backend Integration

Member account submissions are handled by [`createAccount(formData)`](./js/account.js). Replace the simulated local stub inside `js/account.js` with your production API endpoint (`POST /v1/accounts`).

## Deployment

Static site published via Cloudflare Workers Static Assets (`index.html`, `css/`, `js/`, `assets/`).
