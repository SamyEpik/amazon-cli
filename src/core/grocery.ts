import type { Page } from 'playwright';
import { GroceryPage, type GroceryStore, type FulfillmentMode, type GroceryCategory, type DeliveryInfo } from '../pages/grocery.page.js';
import type { Product } from '../models/product.js';
import { defaultGroceryStore, requireGrocery, requireGroceryStore } from './marketplace.js';

// Every grocery entry point checks the marketplace feature flags first and
// throws FeatureUnavailableError (e.g. "Whole Foods is not available on Amazon.de.")
// before it touches the page.

export async function grocerySearch(page: Page, query: string, store: GroceryStore = defaultGroceryStore(), limit = 10): Promise<Product[]> {
  requireGroceryStore(store);
  const groceryPage = new GroceryPage(page);
  return groceryPage.search(query, store, limit);
}

export async function groceryCategories(page: Page, store: GroceryStore = defaultGroceryStore()): Promise<GroceryCategory[]> {
  requireGroceryStore(store);
  const groceryPage = new GroceryPage(page);
  return groceryPage.getCategories(store);
}

export async function groceryBrowse(page: Page, categoryUrl: string, limit = 10): Promise<Product[]> {
  requireGrocery();
  const groceryPage = new GroceryPage(page);
  return groceryPage.browseCategory(categoryUrl, limit);
}

export async function groceryAdd(page: Page, asin: string, quantity = 1, mode: FulfillmentMode = 'delivery'): Promise<boolean> {
  requireGrocery();
  const groceryPage = new GroceryPage(page);
  return groceryPage.addToCart(asin, quantity, mode);
}

export async function grocerySetAddress(page: Page, query: string): Promise<boolean> {
  requireGrocery();
  const groceryPage = new GroceryPage(page);
  return groceryPage.setAddress(query);
}

export async function groceryInfo(page: Page, asin: string): Promise<DeliveryInfo> {
  requireGrocery();
  const groceryPage = new GroceryPage(page);
  return groceryPage.getDeliveryInfo(asin);
}
