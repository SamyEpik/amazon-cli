import type { Page, Locator } from 'playwright';
import { BasePage } from './base.page.js';
import { SELECTORS } from '../selectors/index.js';
import { humanDelay } from '../browser/humanize.js';
import { amazonUrl } from '../core/marketplace.js';

export interface Subscription {
  title: string;
  frequency: string | null;
  nextDelivery: string | null;
  price: string | null;
  index: number;
}

export interface SnsProductInfo {
  available: boolean;
  price: string | null;
  frequencies: string[];
  /** Frequency the page has preselected (accordion layout only), e.g. "2 Monate (Am häufigsten)". */
  selectedFrequency?: string | null;
}

function normalizeLabel(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

/** Amazon's buy-box accordion marks the selected row with .a-accordion-active (header: aria-expanded="true"). */
async function isAccordionRowActive(row: Locator): Promise<boolean> {
  const cls = (await row.getAttribute('class', { timeout: 1000 }).catch(() => null)) ?? '';
  if (cls.split(/\s+/).includes('a-accordion-active')) return true;
  const expanded = await row
    .locator('.accordion-header')
    .first()
    .getAttribute('aria-expanded', { timeout: 1000 })
    .catch(() => null);
  return expanded === 'true';
}

export class SubscribePage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async listSubscriptions(): Promise<Subscription[]> {
    await this.navigateTo(amazonUrl('/auto-deliveries'));
    await this.checkAuth();
    await humanDelay(1000, 2000);

    // Empty dashboard: no subscription rows and the "no active subscriptions" message. Checked without waiting.
    if (
      !(await this.hasAny(SELECTORS.subscribeAndSave.snsSubscriptionsPage)) &&
      (await this.hasAny(SELECTORS.subscribeAndSave.snsEmptyState))
    ) {
      return [];
    }

    const items = await this.findAll(SELECTORS.subscribeAndSave.snsSubscriptionsPage, 5000);
    const subscriptions: Subscription[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const title = await this.getLocatorText(items[i], SELECTORS.subscribeAndSave.snsItemTitle);
        if (!title) continue;

        const frequency = await this.getLocatorText(items[i], SELECTORS.subscribeAndSave.snsItemFrequency);
        const nextDelivery = await this.getLocatorText(items[i], SELECTORS.subscribeAndSave.snsItemNextDelivery);
        const price = await this.getLocatorText(items[i], SELECTORS.subscribeAndSave.snsItemPrice);

        subscriptions.push({ title, frequency, nextDelivery, price, index: i });
      } catch {
        continue;
      }
    }

    return subscriptions;
  }

  async getProductSnsInfo(asin: string): Promise<SnsProductInfo> {
    await this.navigateTo(amazonUrl(`/dp/${asin}`));
    await humanDelay(500, 1000);

    const snsBadge = await this.tryFindFirst(SELECTORS.subscribeAndSave.snsBadge, 3000);
    if (!snsBadge) {
      return { available: false, price: null, frequencies: [], selectedFrequency: null };
    }

    const priceText = await this.getText(SELECTORS.subscribeAndSave.snsPrice, 3000);

    // Buy-box accordion layout (amazon.de "Spar-Abo"): frequency popover rows.
    let frequencies = await this.getAccordionFrequencies();
    let selectedFrequency: string | null = null;
    if (frequencies.length > 0) {
      selectedFrequency = normalizeLabel(await this.getText(SELECTORS.subscribeAndSave.snsFrequencyTrigger, 1000)) || null;
    } else {
      // Older layout: <select> with frequency options.
      frequencies = [];
      const freqSelect = await this.tryFindFirst(SELECTORS.subscribeAndSave.snsFrequencySelect, 3000);
      if (freqSelect) {
        const options = freqSelect.locator('option');
        const count = await options.count();
        for (let i = 0; i < count; i++) {
          const text = await options.nth(i).textContent({ timeout: 1000 }).catch(() => null);
          if (text && text.trim()) frequencies.push(text.trim());
        }
      }
    }

    return { available: true, price: priceText, frequencies, selectedFrequency };
  }

  /**
   * Subscribe to a product.
   * @param frequencyIndex 0-based index into `getProductSnsInfo().frequencies`; undefined keeps the page's default.
   *
   * UNTESTED against the live amazon.de page (running it would create a subscription). The accordion path was
   * written from saved HTML only and stops (returns false) as soon as any step cannot be confirmed.
   */
  async subscribeToProduct(asin: string, frequencyIndex?: number): Promise<boolean> {
    await this.navigateTo(amazonUrl(`/dp/${asin}`));
    await humanDelay(500, 1000);

    if (frequencyIndex !== undefined && (!Number.isInteger(frequencyIndex) || frequencyIndex < 0)) return false;

    const accordionRow = await this.tryFindFirst(SELECTORS.subscribeAndSave.snsAccordionRow, 3000);
    if (accordionRow) return this.subscribeViaAccordion(accordionRow, frequencyIndex);

    // Older layout: S&S checkbox + frequency <select> + add-to-cart.
    const checkbox = await this.tryFindFirst(SELECTORS.subscribeAndSave.snsCheckbox, 3000);
    if (!checkbox) return false;

    const isChecked = await checkbox.isChecked().catch(() => false);
    if (!isChecked) {
      await checkbox.click();
      await humanDelay(500, 1000);
    }

    // Select frequency if available
    if (frequencyIndex !== undefined && frequencyIndex > 0) {
      const freqSelect = await this.tryFindFirst(SELECTORS.subscribeAndSave.snsFrequencySelect, 3000);
      if (freqSelect) {
        const options = freqSelect.locator('option');
        const count = await options.count();
        if (frequencyIndex < count) {
          const value = await options.nth(frequencyIndex).getAttribute('value');
          if (value) {
            await freqSelect.selectOption(value);
            await humanDelay(500, 1000);
          }
        }
      }
    }

    // Click add to cart (which subscribes)
    const addBtn = await this.tryFindFirst(SELECTORS.product.addToCartButton, 5000);
    if (!addBtn) return false;

    await addBtn.click();
    await humanDelay(1500, 3000);
    return true;
  }

  /**
   * Buy-box accordion layout (amazon.de, verified from saved HTML only):
   *   1. click the "Spar-Abo" row header (#snsAccordionRowMiddle .accordion-header) and confirm the row is active,
   *   2. optionally open the frequency popover (#replenishment-sns-frequency-trigger), click the row with the wanted
   *      data-frequency-label, and confirm the trigger now shows that label,
   *   3. click the row's own submit button ("Abonnieren", #rcx-subscribe-submit-button-announce).
   * Never falls back to #add-to-cart-button (that is the one-time purchase row).
   */
  private async subscribeViaAccordion(row: Locator, frequencyIndex: number | undefined): Promise<boolean> {
    const sns = SELECTORS.subscribeAndSave;

    // Resolve the wanted label first, in the same page state getProductSnsInfo() lists the options in.
    let wantedLabel: string | null = null;
    if (frequencyIndex !== undefined) {
      const labels = await this.getAccordionFrequencies();
      if (frequencyIndex >= labels.length) return false;
      wantedLabel = labels[frequencyIndex];
    }

    // 1. Select the Spar-Abo row.
    if (!(await isAccordionRowActive(row))) {
      const header = await this.tryFindFirst(sns.snsCheckbox, 3000);
      if (!header) return false;
      await header.click({ timeout: 5000 }).catch(() => undefined);
      await humanDelay(800, 1500);
      if (!(await isAccordionRowActive(row))) return false;
    }

    // 2. Frequency.
    if (wantedLabel !== null) {
      const trigger = await this.tryFindFirst(sns.snsFrequencyTrigger, 3000);
      if (!trigger || !(await trigger.isVisible().catch(() => false))) return false;
      const current = normalizeLabel(await trigger.textContent().catch(() => null));
      if (current !== wantedLabel) {
        await trigger.click({ timeout: 5000 }).catch(() => undefined);
        await humanDelay(500, 1000);
        const option = await this.findVisibleFrequencyOption(wantedLabel);
        if (!option) return false;
        await option.click({ timeout: 5000 }).catch(() => undefined);
        await humanDelay(800, 1500);
        // Close the popover if it is still open, so it cannot cover the submit button.
        if (await option.isVisible().catch(() => false)) {
          await this.page.keyboard.press('Escape');
          await humanDelay(300, 600);
        }
        const after = normalizeLabel(await trigger.textContent().catch(() => null));
        if (after !== wantedLabel) return false;
      }
    }

    // 3. Submit the Spar-Abo row.
    const submit = await this.tryFindFirst(sns.snsSubscribeButton, 3000);
    if (!submit || !(await submit.isVisible().catch(() => false))) return false;
    try {
      await submit.click({ timeout: 5000 });
    } catch {
      return false;
    }
    await humanDelay(1500, 3000);
    return true;
  }

  /** Frequency labels of the Spar-Abo popover ("2 Wochen", ..., "2 Monate (Am häufigsten)"), de-duplicated, in page order. */
  private async getAccordionFrequencies(): Promise<string[]> {
    const rows = await this.findAll(SELECTORS.subscribeAndSave.snsFrequencyOptions, 2000);
    const labels: string[] = [];
    for (const r of rows) {
      const label = normalizeLabel(await r.getAttribute('data-frequency-label', { timeout: 1000 }).catch(() => null));
      if (label && !labels.includes(label)) labels.push(label);
    }
    return labels;
  }

  /** The visible clickable row link for a frequency label inside the opened popover. */
  private async findVisibleFrequencyOption(label: string): Promise<Locator | null> {
    for (const sel of SELECTORS.subscribeAndSave.snsFrequencyOptions) {
      const rows = this.page.locator(sel);
      const count = await rows.count().catch(() => 0);
      for (let i = 0; i < count; i++) {
        const r = rows.nth(i);
        const rowLabel = normalizeLabel(await r.getAttribute('data-frequency-label', { timeout: 1000 }).catch(() => null));
        if (rowLabel !== label) continue;
        const link = r.locator('a.a-accordion-row').first();
        if (await link.isVisible().catch(() => false)) return link;
      }
    }
    return null;
  }

  private async getLocatorText(parent: import('playwright').Locator, chain: readonly string[]): Promise<string | null> {
    for (const sel of chain) {
      try {
        const text = await parent.locator(sel).first().textContent({ timeout: 1000 });
        if (text) return text.trim();
      } catch {
        continue;
      }
    }
    return null;
  }
}
