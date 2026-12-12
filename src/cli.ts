import { Command } from 'commander';
import { handleError } from './errors/index.js';
import { loadConfig } from './store/config-store.js';
import { loginCommand } from './commands/login.js';
import { searchCommand } from './commands/search.js';
import { productCommand } from './commands/product.js';
import { cartListCommand, cartAddCommand, cartRemoveCommand, cartUpdateCommand, cartClearCommand } from './commands/cart.js';
import { staplesListCommand, staplesAddCommand, staplesRemoveCommand, staplesOrderCommand, staplesEditCommand } from './commands/staples.js';
import { ordersCommand, orderDetailCommand, orderTrackCommand, orderReorderCommand, orderCancelCommand, orderReturnCommand } from './commands/orders.js';
import { checkoutCommand } from './commands/checkout.js';
import { grocerySearchCommand, groceryCategoriesCommand, groceryBrowseCommand, groceryAddCommand, grocerySetAddressCommand, groceryInfoCommand } from './commands/grocery.js';
import { addressListCommand, addressSetCommand } from './commands/address.js';
import { subscribeListCommand, subscribeInfoCommand, subscribeAddCommand } from './commands/subscribe.js';
import { configSetCommand, configGetCommand, configListCommand, CONFIG_KEYS } from './commands/config.js';
import { getMarketplace, availableGroceryStores, defaultGroceryStore, groceryStoreName } from './core/marketplace.js';
import { supportedOrderPeriods } from './core/order-periods.js';

const program = new Command();

/**
 * Grocery help texts reflect what the active marketplace offers. They must
 * never throw: an invalid `domain` must not break `amz config set domain ...`.
 */
function groceryHelp(): { group: string; store: string; checkout: string } {
  try {
    const mp = getMarketplace();
    const stores = availableGroceryStores();
    if (stores.length === 0) {
      return {
        group: `Whole Foods & Amazon Fresh grocery shopping (not available on ${mp.name})`,
        store: 'Store: wholefoods or fresh (not available on this marketplace)',
        checkout: `Checkout the grocery cart (not available on ${mp.name})`,
      };
    }
    const names = stores.map(groceryStoreName).join(' & ');
    return {
      group: `${names} grocery shopping on ${mp.name}`,
      store: `Store: ${stores.join(' or ')} (default: ${defaultGroceryStore()})`,
      checkout: `Checkout the ${names} cart`,
    };
  } catch {
    return {
      group: 'Whole Foods & Amazon Fresh grocery shopping',
      store: 'Store: wholefoods or fresh',
      checkout: 'Checkout Whole Foods / Amazon Fresh cart',
    };
  }
}
const GROCERY_HELP = groceryHelp();

/** Price option value: accepts a decimal comma ("29,99") as well as a point ("29.99"). */
function parsePriceArg(value: string): number {
  return parseFloat(value.replace(',', '.'));
}

program
  .name('amz')
  .description('Amazon shopping CLI (marketplace: AMAZON_DOMAIN env var or `amz config set domain`, default amazon.de)')
  .version('2.0.0')
  .option('--headed', 'Run browser in headed mode (default)', true)
  .option('--headless', 'Run browser in headless mode')
  .option('--debug', 'Enable debug output')
  .option('--timeout <ms>', 'Browser timeout in milliseconds')
  .option('--output <format>', 'Output format: table (default) or json')
  .option('--non-interactive', 'Disable interactive prompts (auto-confirm)');

function getGlobalOpts() {
  const opts = program.opts();
  const config = loadConfig();
  if (opts.debug) {
    process.env.AMZ_DEBUG = '1';
  }
  if (opts.nonInteractive) {
    process.env.AMZ_NON_INTERACTIVE = '1';
  }
  return {
    headless: opts.headless ?? config.defaultHeadless ?? false,
    timeout: opts.timeout ? parseInt(opts.timeout) : config.defaultTimeout ?? 30000,
    debug: opts.debug ?? false,
    output: opts.output as string | undefined,
    defaultStore: config.defaultStore,
    defaultLimit: config.defaultLimit,
  };
}

