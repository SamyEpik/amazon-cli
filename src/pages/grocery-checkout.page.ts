import type { Page } from 'playwright';
import { BasePage } from './base.page.js';
import { SELECTORS } from '../selectors/index.js';
import { humanDelay } from '../browser/humanize.js';
import { amazonUrl, requireGrocery } from '../core/marketplace.js';

export interface GroceryDeliveryDay {
  label: string;
  index: number;
}

export interface GroceryDeliverySlot {
  time: string;
  cost: string | null;
  dayIndex: number;
  slotIndex: number;
}

export interface GroceryCheckoutSummary {
  total: string | null;
  deliveryDays: GroceryDeliveryDay[];
  deliverySlots: GroceryDeliverySlot[];
}

export class GroceryCheckoutPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async startGroceryCheckout(): Promise<void> {
    requireGrocery();
    // Navigate to cart and click the ALM (grocery) checkout button
    await this.navigateTo(amazonUrl('/cart'));
    await humanDelay(500, 1000);

    const checkoutBtn = await this.tryFindFirst(SELECTORS.groceryCheckout.checkoutButton, 5000);
    if (!checkoutBtn) {
      // Fallback: try the localmarket cart path
      const almBuyBox = await this.tryFindFirst(['#sc-alm-buy-box'], 2000);
      const brandId = almBuyBox ? await almBuyBox.getAttribute('data-brand-id') : null;
      if (brandId) {
        await this.navigateTo(amazonUrl(`/cart/localmarket?almBrandId=${brandId}`));
        await humanDelay(500, 1000);
        const btn = await this.findFirst(SELECTORS.groceryCheckout.checkoutButton, 5000);
        await btn.click();
      } else {
        throw new Error('No grocery items found in cart. Use `amz grocery add` first.');
      }
    } else {
      await checkoutBtn.click();
    }

    await humanDelay(3000, 5000);
    await this.checkAuth();
  }

  async getSummary(): Promise<GroceryCheckoutSummary> {
    const total = await this.getText(SELECTORS.groceryCheckout.orderTotal, 5000);

    // Parse delivery day tabs
    const dayTabs = await this.findAll(SELECTORS.groceryCheckout.deliveryDayTabs, 5000);
    const deliveryDays: GroceryDeliveryDay[] = [];

    for (let i = 0; i < dayTabs.length; i++) {
      const label = await this.getLocatorText(dayTabs[i], SELECTORS.groceryCheckout.deliveryDayLabel);
      if (label) {
        deliveryDays.push({ label, index: i });
      }
    }

    // Parse time slots for currently selected day
    const deliverySlots = await this.parseTimeSlots(0);

    return { total, deliveryDays, deliverySlots };
  }

  private async parseTimeSlots(dayIndex: number): Promise<GroceryDeliverySlot[]> {
    const slotElements = await this.findAll(SELECTORS.groceryCheckout.deliveryTimeSlots, 5000);
    const slots: GroceryDeliverySlot[] = [];

    for (let i = 0; i < slotElements.length; i++) {
      const time = await this.getLocatorText(slotElements[i], SELECTORS.groceryCheckout.deliveryTimeLabel);
      const cost = await this.getLocatorText(slotElements[i], SELECTORS.groceryCheckout.deliveryTimeCost);
      if (time) {
        slots.push({ time, cost, dayIndex, slotIndex: i });
      }
    }

    return slots;
  }

  async selectDeliveryDay(dayIndex: number): Promise<GroceryDeliverySlot[]> {
    const dayTabs = await this.findAll(SELECTORS.groceryCheckout.deliveryDayTabs, 5000);
    if (dayIndex >= 0 && dayIndex < dayTabs.length) {
      await dayTabs[dayIndex].click();
      await humanDelay(1500, 2500);
    }
    return this.parseTimeSlots(dayIndex);
  }

  async selectTimeSlot(slotIndex: number): Promise<void> {
    const slots = await this.findAll(SELECTORS.groceryCheckout.deliveryTimeSlots, 5000);
    if (slotIndex >= 0 && slotIndex < slots.length) {
      await slots[slotIndex].click();
      await humanDelay(1000, 2000);
    }
  }

  async continueToReview(): Promise<void> {
    const continueBtn = await this.findFirst(SELECTORS.groceryCheckout.continueButton, 5000);
    await continueBtn.click();
    await humanDelay(2000, 4000);
  }

  async placeOrder(): Promise<boolean> {
    const placeBtn = await this.findFirst(SELECTORS.groceryCheckout.placeOrderButton, 10000);
    await placeBtn.click();
    await humanDelay(3000, 5000);

    const confirmation = await this.tryFindFirst(SELECTORS.groceryCheckout.confirmationPage, 15000);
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
