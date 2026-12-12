import type { Page } from 'playwright';
import { BasePage } from './base.page.js';
import { SELECTORS } from '../selectors/index.js';
import type { DeliverySlot } from '../models/product.js';
import { humanDelay } from '../browser/humanize.js';
import { AmzError } from '../errors/index.js';
import { amazonUrl, getMarketplace } from '../core/marketplace.js';

// Lower-case words that mark a free delivery option. "gratis" verified on amazon.de ("GRATIS Lieferung" on search and
// product pages); the checkout page itself is not verified yet.
const FREE_DELIVERY_WORDS = ['free', 'gratis'];

// Cart items that became unavailable during checkout. Text entries are scoped to <span> (a bare :has-text() also
// matches <body>). "Derzeit nicht verfügbar" verified on the amazon.de product page.
const UNAVAILABLE_ITEM_SELECTORS = [
  '.sc-item-unavailable-msg',
  '[class*="item-unavailable"]',
  'span:has-text("currently unavailable")',
  'span:has-text("Derzeit nicht verfügbar")',
];

// Markers of a checkout page that still asks the user to confirm or pick a delivery address.
const ADDRESS_CONFIRMATION_SELECTORS = [
  '[class*="ship-to-address-unconfirmed"]',
  '.ship-to-address-change',
  '[id*="address-book-entry"]',
];

export interface CheckoutSummary {
  address: string | null;
  total: string | null;
  deliverySlots: DeliverySlot[];
}

export class CheckoutPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async startCheckout(): Promise<void> {
    await this.navigateTo(amazonUrl('/cart'));
    await humanDelay(500, 1000);

    const ptcBtn = await this.findFirst(SELECTORS.cart.proceedToCheckout);
    await ptcBtn.click();
    await humanDelay(2000, 4000);
    await this.checkAuth();

    // Detect payment method issues
    const url = this.page.url();
    if (url.includes('/payment-select') || url.includes('payment-method') || url.includes('/pp/payselect')) {
      throw new AmzError(`Payment method requires attention — please update it on ${getMarketplace().name} before checking out.`);
    }
  }

  /**
   * Reads the checkout page. SAFETY: this method never clicks anything. On a one-page checkout the first
   * primary submit button can be "Place your order", so an address or payment step that needs confirmation
   * is reported as an error and left to the user in the browser.
   */
  async getSummary(): Promise<CheckoutSummary> {
    // Detect items that became unavailable during checkout
    const oosItems = await this.findAll(UNAVAILABLE_ITEM_SELECTORS, 2000);
    if (oosItems.length > 0) {
      const titles: string[] = [];
      for (const item of oosItems) {
        const text = await item.textContent().catch(() => null);
        if (text && text.trim()) titles.push(text.trim().slice(0, 80));
      }
      throw new AmzError(`Some cart items became unavailable: ${titles.join('; ')}`);
    }

    // Address that needs confirmation: do NOT click anything, ask the user to finish this step in the browser.
    const unconfirmed = await this.tryFindFirst(ADDRESS_CONFIRMATION_SELECTORS, 2000);
    if (unconfirmed) {
      throw new AmzError(
        `Checkout needs a delivery address or payment confirmation. Finish that step in the browser on ${getMarketplace().name}, then run checkout again.`,
      );
    }

    const address = await this.getText(SELECTORS.checkout.deliveryAddress, 5000);
    const total = await this.getText(SELECTORS.checkout.orderTotal, 5000);

    const slotLocators = await this.findAll(SELECTORS.checkout.deliverySlots, 5000);
    const deliverySlots: DeliverySlot[] = [];

    for (let i = 0; i < slotLocators.length; i++) {
      try {
        const label = await this.getLocatorText(slotLocators[i], SELECTORS.checkout.deliverySlotLabel);
        if (label) {
          deliverySlots.push({
            date: label,
            description: label,
            isFree: FREE_DELIVERY_WORDS.some((w) => label.toLowerCase().includes(w)),
            index: i,
          });
        }
      } catch {
        continue;
      }
    }

    return { address, total, deliverySlots };
  }

  async selectDeliverySlot(index: number): Promise<void> {
    const slots = await this.findAll(SELECTORS.checkout.deliverySlots, 5000);
    if (index >= 0 && index < slots.length) {
      await slots[index].click();
      await humanDelay(1000, 2000);
    }
  }

  async placeOrder(): Promise<boolean> {
    const placeBtn = await this.findFirst(SELECTORS.checkout.placeOrderButton, 10000);
    await placeBtn.click();
    await humanDelay(3000, 5000);

    const confirmation = await this.tryFindFirst(SELECTORS.checkout.confirmationPage, 15000);
    return !!confirmation;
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
