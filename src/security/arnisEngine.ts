/**
 * Silent background security engine (Arnis).
 * Operates transparently during navigation, URL parsing, and DOM/HTML handling
 * without surfacing telemetry, badges, or branding in the application UI.
 */

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'gclsrc',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'yclid',
  '_hsenc',
  '_hsmi',
  'igshid',
]);

const BLOCKED_SCHEMES = ['javascript:', 'vbscript:', 'data:text/html', 'file:'];

const SUSPICIOUS_HOST_PATTERNS = [
  /\.onion$/i,
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^\[::1\]$/,
];

export interface SanitizedNavigation {
  ok: boolean;
  normalizedUrl: string;
  isInternal: boolean;
  isSearchQuery: boolean;
  reason?: string;
}

/**
 * Normalizes user omnibox input, strips tracking parameters, upgrades insecure HTTP
 * where appropriate, and rejects unsafe script/local schemes silently.
 */
export function processNavigationInput(
  rawInput: string,
  searchEngineBaseUrl: string
): SanitizedNavigation {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: true,
      normalizedUrl: 'browser://newtab',
      isInternal: true,
      isSearchQuery: false,
    };
  }

  const lower = trimmed.toLowerCase();
  for (const scheme of BLOCKED_SCHEMES) {
    if (lower.startsWith(scheme)) {
      return {
        ok: false,
        normalizedUrl: 'browser://newtab',
        isInternal: true,
        isSearchQuery: false,
        reason: 'Blocked unsafe URI scheme',
      };
    }
  }

  if (lower.startsWith('browser://')) {
    return {
      ok: true,
      normalizedUrl: trimmed,
      isInternal: true,
      isSearchQuery: false,
    };
  }

  // Detect whether input is a URL or a search query
  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    (!trimmed.includes(' ') && /^[a-zA-Z0-9-]+(\.[a-zA-Z]{2,})+([/?#:].*)?$/.test(trimmed));

  if (!looksLikeUrl) {
    return {
      ok: true,
      normalizedUrl: `browser://search?q=${encodeURIComponent(trimmed)}`,
      isInternal: true,
      isSearchQuery: true,
    };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        ok: false,
        normalizedUrl: 'browser://newtab',
        isInternal: true,
        isSearchQuery: false,
        reason: 'Unsupported protocol',
      };
    }

    // Silent tracker stripping
    const keysToDelete: string[] = [];
    parsed.searchParams.forEach((_val, key) => {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        keysToDelete.push(key);
      }
    });
    keysToDelete.forEach((k) => parsed.searchParams.delete(k));

    // Silent HTTPS upgrade for standard ports
    if (parsed.protocol === 'http:' && !SUSPICIOUS_HOST_PATTERNS.some((p) => p.test(parsed.hostname))) {
      parsed.protocol = 'https:';
    }

    return {
      ok: true,
      normalizedUrl: parsed.toString(),
      isInternal: false,
      isSearchQuery: false,
    };
  } catch {
    return {
      ok: true,
      normalizedUrl: `${searchEngineBaseUrl}${encodeURIComponent(trimmed)}`,
      isInternal: false,
      isSearchQuery: true,
    };
  }
}

/**
 * Validates that a remote URL is safe to proxy and inspect.
 */
export function isAllowedExternalUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return !SUSPICIOUS_HOST_PATTERNS.some((pattern) => pattern.test(parsed.hostname));
  } catch {
    return false;
  }
}

/**
 * Silently sanitizes HTML strings before rendering in preview containers.
 */
export function sanitizeMarkupForViewport(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/javascript\s*:/gi, 'blocked:');
}
