import type { Page, Locator } from 'playwright';
import { BasePage } from './base.page.js';
import { SELECTORS } from '../selectors/index.js';
import type { CartItem } from '../models/product.js';
import { humanDelay } from '../browser/humanize.js';
import { amazonUrl, hasGroceryFeature } from '../core/marketplace.js';
import { AmzError } from '../errors/index.js';
import { isActiveCartRow, nextStepperAction, parseCartDataPrice, parseCartDataQuantity } from '../utils/cart.js';

/** Upper bound of stepper clicks for one quantity update (one click = one unit). */
const MAX_STEPPER_STEPS = 30;
/** Upper bound of delete clicks for one `cart clear` pass. */
const MAX_CLEAR_ITEMS = 100;

export interface CartContents {
  items: CartItem[];
  subtotal: number | null;
  groceryItems: CartItem[];
  grocerySubtotal: number | null;
}

export class CartPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async navigateToCart(): Promise<void> {
    await this.navigateTo(amazonUrl('/cart'));
    await humanDelay(500, 1500);
  }

  async listItems(): Promise<CartContents> {
    await this.navigateToCart();

    // Parse regular Amazon cart items
    const regularItems = await this.parseCartItems();
    const subtotalText = await this.getText(SELECTORS.cart.cartSubtotal, 3000);

    // Check for Whole Foods / Amazon Fresh collapsed cart section
    // (skipped on marketplaces without a grocery store, e.g. Amazon.de)
    const almSection = hasGroceryFeature()
      ? await this.tryFindFirst(['[id*="sc-localmarket-cart"]'], 2000)
      : null;
    let groceryItems: CartItem[] = [];
    let grocerySubtotal: number | null = null;

    if (almSection) {
      // Get the brand ID from the ALM section
      const almBuyBox = await this.tryFindFirst(['#sc-alm-buy-box'], 2000);
      const brandId = almBuyBox ? await almBuyBox.getAttribute('data-brand-id') : null;

      if (brandId) {
        // Navigate to the localmarket cart to get WF/Fresh items
        await this.navigateTo(amazonUrl(`/cart/localmarket?almBrandId=${brandId}`));
        await humanDelay(500, 1500);
        groceryItems = await this.parseCartItems();
        const grocerySubtotalText = await this.getText(SELECTORS.cart.cartSubtotal, 3000);
        grocerySubtotal = this.parsePrice(grocerySubtotalText);
      }
    }

    return {
      items: regularItems,
      subtotal: this.parsePrice(subtotalText),
      groceryItems,
      grocerySubtotal,
    };
  }

  /** Brand id of the Whole Foods / Fresh (localmarket) cart, or null. No probe if the marketplace has no grocery store. */
  private async getGroceryBrandId(): Promise<string | null> {
    if (!hasGroceryFeature()) return null;
    const almBuyBox = await this.tryFindFirst(['#sc-alm-buy-box'], 2000);
    return almBuyBox ? await almBuyBox.getAttribute('data-brand-id') : null;
  }

  /** Cart rows of the active cart on the current page (saved-for-later rows left out). */
  private async findActiveRows(timeout = 5000): Promise<Locator[]> {
    const rows = await this.findAll(SELECTORS.cart.cartItems, timeout);
    const active: Locator[] = [];
    for (const row of rows) {
      const info = await row
        .evaluate((el) => ({
          asin: el.getAttribute('data-asin'),
          itemType: el.getAttribute('data-itemtype'),
          inSavedSection: !!el.closest('#sc-saved-cart'),
          // A deleted row stays in the DOM as a "was removed" stub.
          removed: el.getAttribute('data-removed') === 'true',
        }))
        .catch(() => null);
      if (!info || !info.asin || info.removed) continue;
      if (isActiveCartRow(info)) active.push(row);
    }
    return active;
  }

  /** Active-cart row for an ASIN on the current page, or null. Re-queried each time (rows re-render after updates). */
  private async findRow(asin: string, timeout = 3000): Promise<Locator | null> {
    for (const row of await this.findActiveRows(timeout)) {
      if ((await row.getAttribute('data-asin').catch(() => null)) === asin) return row;
    }
    return null;
  }

  private async parseCartItems(): Promise<CartItem[]> {
    const itemLocators = await this.findActiveRows(5000);
    const items: CartItem[] = [];

    for (const loc of itemLocators) {
      try {
        const asin = await loc.getAttribute('data-asin');
        if (!asin) continue;

        const title =
          (await this.getLocatorText(loc, SELECTORS.cart.cartItemTitle)) ??
          (await loc.getAttribute('data-producttitle').catch(() => null))?.trim() ??
          null;
        if (!title) continue;

        // data-price / data-quantity are language-independent; fall back to the visible text.
        let price = parseCartDataPrice(await loc.getAttribute('data-price').catch(() => null));
        if (price === null) price = this.parsePrice(await this.getLocatorText(loc, SELECTORS.cart.cartItemPrice));

        const quantity = await this.readRowQuantity(loc);
        const imageUrl = await this.getLocatorAttr(loc, SELECTORS.cart.cartItemImage, 'src');

        items.push({
          asin,
          title,
          price,
          quantity: quantity ?? 1,
          imageUrl,
        });
      } catch {
        continue;
      }
    }

    return items;
  }

  /** Quantity of a row: data-quantity, then the stepper value, then the quantity input/select. */
  private async readRowQuantity(row: Locator): Promise<number | null> {
    const fromAttr = parseCartDataQuantity(await row.getAttribute('data-quantity', { timeout: 1000 }).catch(() => null));
    if (fromAttr !== null) return fromAttr;
    const fromStepper = parseCartDataQuantity(await this.getLocatorText(row, SELECTORS.cart.cartQtyStepperValue));
    if (fromStepper !== null) return fromStepper;
    return parseCartDataQuantity(await this.getLocatorInputValue(row, SELECTORS.cart.cartItemQuantity));
  }

  /** Quantity shown by the row's stepper (the visible control), then the other sources. */
  private async readStepperQuantity(row: Locator): Promise<number | null> {
    const fromStepper = parseCartDataQuantity(await this.getLocatorText(row, SELECTORS.cart.cartQtyStepperValue));
    if (fromStepper !== null) return fromStepper;
    return this.readRowQuantity(row);
  }

  async updateQuantity(asin: string, quantity: number): Promise<boolean> {
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new AmzError(`Invalid quantity ${quantity}. Use a whole number (0 removes the item).`);
    }
    // Quantity 0 = delete via the item's delete control (never via the stepper's trash button).
    if (quantity === 0) return this.removeItem(asin);

    await this.navigateToCart();
    if (await this.updateQtyOnCurrentPage(asin, quantity)) return true;

    // Try WF/Fresh cart
    const brandId = await this.getGroceryBrandId();
    if (brandId) {
      await this.navigateTo(amazonUrl(`/cart/localmarket?almBrandId=${brandId}`));
      await humanDelay(500, 1500);
      if (await this.updateQtyOnCurrentPage(asin, quantity)) return true;
    }

    return false;
  }

  private async updateQtyOnCurrentPage(asin: string, quantity: number): Promise<boolean> {
    const row = await this.findRow(asin);
    if (!row) return false;

    const stepper = row.locator(SELECTORS.cart.cartQtyStepper.join(', ')).first();
    if ((await stepper.count()) > 0) return this.updateQtyWithStepper(asin, quantity);

    // Fallback: old <select> quantity control
    for (const sel of SELECTORS.cart.cartItemQuantity) {
      try {
        const qtyEl = row.locator(sel).first();
        if ((await qtyEl.count()) === 0) continue;
        const tag = await qtyEl.evaluate((el) => el.tagName.toLowerCase());
        if (tag !== 'select') continue; // amazon.de: hidden <input type=number>; cannot selectOption on it
        await qtyEl.selectOption(String(quantity));
        await humanDelay(1500, 2500);
        const actual = await qtyEl.inputValue({ timeout: 2000 }).catch(() => null);
        return actual === null || parseInt(actual) === quantity;
      } catch {
        continue;
      }
    }
    return false;
  }

  /**
   * Moves the quantity stepper one step at a time, re-reading the value after every click. Bounded; stops
   * (returns false) as soon as a click has no visible effect. Never clicks decrement at quantity 1 (trash icon).
   */
  private async updateQtyWithStepper(asin: string, target: number): Promise<boolean> {
    let row = await this.findRow(asin);
    if (!row) return false;
    let current = await this.readStepperQuantity(row);
    if (current === null) return false;
    if (Math.abs(target - current) > MAX_STEPPER_STEPS) {
      throw new AmzError(
        `Changing the quantity from ${current} to ${target} needs more than ${MAX_STEPPER_STEPS} stepper clicks. Change it in the browser.`,
      );
    }

    for (let step = 0; step <= MAX_STEPPER_STEPS; step++) {
      const action = nextStepperAction(current, target);
      if (action === 'done') break;
      if (action === 'delete') return false; // unreachable: target >= 1 here

      const stepper = row.locator(SELECTORS.cart.cartQtyStepper.join(', ')).first();
      if (action === 'decrement') {
        // Double check before a decrement: value > 1 and the button is not in its "trash" (delete) state.
        const decStatus = await stepper.getAttribute('data-a-decrement-status', { timeout: 1000 }).catch(() => null);
        if (current <= 1 || decStatus === 'trash') return false;
      }
      const chain = action === 'increment' ? SELECTORS.cart.cartQtyStepperIncrement : SELECTORS.cart.cartQtyStepperDecrement;
      const button = stepper.locator(chain.join(', ')).first();
      if ((await button.count()) === 0) return false;
      try {
        await button.click({ timeout: 3000 });
      } catch {
        return false;
      }

      const next = await this.waitForQuantityChange(asin, current);
      if (next === null) return false; // no change: stop, do not click again
      current = next;
      row = await this.findRow(asin);
      if (!row) return false;
    }

    // Final check after the cart has settled
    await humanDelay(800, 1500);
    const finalRow = await this.findRow(asin);
    if (!finalRow) return false;
    return (await this.readStepperQuantity(finalRow)) === target;
  }

  /** Polls the row until its quantity differs from `before`; returns the new value, or null on timeout. */
  private async waitForQuantityChange(asin: string, before: number, timeoutMs = 8000): Promise<number | null> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 500));
      const row = await this.findRow(asin, 1000);
      if (!row) continue;
      const q = await this.readStepperQuantity(row);
      if (q !== null && q !== before) {
        // Let the update settle, then read once more
        await humanDelay(600, 1000);
        const settledRow = await this.findRow(asin, 1000);
        return settledRow ? await this.readStepperQuantity(settledRow) : q;
      }
    }
    return null;
  }

  async removeItem(asin: string): Promise<boolean> {
    // Try regular cart first
    await this.navigateToCart();
    if (await this.removeFromCurrentPage(asin)) return true;

    // Try WF/Fresh cart
    const brandId = await this.getGroceryBrandId();
    if (brandId) {
      await this.navigateTo(amazonUrl(`/cart/localmarket?almBrandId=${brandId}`));
      await humanDelay(500, 1500);
      if (await this.removeFromCurrentPage(asin)) return true;
    }

    return false;
  }

  /** Deletes the active-cart row with this data-asin (only that row) and waits until it is gone. */
  private async removeFromCurrentPage(asin: string): Promise<boolean> {
    const row = await this.findRow(asin);
    if (!row) return false;
    const before = await this.countActiveRows(asin);
    if (!(await this.clickFirstMatch(row, SELECTORS.cart.cartItemDelete))) return false;
    return this.waitForRowCountBelow(before, asin);
  }

  async clearCart(): Promise<number> {
    let totalRemoved = 0;

    // Clear regular cart
    await this.navigateToCart();
    totalRemoved += await this.clearCurrentPage();

    // Clear WF/Fresh cart if present
    const brandId = await this.getGroceryBrandId();
    if (brandId) {
      await this.navigateTo(amazonUrl(`/cart/localmarket?almBrandId=${brandId}`));
      await humanDelay(500, 1500);
      totalRemoved += await this.clearCurrentPage();
    }

    return totalRemoved;
  }

  /** Deletes active-cart rows one by one. Saved-for-later rows are never touched. */
  private async clearCurrentPage(): Promise<number> {
    let removed = 0;
    for (let i = 0; i < MAX_CLEAR_ITEMS; i++) {
      const rows = await this.findActiveRows(3000);
      if (rows.length === 0) break;
      const countBefore = rows.length;
      if (!(await this.clickFirstMatch(rows[0], SELECTORS.cart.cartItemDelete))) break;
      await humanDelay(1500, 2500);
      if (await this.waitForRowCountBelow(countBefore)) {
        removed++;
      } else {
        break; // delete didn't work, stop to avoid infinite loop
      }
    }
    return removed;
  }

  /** Number of active-cart rows, optionally only those with this ASIN. */
  private async countActiveRows(asin?: string): Promise<number> {
    const rows = await this.findActiveRows(1000);
    if (!asin) return rows.length;
    let n = 0;
    for (const row of rows) {
      if ((await row.getAttribute('data-asin').catch(() => null)) === asin) n++;
    }
    return n;
  }

  private async waitForRowCountBelow(before: number, asin?: string, timeoutMs = 6000): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 500));
      if ((await this.countActiveRows(asin)) < before) return true;
    }
    return false;
  }

  private async getLocatorText(parent: Locator, chain: readonly string[]): Promise<string | null> {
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

  private async getLocatorInputValue(parent: Locator, chain: readonly string[]): Promise<string | null> {
    for (const sel of chain) {
      try {
        const val = await parent.locator(sel).first().inputValue({ timeout: 1000 });
        if (val) return val;
      } catch {
        continue;
      }
    }
    return null;
  }

  private async getLocatorAttr(parent: Locator, chain: readonly string[], attr: string): Promise<string | null> {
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

  /** Clicks the first match of the chain inside `parent`. Returns false if nothing matched or the click failed. */
  private async clickFirstMatch(parent: Locator, chain: readonly string[]): Promise<boolean> {
    for (const sel of chain) {
      try {
        const el = parent.locator(sel).first();
        if ((await el.count()) > 0) {
          await el.click({ timeout: 3000 });
          return true;
        }
      } catch {
        continue;
      }
    }
    return false;
  }
}