// amz login
program
  .command('login')
  .description('Log in to Amazon (opens browser for manual login)')
  .action(async () => {
    try {
      await loginCommand(getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

// amz search <query>
program
  .command('search <query>')
  .description('Search for products')
  .option('--sort <type>', 'Sort: price-asc, price-desc, rating, newest, best-seller')
  .option('--prime', 'Filter Prime-eligible only (not supported on every marketplace, e.g. not on Amazon.de yet)')
  .option('--max-price <price>', 'Maximum price filter (e.g. 29.99 or 29,99)', parsePriceArg)
  .option('--limit <n>', 'Number of results', parseInt)
  .option('--add', 'Interactive: select results to add to cart')
  .action(async (query, opts) => {
    try {
      const g = getGlobalOpts();
      await searchCommand(query, { ...g, ...opts, limit: opts.limit ?? g.defaultLimit });
    } catch (err) {
      handleError(err);
    }
  });

// amz product <ASIN>
program
  .command('product <asin>')
  .description('View product details')
  .option('--add', 'Add to cart')
  .action(async (asin, opts) => {
    try {
      await productCommand(asin, { ...getGlobalOpts(), ...opts });
    } catch (err) {
      handleError(err);
    }
  });

// amz cart
const cart = program.command('cart').description('Manage shopping cart');

cart
  .command('list')
  .description('Show cart contents')
  .action(async () => {
    try {
      await cartListCommand(getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

cart
  .command('add <asin> [qty]')
  .description('Add product to cart')
  .action(async (asin, qty) => {
    try {
      await cartAddCommand(asin, qty, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

cart
  .command('update <asin> <qty>')
  .description('Update item quantity in cart')
  .action(async (asin, qty) => {
    try {
      await cartUpdateCommand(asin, qty, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

cart
  .command('remove <asin>')
  .description('Remove product from cart')
  .action(async (asin) => {
    try {
      await cartRemoveCommand(asin, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

cart
  .command('clear')
  .description('Clear all items from cart')
  .action(async () => {
    try {
      await cartClearCommand(getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

// amz staples
const staples = program.command('staples').description('Manage staple items');

staples
  .command('list [category]')
  .description('List saved staples')
  .action((category) => {
    try {
      staplesListCommand(category, getGlobalOpts().output);
    } catch (err) {
      handleError(err);
    }
  });

staples
  .command('add')
  .description('Add a staple item')
  .option('--asin <asin>', 'Product ASIN')
  .option('--qty <quantity>', 'Quantity')
  .option('--category <category>', 'Category name')
  .action(async (opts) => {
    try {
      await staplesAddCommand({ ...getGlobalOpts(), ...opts });
    } catch (err) {
      handleError(err);
    }
  });

staples
  .command('edit <asin>')
  .description('Edit a staple item quantity or category')
  .option('--qty <quantity>', 'New quantity')
  .option('--category <category>', 'New category name')
  .action((asin, opts) => {
    try {
      staplesEditCommand(asin, opts);
    } catch (err) {
      handleError(err);
    }
  });

staples
  .command('remove <name-or-asin>')
  .description('Remove a staple')
  .action((nameOrAsin) => {
    try {
      staplesRemoveCommand(nameOrAsin);
    } catch (err) {
      handleError(err);
    }
  });

staples
  .command('order [category]')
  .description('Order staples (multi-select, add to cart)')
  .action(async (category) => {
    try {
      await staplesOrderCommand(category, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

/** Order periods of the active marketplace for help text. Never throws (see groceryHelp). */
function ordersPeriodHelp(): string {
  try {
    return supportedOrderPeriods(getMarketplace().domain).join(', ');
  } catch {
    return '30d, 3m, 1y';
  }
}

// amz orders
const orders = program.command('orders').description('View order history');

orders
  .command('list [period]')
  .description(`View orders. Period: ${ordersPeriodHelp()} (default 3m)`)
  .action(async (period) => {
    try {
      await ordersCommand(period, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

// Make `amz orders` without subcommand also list orders
orders.action(async (opts, cmd) => {
  if (cmd.args.length === 0) {
    try {
      await ordersCommand(undefined, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  }
});

orders
  .command('detail <id>')
  .description('View specific order details')
  .action(async (id) => {
    try {
      await orderDetailCommand(id, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

orders
  .command('track <id>')
  .description('Track a specific order')
  .action(async (id) => {
    try {
      await orderTrackCommand(id, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

orders
  .command('reorder <id>')
  .description('Re-add all items from a past order to cart')
  .action(async (id) => {
    try {
      await orderReorderCommand(id, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

orders
  .command('cancel <id>')
  .description('Cancel an unshipped order')
  .action(async (id) => {
    try {
      await orderCancelCommand(id, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

orders
  .command('return <id>')
  .description('Initiate a return for an order')
  .action(async (id) => {
    try {
      await orderReturnCommand(id, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

// amz grocery
const grocery = program.command('grocery').description(GROCERY_HELP.group);

grocery
  .command('setaddress <query>')
  .description('Set delivery address (matches against saved addresses)')
  .action(async (query) => {
    try {
      await grocerySetAddressCommand(query, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

grocery
  .command('info <asin>')
  .description('Check delivery/pickup availability for a grocery item')
  .action(async (asin) => {
    try {
      await groceryInfoCommand(asin, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

grocery
  .command('search <query>')
  .description('Search grocery items')
  .option('--store <store>', GROCERY_HELP.store)
  .option('--limit <n>', 'Number of results', parseInt)
  .option('--add', 'Interactive: select results to add to cart')
  .option('--pickup', 'Add items for pickup instead of delivery')
  .action(async (query, opts) => {
    try {
      const g = getGlobalOpts();
      await grocerySearchCommand(query, { ...g, ...opts, store: opts.store ?? g.defaultStore, limit: opts.limit ?? g.defaultLimit });
    } catch (err) {
      handleError(err);
    }
  });

grocery
  .command('categories')
  .description('List grocery categories')
  .option('--store <store>', GROCERY_HELP.store)
  .action(async (opts) => {
    try {
      const g = getGlobalOpts();
      await groceryCategoriesCommand({ ...g, ...opts, store: opts.store ?? g.defaultStore });
    } catch (err) {
      handleError(err);
    }
  });

grocery
  .command('browse <category>')
  .description('Browse a grocery category')
  .option('--store <store>', GROCERY_HELP.store)
  .option('--limit <n>', 'Number of results', parseInt)
  .option('--add', 'Interactive: select results to add to cart')
  .option('--pickup', 'Add items for pickup instead of delivery')
  .action(async (category, opts) => {
    try {
      const g = getGlobalOpts();
      await groceryBrowseCommand(category, { ...g, ...opts, store: opts.store ?? g.defaultStore, limit: opts.limit ?? g.defaultLimit });
    } catch (err) {
      handleError(err);
    }
  });

grocery
  .command('add <asin> [qty]')
  .description('Add grocery item to cart')
  .option('--pickup', 'Add for pickup instead of delivery')
  .action(async (asin, qty, opts) => {
    try {
      await groceryAddCommand(asin, qty, { ...getGlobalOpts(), ...opts });
    } catch (err) {
      handleError(err);
    }
  });

// amz address
const address = program.command('address').description('Manage delivery addresses');

address
  .command('list')
  .description('Show saved addresses')
  .action(async () => {
    try {
      await addressListCommand(getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

address
  .command('set <query>')
  .description('Set active delivery address (matches against saved addresses)')
  .action(async (query) => {
    try {
      await addressSetCommand(query, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

// amz subscribe
const subscribe = program.command('subscribe').description('Manage Subscribe & Save');

subscribe
  .command('list')
  .description('List active subscriptions')
  .action(async () => {
    try {
      await subscribeListCommand(getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

subscribe
  .command('info <asin>')
  .description('Check if a product supports Subscribe & Save')
  .action(async (asin) => {
    try {
      await subscribeInfoCommand(asin, getGlobalOpts());
    } catch (err) {
      handleError(err);
    }
  });

subscribe
  .command('add <asin>')
  .description('Subscribe to a product and add to cart')
  .option('--frequency <n>', 'Frequency option (1-based index from `subscribe info`)', parseInt)
  .action(async (asin, opts) => {
    try {
      await subscribeAddCommand(asin, { ...getGlobalOpts(), ...opts });
    } catch (err) {
      handleError(err);
    }
  });

// amz checkout
program
  .command('checkout')
  .description('Checkout cart')
  .option('--dry-run', 'Show summary without purchasing')
  .option('--grocery', GROCERY_HELP.checkout)
  .option('--slot <index>', 'Select delivery slot by index', parseInt)
  .action(async (opts) => {
    try {
      await checkoutCommand({ ...getGlobalOpts(), ...opts });
    } catch (err) {
      handleError(err);
    }
  });

// amz config
const config = program.command('config').description('Manage CLI configuration');

config
  .command('set <key> <value>')
  .description(`Set a config value (keys: ${CONFIG_KEYS.join(', ')})`)
  .action((key, value) => {
    try {
      configSetCommand(key, value);
    } catch (err) {
      handleError(err);
    }
  });

config
  .command('get [key]')
  .description('Get a config value (omit key to list all)')
  .action((key) => {
    try {
      configGetCommand(key);
    } catch (err) {
      handleError(err);
    }
  });

config
  .command('list')
  .description('List all config values and the active marketplace')
  .action(() => {
    try {
      configListCommand();
    } catch (err) {
      handleError(err);
    }
  });

program.parse();
