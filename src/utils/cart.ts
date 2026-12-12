/**
 * Pure helpers for the cart page. The cart row (div[data-asin].sc-list-item) carries language-independent
 * data attributes (verified on amazon.de): data-quantity="1", data-price="13.7" (dot decimal, no currency),
 * data-itemtype="active".
 */

/** data-quantity → positive integer, or null if missing/invalid. */
export function parseCartDataQuantity(value: string | null | undefined): number | null {
  if (value == null || !/^\s*\d+\s*$/.test(value)) return null;
  const n = parseInt(value, 10);
  return n > 0 ? n : null;
}

/** data-price ("13.7", "1234.5") → number, or null if missing/invalid. Always dot decimal, never locale-formatted. */
export function parseCartDataPrice(value: string | null | undefined): number | null {
  if (value == null || !/^\s*\d+(\.\d+)?\s*$/.test(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * True for a row of the active cart. Saved-for-later rows are excluded: they sit in #sc-saved-cart, and their
 * data-itemtype is expected to name "saved" (only "active" is verified; unknown types are kept).
 */
export function isActiveCartRow(row: { itemType: string | null; inSavedSection: boolean }): boolean {
  if (row.inSavedSection) return false;
  return !(row.itemType && /saved/i.test(row.itemType));
}

export type StepperAction = 'done' | 'increment' | 'decrement' | 'delete';

/**
 * Next single step to move a quantity stepper from `current` to `target`.
 * Never returns "decrement" at quantity 1 or below: there the decrement button is a trash icon that deletes
 * the item. A target of 0 means "delete" (handled by the delete control, not the stepper).
 */
export function nextStepperAction(current: number, target: number): StepperAction {
  if (!Number.isInteger(target) || target < 0) throw new RangeError(`Invalid target quantity ${target}`);
  if (target === 0) return 'delete';
  if (current === target) return 'done';
  if (current < target) return 'increment';
  return current > 1 ? 'decrement' : 'done';
}
