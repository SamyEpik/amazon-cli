import type { Page } from 'playwright';
import { BasePage } from './base.page.js';
import { SELECTORS } from '../selectors/index.js';
import type { Product } from '../models/product.js';
import { humanDelay } from '../browser/humanize.js';
import { amazonUrl, requirePrimeRefinement } from '../core/marketplace.js';
import { parseRating, parseCount } from '../utils/numbers.js';

export interface SearchOptions {
  sort?: string;
  prime?: boolean;
  maxPrice?: number;
  limit?: number;
}

export class SearchPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async search(query: string, opts: SearchOptions = {}): Promise<Product[]> {
    let url = amazonUrl(`/s?k=${encodeURIComponent(query)}`);
    const rhParts: string[] = [];
    // Prime refinement id is per marketplace (unknown on amazon.de: throws before navigating).
    if (opts.prime) rhParts.push(requirePrimeRefinement());
    // p_36 takes cents (verified on amazon.de: p_36:-2000 = max 20,00 €). Round to avoid 29.99 * 100 = 2998.9999...
    if (opts.maxPrice) rhParts.push(`p_36%3A-${Math.round(opts.maxPrice * 100)}`);
    if (rhParts.length > 0) url += `&rh=${rhParts.join('%2C')}`;
    if (opts.sort) {
      const sortMap: Record<string, string> = {
        'price-asc': 'price-asc-rank',
        'price-desc': 'price-desc-rank',
        'rating': 'review-rank',
        'newest': 'date-desc-rank',
        'best-seller': 'exact-aware-popularity-rank',
      };
      url += `&s=${sortMap[opts.sort] || opts.sort}`;
    }

    await this.navigateTo(url);
    await humanDelay(1000, 2000);

    // A search without hits still renders sponsored items (e.g. amazon.de shows
    // "Weitere Ergebnisse" + ads only), so trust the page's own result count.
    if ((await this.getTotalResultCount()) === 0) return [];

    const limit = opts.limit ?? 10;
    return this.parseResults(limit);
  }

  /**
   * Total hit count from the search page metadata, or null if it cannot be read.
   * The page declares it in an inline script: P.declare('s-metadata', {"totalResultCount":0, ...}).
   * Read from the HTML source because Playwright text selectors skip <script> contents.
   */
  private async getTotalResultCount(): Promise<number | null> {
    try {
      const html = await this.page.content();
      const m = /"totalResultCount"\s*:\s*(\d+)/.exec(html);
      return m ? Number(m[1]) : null;
    } catch {
      return null;
    }
  }

  private async parseResults(limit: number): Promise<Product[]> {
    const items = await this.findAll(SELECTORS.search.resultItems, 8000);
    const products: Product[] = [];
    // Sponsored items often repeat an organic result on the same page.
    const seen = new Set<string>();

    for (const item of items.slice(0, limit + 5)) {
      if (products.length >= limit) break;

      try {
        const asin = await item.getAttribute('data-asin');
        if (!asin || asin === '' || seen.has(asin)) continue;

        const title = await this.getInnerText(item, SELECTORS.search.resultTitle);
        if (!title) continue;

        const priceText = await this.getInnerText(item, SELECTORS.search.resultPrice);
        const ratingText = await this.getInnerText(item, SELECTORS.search.resultRating);
        const reviewText = await this.getInnerText(item, SELECTORS.search.resultReviewCount);
        const imageUrl = await this.getAttr(item, SELECTORS.search.resultImage, 'src');
        const isPrime = await this.hasMatch(item, SELECTORS.search.resultPrimeBadge);

        seen.add(asin);
        products.push({
          asin,
          title: title.trim(),
          price: this.parsePrice(priceText),
          rating: parseRating(ratingText),
          reviewCount: parseCount(reviewText),
          isPrime,
          imageUrl,
          url: amazonUrl(`/dp/${asin}`),
        });
      } catch {
        continue;
      }
    }

    return products;
  }

  private async getAttr(parent: import('playwright').Locator, chain: readonly string[], attr: string): Promise<string | null> {
    for (const sel of chain) {
      try {
        const val = await parent.locator(sel).first().getAttribute(attr, { timeout: 1000 });
        if (val) return val;
      } catch {
        continue;
      }
    }
    return null;
  }

  private async hasMatch(parent: import('playwright').Locator, chain: readonly string[]): Promise<boolean> {
    for (const sel of chain) {
      try {
        if ((await parent.locator(sel).count()) > 0) return true;
      } catch {
        continue;
      }
    }
    return false;
  }

  private async getInnerText(parent: import('playwright').Locator, chain: readonly string[]): Promise<string | null> {
    for (const sel of chain) {
      try {
        const el = parent.locator(sel).first();
        const text = await el.textContent({ timeout: 1000 });
        if (text) return text.trim();
      } catch {
        continue;
      }
    }
    return null;
  }
}
