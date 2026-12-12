import type { Page, Locator } from 'playwright';
import { GroceryPage } from '../pages/grocery.page.js';
import { humanDelay } from '../browser/humanize.js';
import { amazonUrl } from './marketplace.js';
import { SELECTORS } from '../selectors/index.js';

export interface AddressInfo {
  lines: string[];
  isDefault: boolean;
}

/** Trimmed, whitespace-collapsed, non-empty lines; consecutive duplicates dropped. */
export function cleanAddressLines(texts: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const t of texts) {
    const line = (t ?? '').replace(/\s+/g, ' ').trim();
    if (line && out[out.length - 1] !== line) out.push(line);
  }
  return out;
}

/** Address columns on /a/addresses (the add-address tile is left out by the selector). */
async function findAddressColumns(page: Page): Promise<Locator[]> {
  for (const sel of SELECTORS.address.addressColumn) {
    const loc = page.locator(sel);
    const count = await loc.count().catch(() => 0);
    if (count > 0) return Array.from({ length: count }, (_, i) => loc.nth(i));
  }
  return [];
}

async function countIn(parent: Locator, chain: readonly string[]): Promise<number> {
  let n = 0;
  for (const sel of chain) n += await parent.locator(sel).count().catch(() => 0);
  return n;
}

export async function listAddresses(page: Page): Promise<AddressInfo[]> {
  await page.goto(amazonUrl('/a/addresses'), { waitUntil: 'domcontentloaded' });
  await humanDelay(1000, 2000);

  const columns = await findAddressColumns(page);
  const addressData: AddressInfo[] = [];

  for (const column of columns) {
    try {
      // Read lines from the card only: the column also holds the delete popover, which repeats the field ids.
      const cardLoc = column.locator(SELECTORS.address.addressCard.join(', ')).first();
      const card = (await cardLoc.count()) > 0 ? cardLoc : column;

      let texts: string[] = [];
      for (const sel of SELECTORS.address.addressLines) {
        texts = await card.locator(sel).allTextContents().catch(() => []);
        if (texts.some((t) => t.trim())) break;
      }
      const lines = cleanAddressLines(texts);
      if (lines.length === 0) continue;

      // Default = no "Set as Default" link in the column and no "no-default" section in the card.
      // Verified only for a non-default address; the default card's look is not verified yet.
      const isDefault =
        (await countIn(column, SELECTORS.address.setDefaultLink)) === 0 &&
        (await countIn(card, SELECTORS.address.nonDefaultSection)) === 0;
      addressData.push({ lines, isDefault });
    } catch {
      continue;
    }
  }

  return addressData;
}

export async function setAddress(page: Page, query: string): Promise<boolean> {
  const groceryPage = new GroceryPage(page);
  return groceryPage.setAddress(query);
}
