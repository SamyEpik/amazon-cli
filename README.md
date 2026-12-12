# amz - Amazon Shopping CLI

> **Fork note:** This is a fork of [PFJF123/amazon-cli](https://github.com/PFJF123/amazon-cli). It makes the marketplace configurable. The default marketplace is **amazon.de**. You can still select amazon.com. See [Marketplace](#marketplace) and [Supported on amazon.de](#supported-on-amazonde).

A command-line interface, MCP server, and programmatic API for Amazon shopping. Search products, manage your cart, place orders, track deliveries, and manage Subscribe & Save (Spar-Abo on amazon.de). On amazon.com, it also handles Whole Foods and Amazon Fresh groceries.

Built with [Playwright](https://playwright.dev/), [Commander.js](https://github.com/tj/commander.js/), and the [Model Context Protocol](https://modelcontextprotocol.io/).

## Three Entry Points

```
amz search "kaffee"                         # CLI
node dist/mcp.js                            # MCP server (stdio) for Claude Desktop
import { searchProducts } from 'amazon-cli' # Programmatic API
```

## Features

- **Configurable marketplace** - amazon.de (default) or amazon.com
- **Search** - Find products with filters for price, Prime eligibility (amazon.com only), and sort order
- **Product details** - View pricing, ratings, and availability for any ASIN
- **Cart management** - Add, remove, update quantities, and clear your cart
- **Checkout** - Review order summary, select delivery slots, and place orders
- **Locale-aware numbers** - Parses German and English price, rating, and count formats; prints in the marketplace locale and currency
- **Whole Foods & Fresh** (amazon.com only) - Search, browse categories, add grocery items with delivery or pickup
- **Grocery checkout** (amazon.com only) - Separate checkout flow with delivery window selection
- **Order history** - View past orders, track packages, reorder, cancel, return
- **Staples** - Save frequently ordered items and batch-add them to cart
- **Subscribe & Save / Spar-Abo** - View subscriptions, check availability, subscribe to products
- **Address management** - List saved addresses and switch delivery location
- **CAPTCHA handling** - Pauses and waits for you to solve CAPTCHAs, then resumes
- **MCP server** - 32 tools for AI agents (Claude Desktop, etc.)
- **Non-interactive mode** - Auto-confirm prompts for scripting and MCP
- **Health check** - Test script to detect Amazon selector breakage

## Prerequisites

- **Node.js** 22+
- **Google Chrome** or **Chromium** installed locally (see [Browser](#browser))

## Install

```bash
git clone <url-of-this-fork> amazon-cli
cd amazon-cli
git checkout amazon-de
npm install
npm run build
npm link  # makes `amz` and `amazon-cli` available globally
```

## Quick Start (amazon.de)

```bash
# Log in (opens the browser for manual login - session is saved)
amz login

# Search for products
amz search "kaffeebohnen" --limit 5

# Add to cart and preview the checkout
amz cart add B0ASIN1234
amz checkout --dry-run
```

`amz checkout` without `--dry-run` places a real order. See [Safety](#safety).

### Login

`amz login` opens a browser window on the sign-in page of the active marketplace. Log in there yourself. The sign-in is identifier-first: enter your email or phone number, continue, then enter your password. Complete 2FA if Amazon asks for it. The CLI waits up to 5 minutes and then saves the session. It never types or stores your password.

### Browser

The CLI uses Google Chrome if it is installed. If Chrome is not found, it falls back to a system Chromium (`/usr/bin/chromium`, `/usr/bin/chromium-browser`, `/snap/bin/chromium`, or `/Applications/Chromium.app/Contents/MacOS/Chromium`).

To use a different binary, set a path. The env var has priority over the config value:

```bash
AMZ_BROWSER_PATH=/usr/bin/chromium amz search "kaffee"
amz config set browserPath /usr/bin/chromium
```

### Tests

```bash
npm test   # unit tests: number parsing, marketplace, order periods, cart helpers
```

The unit tests run offline. They do not start a browser.

## Marketplace

The active marketplace comes from the first of these that is set:

1. The `AMAZON_DOMAIN` env var
2. The `domain` config value (`amz config set domain amazon.de` or `amz config set domain amazon.com`)
3. The default: `amazon.de`

```bash
AMAZON_DOMAIN=amazon.com amz search "coffee"   # one command on amazon.com
amz config set domain amazon.com               # switch permanently
amz config list                                # shows the active marketplace and where it comes from
```

`amz config set domain` also accepts `www.amazon.de`, `https://www.amazon.de/`, or `de`. It stores the normalized value (`amazon.de`).

A marketplace defines:

| Setting | amazon.de | amazon.com |
|---------|-----------|------------|
| Base URL | `https://www.amazon.de` | `https://www.amazon.com` |
| Login `openid.assoc_handle` | `deflex` | `usflex` |
| Locale | `de-DE` | `en-US` |
| Currency | `EUR` | `USD` |
| Features | Subscribe & Save (Spar-Abo) | Whole Foods, Amazon Fresh, Subscribe & Save |
| `--prime` search filter | not supported | supported |

Other domains are rejected with an `Unsupported marketplace "..."` error.

To add a marketplace, add an entry to `MARKETPLACES` in `src/core/marketplace.ts`. If `amz orders list` must accept extra periods there, also add an entry to `ORDER_PERIODS` in `src/core/order-periods.ts`. German text fallbacks sit next to the English ones, mostly in `src/selectors/index.ts` and some page objects in `src/pages/`. A marketplace in another language needs its own text fallbacks.

**After you switch the marketplace, run `amz login` again.** Cookies are stored per domain, so a login on amazon.de does not log you in on amazon.com. The MCP server reads the marketplace when it starts. Restart it after a change.

## Number Handling

Prices, ratings, and counts are parsed from both formats that amazon.de can show:

- German UI: `29,99 €`, `4,5 von 5 Sternen`, `1.234`
- English UI on amazon.de: `€29.99`, `(57.4K)`

Output is formatted in the locale and currency of the marketplace. On amazon.de, prices print as `29,99 €`, ratings as `4,5`, and counts as `1.234`. On amazon.com, they print as `$29.99`, `4.5`, and `1,234`.

`--max-price` accepts a decimal comma or a decimal point: `--max-price 29,99` and `--max-price 29.99` are the same.

## Supported on amazon.de

Verified live on 2026-12-12 with an account that had the site language set to English, a delivery location in Austria, no Prime, no orders, and no subscriptions.

| Status | Commands and features |
|--------|-----------------------|
| **Verified working** | `login`; `search` (prices, ratings, and review counts in EUR; `--max-price`; `--sort price-asc`); `product`; `cart add` / `list` / `update` / `remove` / `clear`; `checkout --dry-run` (reads the cart only, never opens the checkout page); `orders list` (empty state and periods `30d`, `3m`, `1y`, and a year from 2020 to the current year; `6m` and `all` are not offered by amazon.de and are rejected); `address list`; `subscribe list` (empty state); `config`; `staples list` / `add` / `edit` / `remove` (local file) |
| **Implemented, not verified live** | Real checkout (never run, by design); `orders detail` / `track` / `cancel` / `return` / `reorder` and the parsing of order cards (the test account had no orders; tested with English strings only); `subscribe info` / `add` for Spar-Abo (the new amazon.de product-page layout was implemented from saved HTML; a subscription was never created); `address set`; `staples order`; German wording on logged-in pages (cart, checkout, orders, addresses). Selectors on these pages do not depend on the language where possible. German strings on logged-out pages were verified. |
| **Not supported** | Whole Foods (does not exist on amazon.de). Amazon Fresh (the storefront redirects to the home page; for the tested location amazon.de shows "Amazon Fresh ist für diesen Standort nicht verfügbar."). All `grocery` commands, `checkout --grocery`, and the `grocery_*` MCP tools return "... is not available on Amazon.de.". The `--prime` search filter (the amazon.de refinement id is not known; the command fails with a clear error). |

## Safety

- `amz checkout` without `--dry-run` places a real order.
- In non-interactive mode (`--non-interactive`, `AMZ_NON_INTERACTIVE=1`, or no TTY on stdin), all confirmations are accepted automatically. This includes "Place this order?". Do not run `amz checkout` without `--dry-run` in scripts unless you want to place the order.
- `amz checkout --dry-run` shows the cart and stops. It does not open the checkout page.
- The MCP `checkout` tool and the library `placeOrder()` use a dry run unless `dryRun` is `false`. Their dry run opens the checkout page to read the summary, but it does not place the order.

## CLI Usage

### Search

```bash
amz search "kabellose kopfhörer"
amz search "batterien" --max-price 19,99
amz search "hdmi kabel" --sort price-asc --limit 3
amz search "notizbuch" --add  # interactive: select results to add to cart
amz search "batteries" --prime   # amazon.com only; fails on amazon.de
```

Sort options: `price-asc`, `price-desc`, `rating`, `newest`, `best-seller`

### Product

```bash
amz product B0ASIN1234         # view details
amz product B0ASIN1234 --add   # view and add to cart
```

### Cart

```bash
amz cart list                  # show cart contents
amz cart add B0ASIN1234 2      # add 2 units
amz cart update B0ASIN1234 3   # change quantity to 3
amz cart remove B0ASIN1234     # remove item
amz cart clear                 # empty the cart
```

### Checkout

```bash
amz checkout --dry-run         # show the cart, do not purchase
amz checkout                   # standard checkout flow (places a real order)
amz checkout --slot 2          # select delivery option #2
amz checkout --grocery         # Whole Foods / Fresh cart (amazon.com only)
```

### Orders

```bash
amz orders list                # recent orders (default: 3 months)
amz orders list 30d            # last 30 days
amz orders list 1y             # this calendar year
amz orders list 2024           # a year (amazon.de: 2020 to the current year)
amz orders list 6m             # last 6 months (amazon.com only; also "all" there)
amz orders detail 302-1234567-1234567
amz orders track 302-1234567-1234567
amz orders reorder 302-1234567-1234567
amz orders cancel 302-1234567-1234567
amz orders return 302-1234567-1234567
```

`amz orders list --help` shows the periods of the active marketplace. An unsupported period is rejected with an error. It does not fall back to the default.

### Grocery (Whole Foods & Amazon Fresh, amazon.com only)

On amazon.de, every `grocery` command fails with "... is not available on Amazon.de.". The browser does not start.

```bash
amz grocery setaddress "Main St"
amz grocery search "organic milk"
amz grocery search "eggs" --store fresh
amz grocery categories
amz grocery browse "produce" --add
amz grocery add B0ASIN1234
amz grocery add B0ASIN1234 --pickup
amz grocery info B0ASIN1234
amz checkout --grocery
```

### Staples

```bash
amz staples list
amz staples add --asin B0ASIN1234 --qty 2 --category "Household"
amz staples add                      # interactive prompt
amz staples edit B0ASIN1234 --qty 3
amz staples remove B0ASIN1234
amz staples order                    # multi-select and add to cart
amz staples order "Household"        # filter by category
```

### Subscribe & Save (Spar-Abo)

On amazon.de, Subscribe & Save is called "Spar-Abo". The CLI reads subscriptions from `/auto-deliveries` on the active marketplace (for example `https://www.amazon.de/auto-deliveries`).

```bash
amz subscribe list
amz subscribe info B0ASIN1234
amz subscribe add B0ASIN1234
amz subscribe add B0ASIN1234 --frequency 3
```

### Address Management

```bash
amz address list
amz address set "Musterstraße"
```

### Config

```bash
amz config list                          # active marketplace and all values
amz config get domain
amz config set domain amazon.de          # or amazon.com
amz config set browserPath /usr/bin/chromium
```

Keys: `domain`, `browserPath`, `defaultStore`, `defaultHeadless`, `defaultLimit`, `defaultTimeout`.

### Global Options

```
--headless           Run browser without visible window
--debug              Show stack traces on errors
--timeout <ms>       Browser timeout (default: 30000)
--output json        Output as JSON instead of tables
--non-interactive    Auto-confirm all prompts
```

### Non-interactive Mode

```bash
AMZ_NON_INTERACTIVE=1 amz cart clear    # auto-confirms
amz --non-interactive cart clear         # same thing
```

Non-interactive mode also accepts the order confirmation of `amz checkout`. See [Safety](#safety).

### Environment Variables

| Variable | Purpose |
|----------|---------|
| `AMAZON_DOMAIN` | Marketplace (`amazon.de` or `amazon.com`). Overrides the `domain` config value. |
| `AMZ_BROWSER_PATH` | Path to a Chrome or Chromium binary. Overrides the `browserPath` config value. |
| `AMZ_NON_INTERACTIVE` | `1` accepts all prompts automatically. |

## MCP Server (for Claude Desktop)

Includes an MCP server with 32 tools that AI agents can use to shop on the active marketplace. The tool descriptions name the active marketplace and say which features it does not have.

### Setup with Claude Desktop

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "amazon": {
      "command": "node",
      "args": ["/path/to/amazon-cli/dist/mcp.js"]
    }
  }
}
```

To use amazon.com, add `"env": { "AMAZON_DOMAIN": "amazon.com" }` to the server entry, or run `amz config set domain amazon.com`. The `set_config` tool can change `domain` too. Restart the MCP server after a change.

### Available MCP Tools

| Tool | Description |
|------|-------------|
| `search_products` | Search products (`prime=true` returns an error on amazon.de) |
| `get_product` | Get product details by ASIN |
| `add_to_cart` | Add product to cart |
| `list_cart` | List cart contents |
| `remove_from_cart` | Remove item from cart |
| `update_cart_quantity` | Update cart item quantity |
| `clear_cart` | Clear all cart items |
| `checkout` | Checkout (dry run by default; `grocery=true` returns an error on amazon.de) |
| `list_orders` | List recent orders (periods depend on the marketplace) |
| `get_order` | Get order details |
| `track_order` | Track an order |
| `reorder` | Re-add past order items to cart |
| `cancel_order` | Cancel an unshipped order |
| `return_order` | Initiate a return |
| `grocery_search` | Search grocery items (amazon.com only) |
| `grocery_categories` | List grocery categories (amazon.com only) |
| `grocery_browse` | Browse a grocery category (amazon.com only) |
| `grocery_add` | Add grocery item to cart (amazon.com only) |
| `grocery_set_address` | Set grocery delivery address (amazon.com only) |
| `grocery_info` | Check grocery delivery availability (amazon.com only) |
| `list_subscriptions` | List Subscribe & Save / Spar-Abo subscriptions |
| `subscribe_info` | Check Subscribe & Save / Spar-Abo availability |
| `subscribe_add` | Subscribe to a product |
| `list_staples` | List saved staples |
| `add_staple` | Add a staple item |
| `edit_staple` | Edit a staple |
| `remove_staple` | Remove a staple |
| `list_addresses` | List saved addresses |
| `set_address` | Set delivery address |
| `get_config` | Get configuration |
| `set_config` | Set configuration |
| `login` | Log in (opens headed browser) |

On amazon.de, the `grocery_*` tools and `checkout` with `grocery=true` return an error ("... is not available on Amazon.de."). They do not start the browser.

## Programmatic API

```typescript
import { searchProducts, addToCart, listCart, getPage, closeSession, getMarketplace } from 'amazon-cli';

console.log(getMarketplace().domain); // "amazon.de" unless AMAZON_DOMAIN or the config says otherwise

const page = await getPage({ headless: true });

const products = await searchProducts(page, 'kaffeebohnen', { limit: 5 });
console.log(products); // prices are numbers in the marketplace currency (EUR on amazon.de)

await addToCart(page, products[0].asin);
const cart = await listCart(page);
console.log(cart);

await closeSession();
```

All core functions accept a Playwright `Page` as the first argument. Session management is up to you. The marketplace is read from `AMAZON_DOMAIN` or the config file. Call `resetMarketplace()` after you change either at runtime.

Marketplace helpers are exported too: `getMarketplace`, `resolveMarketplace`, `hasFeature`, `requireGrocery`, `MARKETPLACES`, `FeatureUnavailableError`, `UnsupportedMarketplaceError`, and others (see `src/index.ts`). The grocery functions throw `FeatureUnavailableError` on marketplaces without Whole Foods or Amazon Fresh.

`placeOrder(page, opts)` does a dry run unless you pass `dryRun: false`. Only `dryRun: false` places an order.

## Health Check

A test script runs each major feature against the live site of the active marketplace to detect selector breakage early. It skips grocery checks on marketplaces without Whole Foods or Amazon Fresh.

```bash
npm run health          # run manually
```

You can schedule it daily with cron or launchd. Logs are saved to `~/.amazon-cli/logs/`.

When tests fail, the output tells you which selector groups to update in `src/selectors/index.ts`.

## How It Works

Uses Playwright to drive a real Chrome (or Chromium) browser with a persistent profile. Your Amazon session (cookies, login state) is saved in `~/.amazon-cli/chrome-profile/` so you only need to log in once per marketplace. The browser locale is set to the marketplace locale (`de-DE` on amazon.de).

The CLI never stores your Amazon password. Authentication happens through the normal Amazon login flow in the browser window.

## Data Directory

All data is stored in `~/.amazon-cli/`:
- `chrome-profile/` - Browser profile with session cookies
- `staples.json` - Saved staple items
- `config.json` - CLI configuration (including `domain` and `browserPath`)
- `logs/` - Health check logs

On first run, data is auto-migrated from the old `data/` directory if present.

## Project Structure

```
src/
├── cli.ts               # CLI entry point (Commander.js)
├── mcp.ts               # MCP server (stdio transport)
├── index.ts             # API exports (no side effects)
├── core/                # Pure logic layer (Page in, data out)
│   ├── types.ts
│   ├── marketplace.ts   # Marketplaces (URL, login, locale, currency, features)
│   ├── order-periods.ts # Order history periods per marketplace
│   ├── search.ts, product.ts, cart.ts, orders.ts
│   ├── grocery.ts, checkout.ts, subscribe.ts
│   ├── staples.ts, address.ts, config.ts
├── browser/             # Browser lifecycle, idle timeout
├── commands/            # CLI command handlers (thin wrappers)
├── pages/               # Page objects (Playwright interactions)
├── selectors/           # CSS selector chains (English and German text fallbacks)
├── models/              # TypeScript interfaces
├── store/               # Local JSON persistence
├── ui/                  # Formatters and interactive prompts
├── errors/              # Custom error classes
└── utils/               # Validation, paths, locale-aware numbers
scripts/
└── health-check.ts      # Selector breakage tests
test/                    # Unit tests (node:test through tsx)
```

## Development

```bash
npm run dev -- search "test"   # run from source with tsx
npm run build                  # compile with tsup
npm start -- search "test"     # run compiled output
npm run mcp                    # start MCP server
npm test                       # run unit tests
npm run health                 # run health check (live site)
```

## Notes

- Amazon's DOM changes frequently. If selectors break, update `src/selectors/index.ts`.
- CAPTCHA may trigger during heavy use. The CLI pauses and waits for you to solve it.
- Whole Foods/Fresh have separate checkout flows. Use `--grocery` with checkout. This applies to amazon.com only.
- The `~/.amazon-cli/` directory contains your browser profile. Do not share it.
- The MCP `checkout` tool defaults to `dryRun=true` for safety.

## License

MIT
