import { loadConfig } from '../store/config-store.js';
import { AmzError } from '../errors/index.js';

export type MarketplaceFeature = 'wholeFoods' | 'fresh' | 'subscribeAndSave';

export interface Marketplace {
  /** Bare domain, e.g. "amazon.de" */
  domain: string;
  /** Origin without trailing slash, e.g. "https://www.amazon.de" */
  baseUrl: string;
  /** Value of openid.assoc_handle on the sign-in URL */
  assocHandle: string;
  /** BCP 47 locale used for number parsing/formatting and the browser locale */
  locale: string;
  /** ISO 4217 currency code */
  currency: string;
  /** Human-readable name for messages */
  name: string;
  features: Record<MarketplaceFeature, boolean>;
}

export const DEFAULT_DOMAIN = 'amazon.de';

export const MARKETPLACES: Record<string, Marketplace> = {
  'amazon.de': {
    domain: 'amazon.de',
    baseUrl: 'https://www.amazon.de',
    assocHandle: 'deflex',
    locale: 'de-DE',
    currency: 'EUR',
    name: 'Amazon.de',
    features: { wholeFoods: false, fresh: false, subscribeAndSave: true },
  },
  'amazon.com': {
    domain: 'amazon.com',
    baseUrl: 'https://www.amazon.com',
    assocHandle: 'usflex',
    locale: 'en-US',
    currency: 'USD',
    name: 'Amazon.com',
    features: { wholeFoods: true, fresh: true, subscribeAndSave: true },
  },
};

const FEATURE_NAMES: Record<MarketplaceFeature, string> = {
  wholeFoods: 'Whole Foods',
  fresh: 'Amazon Fresh',
  subscribeAndSave: 'Subscribe & Save',
};

export class UnsupportedMarketplaceError extends AmzError {
  constructor(input: string) {
    super(`Unsupported marketplace "${input}". Supported: ${Object.keys(MARKETPLACES).join(', ')}.`);
    this.name = 'UnsupportedMarketplaceError';
  }
}

export class FeatureUnavailableError extends AmzError {
  constructor(feature: MarketplaceFeature, marketplace: Marketplace) {
    super(`${FEATURE_NAMES[feature]} is not available on ${marketplace.name}.`);
    this.name = 'FeatureUnavailableError';
  }
}

/** Accepts "amazon.de", "www.amazon.de", "https://www.amazon.de/", "de", "com". */
export function normalizeDomain(input: string): string {
  let d = input.trim().toLowerCase();
  d = d.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (!d.startsWith('amazon.')) d = `amazon.${d}`;
  return d;
}

export function resolveMarketplace(input: string): Marketplace {
  const mp = MARKETPLACES[normalizeDomain(input)];
  if (!mp) throw new UnsupportedMarketplaceError(input);
  return mp;
}

let cached: Marketplace | null = null;

/**
 * Active marketplace. Precedence: AMAZON_DOMAIN env var, then `domain` in
 * ~/.amazon-cli/config.json, then the default (amazon.de).
 */
export function getMarketplace(): Marketplace {
  if (cached) return cached;
  const input = process.env.AMAZON_DOMAIN || loadConfig().domain || DEFAULT_DOMAIN;
  cached = resolveMarketplace(input);
  return cached;
}

/** Drop the cached marketplace (after a config change, or in tests). */
export function resetMarketplace(): void {
  cached = null;
}

/** Absolute URL on the active marketplace for a path such as "/dp/B000". */
export function amazonUrl(path = ''): string {
  const base = getMarketplace().baseUrl;
  if (!path) return base;
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Make an href from the page absolute. Absolute URLs pass through unchanged. */
export function absoluteUrl(href: string): string {
  return /^https?:\/\//.test(href) ? href : amazonUrl(href);
}

export function signInUrl(): string {
  const { baseUrl, assocHandle } = getMarketplace();
  const params = new URLSearchParams({
    'openid.pape.max_auth_age': '0',
    'openid.return_to': `${baseUrl}/`,
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.assoc_handle': assocHandle,
    'openid.mode': 'checkid_setup',
    'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.ns': 'http://specs.openid.net/auth/2.0',
  });
  return `${baseUrl}/ap/signin?${params.toString()}`;
}

/** True if the URL is on the active marketplace host (www.amazon.de, smile.amazon.de, ...). */
export function isMarketplaceUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    const { domain } = getMarketplace();
    return host === domain || host.endsWith(`.${domain}`);
  } catch {
    return false;
  }
}

export function hasFeature(feature: MarketplaceFeature): boolean {
  return getMarketplace().features[feature];
}

/** Throws FeatureUnavailableError if the active marketplace lacks the feature. */
export function requireFeature(feature: MarketplaceFeature): void {
  const mp = getMarketplace();
  if (!mp.features[feature]) throw new FeatureUnavailableError(feature, mp);
}
