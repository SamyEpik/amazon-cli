import pc from 'picocolors';
import { loadConfig, setConfigValue, getConfigValue, type AmzConfig } from '../core/config.js';
import { getMarketplace, marketplaceSource, resetMarketplace, MARKETPLACES } from '../core/marketplace.js';
import { AmzError } from '../errors/index.js';

/** All config keys, in display order. The check below fails to compile if AmzConfig gets a key that is not listed. */
export const CONFIG_KEYS = ['domain', 'browserPath', 'defaultStore', 'defaultHeadless', 'defaultLimit', 'defaultTimeout'] as const satisfies readonly (keyof AmzConfig)[];
type MissingConfigKey = Exclude<keyof AmzConfig, (typeof CONFIG_KEYS)[number]>;
const _allKeysListed: [MissingConfigKey] extends [never] ? true : never = true;
void _allKeysListed;

export function configSetCommand(key: string, value: string): void {
  let stored: string;
  try {
    stored = setConfigValue(key, value);
  } catch (err) {
    if (err instanceof AmzError) throw err;
    throw new AmzError(err instanceof Error ? err.message : String(err));
  }
  console.log(pc.green(`\n  Set ${key} = ${stored}\n`));
  if (key === 'domain') {
    const mp = MARKETPLACES[stored];
    if (process.env.AMAZON_DOMAIN) {
      console.log(pc.yellow(`  Note: the AMAZON_DOMAIN env var (${process.env.AMAZON_DOMAIN}) overrides this setting.\n`));
    } else {
      console.log(pc.dim(`  Marketplace is now ${mp.name}. Run \`amz login\` if you are not logged in there yet.\n`));
    }
  }
}

export function configGetCommand(key?: string): void {
  if (!key) {
    configListCommand();
    return;
  }
  try {
    const val = getConfigValue(key);
    console.log(`\n  ${pc.cyan(key)} = ${val !== undefined ? val : pc.dim('(not set)')}\n`);
  } catch (err) {
    throw new AmzError(err instanceof Error ? err.message : String(err));
  }
}

function printActiveMarketplace(): void {
  const source = marketplaceSource();
  const sourceLabel = source === 'env' ? 'AMAZON_DOMAIN env var' : source === 'config' ? 'config' : 'default';
  try {
    resetMarketplace();
    const mp = getMarketplace();
    console.log(`  ${pc.dim('Active marketplace:')} ${mp.name} (${mp.baseUrl}) ${pc.dim(`[from ${sourceLabel}]`)}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.log(`  ${pc.dim('Active marketplace:')} ${pc.red(message)} ${pc.dim(`[from ${sourceLabel}]`)}`);
  }
}

export function configListCommand(): void {
  const config = loadConfig();
  const entries = Object.entries(config);
  console.log('');
  printActiveMarketplace();
  console.log('');
  if (entries.length === 0) {
    console.log(pc.dim('  No config values set. Use `amz config set <key> <value>`.'));
    console.log(pc.dim(`  Valid keys: ${CONFIG_KEYS.join(', ')}\n`));
    return;
  }
  for (const [k, v] of entries) {
    console.log(`  ${pc.cyan(k)} = ${v}`);
  }
  console.log('');
}
