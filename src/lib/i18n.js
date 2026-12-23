/**
 * #buybackafrica — Cloudflare Workers Edge Localization (HTMLRewriter)
 * ====================================================================
 * Serves pre-localized HTML at the edge for /fr, /sw, /de, /it (and /?lang=...)
 * using the single index.html and static /i18n/<lang>.json dictionaries via env.ASSETS.
 * Keeps Worker bundle tiny and eliminates client-side flash of untranslated text.
 */

export const SUPPORTED_LANGS = Object.freeze(['en', 'fr', 'sw', 'de', 'it']);
export const NON_DEFAULT_LANGS = Object.freeze(['fr', 'sw', 'de', 'it']);

const dictCache = new Map();
const regionDisplayNamesCache = new Map();

export function normalizeLanguage(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return null;
  const base = raw.split(/[-_]/)[0];
  return SUPPORTED_LANGS.includes(base) ? base : null;
}

export function extractPathLanguage(pathname) {
  const match = String(pathname || '').match(/^\/(fr|sw|de|it)\/?$/i);
  return match ? match[1].toLowerCase() : null;
}

export function parseAcceptLanguage(headerValue) {
  if (!headerValue) return null;
  const parts = String(headerValue)
    .split(',')
    .map((segment) => {
      const [langPart, ...params] = segment.trim().split(';');
      let q = 1;
      for (const p of params) {
        const m = p.trim().match(/^q=([0-9.]+)$/i);
        if (m) q = Number(m[1]);
      }
      return { lang: normalizeLanguage(langPart), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((entry) => entry.lang && entry.q > 0)
    .sort((a, b) => b.q - a.q);

  return parts.length > 0 ? parts[0].lang : null;
}

function parseLangCookie(request) {
  const header = request?.headers?.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === 'bba_lang') {
      return normalizeLanguage(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function detectRequestLanguage(request, explicitLang) {
  return (
    normalizeLanguage(explicitLang) ||
    normalizeLanguage(request?.headers?.get('X-BBA-Lang')) ||
    parseLangCookie(request) ||
    parseAcceptLanguage(request?.headers?.get('Accept-Language')) ||
    'en'
  );
}

export function lookupTranslation(dict, key) {
  if (!dict || !key) return undefined;
  const parts = String(key).split('.');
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

function getRegionDisplayNames(lang) {
  if (regionDisplayNamesCache.has(lang)) {
    return regionDisplayNamesCache.get(lang);
  }
  let dn = null;
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      dn = new Intl.DisplayNames([lang], { type: 'region' });
    }
  } catch {
    dn = null;
  }
  regionDisplayNamesCache.set(lang, dn);
  return dn;
}

export async function loadLocaleDict(env, requestUrl, lang) {
  const normalized = normalizeLanguage(lang);
  if (!normalized || normalized === 'en') return null;
  if (dictCache.has(normalized)) {
    return dictCache.get(normalized);
  }
  if (!env?.ASSETS || typeof env.ASSETS.fetch !== 'function') {
    return null;
  }

  const dictUrl = new URL(`/i18n/${normalized}.json`, requestUrl);
  const res = await env.ASSETS.fetch(new Request(dictUrl.toString(), { method: 'GET' }));
  if (!res.ok) return null;

  const json = await res.json();
  dictCache.set(normalized, json);
  return json;
}

function escapeHtmlText(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlAttr(str) {
  return escapeHtmlText(str).replace(/"/g, '&quot;');
}

/**
 * Fallback string-based HTML localization used only in non-Workers test runtimes
 * where Cloudflare's native global HTMLRewriter is unavailable.
 */
function fallbackRewriteHtml(html, dict, lang, origin) {
  const canonicalUrl = lang === 'en' ? `${origin}/` : `${origin}/${lang}`;
  const desc = lookupTranslation(dict, 'meta.description');
  const ogLocale = lookupTranslation(dict, 'meta.ogLocale');
  const ogImageAlt = lookupTranslation(dict, 'meta.ogImageAlt');
  const dn = getRegionDisplayNames(lang);

  let out = html.replace(/<html\s+lang="[^"]*"/i, `<html lang="${lang}"`);

  if (desc) {
    const safeDesc = escapeHtmlAttr(desc);
    out = out.replace(
      /(<meta\s+name="description"[\s\S]*?content=")[^"]*(")/i,
      `$1${safeDesc}$2`
    );
    out = out.replace(
      /(<meta\s+property="og:description"[\s\S]*?content=")[^"]*(")/i,
      `$1${safeDesc}$2`
    );
    out = out.replace(
      /(<meta\s+name="twitter:description"[\s\S]*?content=")[^"]*(")/i,
      `$1${safeDesc}$2`
    );
  }
  if (ogLocale) {
    out = out.replace(
      /(<meta\s+property="og:locale"\s+content=")[^"]*(")/i,
      `$1${escapeHtmlAttr(ogLocale)}$2`
    );
  }
  if (ogImageAlt) {
    const safeAlt = escapeHtmlAttr(ogImageAlt);
    out = out.replace(
      /(<meta\s+property="og:image:alt"\s+content=")[^"]*(")/i,
      `$1${safeAlt}$2`
    );
    out = out.replace(
      /(<meta\s+name="twitter:image:alt"\s+content=")[^"]*(")/i,
      `$1${safeAlt}$2`
    );
  }
  out = out.replace(
    /(<link\s+rel="canonical"\s+href=")[^"]*(")/i,
    `$1${escapeHtmlAttr(canonicalUrl)}$2`
  );
  out = out.replace(
    /(<meta\s+property="og:url"\s+content=")[^"]*(")/i,
    `$1${escapeHtmlAttr(canonicalUrl)}$2`
  );

  // Rewrite simple data-i18n elements
  out = out.replace(
    /(<[a-z0-9-]+\b[^>]*\bdata-i18n="([^"]+)"[^>]*>)([\s\S]*?)(<\/[a-z0-9-]+>)/gi,
    (full, open, key, inner, close) => {
      const val = lookupTranslation(dict, key);
      if (val === undefined) return full;
      return `${open}${escapeHtmlText(val)}${close}`;
    }
  );

  // Rewrite data-i18n-html elements
  out = out.replace(
    /(<[a-z0-9-]+\b[^>]*\bdata-i18n-html="([^"]+)"[^>]*>)([\s\S]*?)(<\/[a-z0-9-]+>)/gi,
    (full, open, key, inner, close) => {
      const val = lookupTranslation(dict, key);
      if (val === undefined) return full;
      return `${open}${val}${close}`;
    }
  );

  // Rewrite option[data-iso] labels
  if (dn) {
    out = out.replace(
      /(<option\b[^>]*\bdata-iso="([A-Z]{2})"[^>]*>)([^<]*)(<\/option>)/g,
      (full, open, iso, label, close) => {
        try {
          const localized = dn.of(iso);
          if (localized && localized !== iso) {
            return `${open}${escapeHtmlText(localized)}${close}`;
          }
        } catch {
          // Keep original
        }
        return full;
      }
    );
  }

  // Update switcher code display
  out = out.replace(
    /(<span[^>]*id="lang-switcher-code"[^>]*>)[^<]*(<\/span>)/i,
    `$1${lang.toUpperCase()}$2`
  );

  return out;
}

/**
 * Localizes an HTML asset response at the Cloudflare edge using streaming HTMLRewriter.
 */
export async function localizeHtmlResponse(assetResponse, dict, lang, origin) {
  const normalized = normalizeLanguage(lang) || 'en';
  if (normalized === 'en' || !dict) {
    return assetResponse;
  }

  const canonicalUrl = `${origin}/${normalized}`;
  const desc = lookupTranslation(dict, 'meta.description');
  const title = lookupTranslation(dict, 'meta.title');
  const ogLocale = lookupTranslation(dict, 'meta.ogLocale');
  const ogImageAlt = lookupTranslation(dict, 'meta.ogImageAlt');
  const dn = getRegionDisplayNames(normalized);

  const headers = new Headers(assetResponse.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Content-Language', normalized);
  headers.delete('Content-Length');
  headers.delete('ETag');

  const baseResponse = new Response(assetResponse.body, {
    status: assetResponse.status,
    statusText: assetResponse.statusText,
    headers,
  });

  if (typeof HTMLRewriter === 'undefined') {
    const rawHtml = await baseResponse.text();
    const rewritten = fallbackRewriteHtml(rawHtml, dict, normalized, origin);
    return new Response(rewritten, {
      status: baseResponse.status,
      statusText: baseResponse.statusText,
      headers,
    });
  }

  const rewriter = new HTMLRewriter()
    .on('html', {
      element(el) {
        el.setAttribute('lang', normalized);
      },
    })
    .on('title', {
      element(el) {
        if (title) el.setInnerContent(title);
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', canonicalUrl);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', canonicalUrl);
      },
    })
    .on('meta[property="og:locale"]', {
      element(el) {
        if (ogLocale) el.setAttribute('content', ogLocale);
      },
    })
    .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', {
      element(el) {
        if (desc) el.setAttribute('content', desc);
      },
    })
    .on('meta[property="og:image:alt"], meta[name="twitter:image:alt"]', {
      element(el) {
        if (ogImageAlt) el.setAttribute('content', ogImageAlt);
      },
    })
    .on('[data-i18n]', {
      element(el) {
        const key = el.getAttribute('data-i18n');
        const val = lookupTranslation(dict, key);
        if (val !== undefined) el.setInnerContent(val);
      },
    })
    .on('[data-i18n-html]', {
      element(el) {
        const key = el.getAttribute('data-i18n-html');
        const val = lookupTranslation(dict, key);
        if (val !== undefined) el.setInnerContent(val, { html: true });
      },
    })
    .on('[data-i18n-placeholder]', {
      element(el) {
        const key = el.getAttribute('data-i18n-placeholder');
        const val = lookupTranslation(dict, key);
        if (val !== undefined) el.setAttribute('placeholder', val);
      },
    })
    .on('[data-i18n-aria]', {
      element(el) {
        const key = el.getAttribute('data-i18n-aria');
        const val = lookupTranslation(dict, key);
        if (val !== undefined) el.setAttribute('aria-label', val);
      },
    })
    .on('[data-i18n-alt]', {
      element(el) {
        const key = el.getAttribute('data-i18n-alt');
        const val = lookupTranslation(dict, key);
        if (val !== undefined) el.setAttribute('alt', val);
      },
    })
    .on('[data-i18n-label]', {
      element(el) {
        const key = el.getAttribute('data-i18n-label');
        const val = lookupTranslation(dict, key);
        if (val !== undefined) el.setAttribute('label', val);
      },
    })
    .on('[data-i18n-donut]', {
      element(el) {
        const key = el.getAttribute('data-i18n-donut');
        const val = lookupTranslation(dict, key);
        if (val !== undefined) el.setAttribute('data-label', val);
      },
    })
    .on('option[data-iso]', {
      element(el) {
        if (!dn) return;
        const iso = el.getAttribute('data-iso');
        if (!iso) return;
        try {
          const localized = dn.of(iso);
          if (localized && localized !== iso) {
            el.setInnerContent(localized);
          }
        } catch {
          // Keep original label
        }
      },
    })
    .on('#lang-switcher-code', {
      element(el) {
        el.setInnerContent(normalized.toUpperCase());
      },
    })
    .on('[data-lang-option]', {
      element(el) {
        const optLang = el.getAttribute('data-lang-option');
        const cls = (el.getAttribute('class') || '')
          .split(/\s+/)
          .filter((c) => c && c !== 'is-active');
        if (optLang === normalized) {
          cls.push('is-active');
          el.setAttribute('aria-current', 'true');
        } else {
          el.removeAttribute('aria-current');
        }
        el.setAttribute('class', cls.join(' '));
      },
    });

  return rewriter.transform(baseResponse);
}
