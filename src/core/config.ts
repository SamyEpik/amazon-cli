import { setConfigValue as storeSetConfigValue } from '../store/config-store.js';
import { resolveMarketplace, resetMarketplace } from './marketplace.js';

export { loadConfig, saveConfig, getConfigValue, isValidConfigKey } from '../store/config-store.js';
export type { AmzConfig } from '../store/config-store.js';

/**
 * Set a config value. `domain` is validated against the supported
 * marketplaces and stored normalized (e.g. "www.amazon.de" -> "amazon.de");
 * an unsupported value throws UnsupportedMarketplaceError.
 * Returns the value as stored.
 */
export function setConfigValue(key: string, value: string): string {
  let stored = value;
  if (key === 'domain') {
    stored = resolveMarketplace(value).domain;
  }
  storeSetConfigValue(key, stored);
  if (key === 'domain') resetMarketplace();
  return stored;
}
