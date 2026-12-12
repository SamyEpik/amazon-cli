import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDomain,
  resolveMarketplace,
  resetMarketplace,
  getMarketplace,
  amazonUrl,
  absoluteUrl,
  signInUrl,
  isMarketplaceUrl,
  hasFeature,
  requireFeature,
  UnsupportedMarketplaceError,
  FeatureUnavailableError,
  requirePrimeRefinement,
  PrimeFilterUnsupportedError,
} from '../src/core/marketplace.js';

const savedDomain = process.env.AMAZON_DOMAIN;

function useDomain(domain: string) {
  process.env.AMAZON_DOMAIN = domain;
  resetMarketplace();
}

after(() => {
  if (savedDomain === undefined) delete process.env.AMAZON_DOMAIN;
  else process.env.AMAZON_DOMAIN = savedDomain;
  resetMarketplace();
});

describe('normalizeDomain', () => {
  for (const [input, expected] of [
    ['amazon.de', 'amazon.de'],
    ['www.amazon.de', 'amazon.de'],
    ['https://www.amazon.de/', 'amazon.de'],
    ['https://www.amazon.com/dp/B000', 'amazon.com'],
    ['  AMAZON.DE ', 'amazon.de'],
    ['de', 'amazon.de'],
    ['com', 'amazon.com'],
  ]) {
    it(`${JSON.stringify(input)} -> ${expected}`, () => assert.equal(normalizeDomain(input), expected));
  }
});

describe('resolveMarketplace', () => {
  it('amazon.de', () => {
    const mp = resolveMarketplace('de');
    assert.equal(mp.baseUrl, 'https://www.amazon.de');
    assert.equal(mp.locale, 'de-DE');
    assert.equal(mp.currency, 'EUR');
  });
  it('amazon.com', () => {
    const mp = resolveMarketplace('www.amazon.com');
    assert.equal(mp.locale, 'en-US');
    assert.equal(mp.currency, 'USD');
  });
  it('unsupported throws', () => {
    assert.throws(() => resolveMarketplace('amazon.fr'), UnsupportedMarketplaceError);
    assert.throws(() => resolveMarketplace('example.com'), UnsupportedMarketplaceError);
  });
});

describe('active marketplace from AMAZON_DOMAIN', () => {
  beforeEach(() => resetMarketplace());

  it('getMarketplace caches until resetMarketplace', () => {
    useDomain('amazon.com');
    assert.equal(getMarketplace().domain, 'amazon.com');
    process.env.AMAZON_DOMAIN = 'amazon.de';
    assert.equal(getMarketplace().domain, 'amazon.com');
    resetMarketplace();
    assert.equal(getMarketplace().domain, 'amazon.de');
  });

  it('unsupported env value throws', () => {
    useDomain('amazon.xx');
    assert.throws(() => getMarketplace(), UnsupportedMarketplaceError);
  });

  for (const [domain, base, handle] of [
    ['amazon.de', 'https://www.amazon.de', 'deflex'],
    ['amazon.com', 'https://www.amazon.com', 'usflex'],
  ] as const) {
    describe(domain, () => {
      beforeEach(() => useDomain(domain));

      it('amazonUrl', () => {
        assert.equal(amazonUrl(), base);
        assert.equal(amazonUrl('/dp/B000000000'), `${base}/dp/B000000000`);
        assert.equal(amazonUrl('gp/cart/view.html'), `${base}/gp/cart/view.html`);
      });

      it('absoluteUrl', () => {
        assert.equal(absoluteUrl('/dp/B000000000'), `${base}/dp/B000000000`);
        assert.equal(absoluteUrl('https://example.com/x'), 'https://example.com/x');
        assert.equal(absoluteUrl('http://www.amazon.com/x'), 'http://www.amazon.com/x');
      });

      it('signInUrl', () => {
        const url = new URL(signInUrl());
        assert.equal(url.origin, base);
        assert.equal(url.pathname, '/ap/signin');
        assert.ok(signInUrl().includes(`openid.assoc_handle=${handle}`));
        assert.equal(url.searchParams.get('openid.assoc_handle'), handle);
        const returnTo = new URL(url.searchParams.get('openid.return_to')!);
        assert.equal(returnTo.origin, base);
      });

      it('isMarketplaceUrl', () => {
        const other = domain === 'amazon.de' ? 'amazon.com' : 'amazon.de';
        assert.equal(isMarketplaceUrl(`${base}/dp/B000000000`), true);
        assert.equal(isMarketplaceUrl(`https://${domain}/`), true);
        assert.equal(isMarketplaceUrl(`https://smile.${domain}/x`), true);
        assert.equal(isMarketplaceUrl(`https://www.${other}/`), false);
        assert.equal(isMarketplaceUrl(`https://evil${domain}/`), false);
        assert.equal(isMarketplaceUrl(`https://${domain}.evil.com/`), false);
        assert.equal(isMarketplaceUrl('not a url'), false);
      });
    });
  }

  it('requireFeature on amazon.de', () => {
    useDomain('amazon.de');
    assert.equal(hasFeature('wholeFoods'), false);
    assert.throws(() => requireFeature('wholeFoods'), FeatureUnavailableError);
    assert.throws(() => requireFeature('fresh'), /Amazon Fresh is not available on Amazon\.de/);
    assert.doesNotThrow(() => requireFeature('subscribeAndSave'));
  });

  it('requireFeature on amazon.com', () => {
    useDomain('amazon.com');
    assert.doesNotThrow(() => requireFeature('wholeFoods'));
    assert.doesNotThrow(() => requireFeature('fresh'));
    assert.doesNotThrow(() => requireFeature('subscribeAndSave'));
  });
});

describe('Prime search refinement', () => {
  it('amazon.com keeps the US refinement id', () => {
    useDomain('amazon.com');
    assert.equal(requirePrimeRefinement(), 'p_85%3A2470955011');
  });

  it('amazon.de has none and rejects --prime', () => {
    useDomain('amazon.de');
    assert.throws(() => requirePrimeRefinement(), PrimeFilterUnsupportedError);
    assert.throws(() => requirePrimeRefinement(), /--prime filter is not supported on Amazon\.de yet/);
  });
});
