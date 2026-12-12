# AGENTS.md - notes for coding agents

Fork of an Amazon shopping CLI (`amz`) + MCP server + library, with a configurable marketplace (default
amazon.de). Branch `amazon-de`. Read the SAFETY section before you touch the live site.

## Project map and commands

- Stack: TypeScript (ESM, Node 22+), Playwright (persistent Chrome profile), Commander, MCP SDK, zod.
- Entry points: `src/cli.ts` (CLI `amz`), `src/mcp.ts` (MCP stdio server, sets `AMZ_NON_INTERACTIVE=1`),
  `src/index.ts` (library exports).
- `src/core/*`: shared logic used by CLI and MCP (Page in, data out). `marketplace.ts`, `order-periods.ts` live here.
- `src/pages/*.page.ts`: Playwright page objects, extend `BasePage` (`findFirst`, `tryFindFirst`, `findAll`,
  `hasAny`, `getText`, `isAuthenticated`, CAPTCHA wait, `navigateTo` with session-expiry check).
- `src/selectors/index.ts`: selector chains. `src/commands/*`: thin CLI handlers. `src/store/*`: JSON files.
- `src/utils/numbers.ts` (locale-aware numbers), `src/utils/cart.ts` (pure cart helpers), `src/browser/session.ts`
  (browser launch, Chrome then system Chromium fallback, `AMZ_BROWSER_PATH` > config `browserPath`; browser locale =
  marketplace locale; 5 min idle timeout for MCP).
- Data dir `~/.amazon-cli/`: `chrome-profile/`, `config.json`, `staples.json`, `logs/health-YYYY-MM-DD.json`.
- Commands: `npm install && npm run build` (tsup -> `dist/`), `npm run dev -- <args>` (tsx), `npm test`
  (`tsx --test test/*.test.ts`, node:test, offline, no browser), `npm run health` (LIVE site, see SAFETY).
- Tests: `test/numbers.test.ts`, `marketplace.test.ts`, `order-periods.test.ts`, `cart-utils.test.ts`. Use node:test
  through tsx; do not add test dependencies.
- Commits: short conventional messages (`feat:`, `fix:`, `chore:`, `docs:`, `test:`).

## Marketplace config (`src/core/marketplace.ts`)

- Active marketplace: `AMAZON_DOMAIN` env > `domain` in `config.json` > `DEFAULT_DOMAIN` (`amazon.de`). Cached;
  call `resetMarketplace()` after a change. `marketplaceSource()` reports `env` / `config` / `default`.
- `normalizeDomain()` accepts `amazon.de`, `www.amazon.de`, `https://www.amazon.de/`, `de`. `resolveMarketplace()`
  throws `UnsupportedMarketplaceError`. `amz config set domain` stores the normalized value (`src/core/config.ts`).
- `Marketplace` fields: `domain`, `baseUrl` (no trailing slash), `assocHandle` (`openid.assoc_handle` of the sign-in
  URL), `locale` (BCP 47), `currency` (ISO 4217), `name` (used in messages), `features` (`wholeFoods`, `fresh`,
  `subscribeAndSave`), `primeRefinement` (URL-encoded `rh` value, or undefined).
- Helpers: `amazonUrl(path)`, `absoluteUrl(href)` (page hrefs), `signInUrl()`, `isMarketplaceUrl(url)` (host is the
  domain or a subdomain of it), `hasFeature`/`requireFeature` (`FeatureUnavailableError`), grocery helpers
  `requireGrocery`, `requireGroceryStore`, `hasGroceryFeature`, `availableGroceryStores`, `defaultGroceryStore`,
  and `requirePrimeRefinement()` (`PrimeFilterUnsupportedError` if `primeRefinement` is undefined).
- Feature gates run before the browser starts (CLI `grocery` commands, MCP `featureGate`).
- Rule: never hardcode a domain, a URL host, a currency symbol or `includes('amazon.com')`. Use the helpers above
  and `formatPrice()`.
- Cookies are per domain: after switching the marketplace the user must run `amz login` again; restart the MCP server.

## How to add another marketplace

1. Add an entry to `MARKETPLACES` in `src/core/marketplace.ts`:
   - `domain` (`amazon.fr`), `baseUrl` (`https://www.amazon.fr`), `name` (`Amazon.fr`).
   - `assocHandle`: open the site logged out, click the account/sign-in link and read `openid.assoc_handle` from the
     `/ap/signin?...` URL (amazon.de = `deflex`, amazon.com = `usflex`). Do not guess it.
   - `locale` and `currency` (`fr-FR`, `EUR`).
   - `features`: check the live site. Whole Foods exists only on amazon.com; check whether the Fresh storefront works
     for a delivery location in that country. Subscribe & Save must have a product page with the option.
   - `primeRefinement`: find the Prime filter on a search page and copy its `rh` value. Leave undefined if unknown
     (the US id `p_85:2470955011` returns 0 results on amazon.de).
2. Add an entry to `ORDER_PERIODS` in `src/core/order-periods.ts`: read the `<option>` values of
   `select#time-filter[name="timeFilter"]` on `/gp/your-account/order-history`. Without an entry the marketplace gets
   only `30d`, `3m`, `1y`. Unknown values make Amazon silently show `months-3`, so only map values that exist.
3. Text fallbacks: add the local-language strings next to the English and German ones in `src/selectors/index.ts`
   and in the text constants of the page files (`orders.page.ts`, `checkout.page.ts`, `base.page.ts`
   `LOGGED_OUT_GREETINGS`, ...). Only strings you saw verbatim on the live site.
4. Numbers: add the formats you see (prices, ratings, counts, compact suffixes) as test cases in
   `test/numbers.test.ts`. Extend `COUNT_SUFFIX` in `numbers.ts` if the language uses other suffixes.
5. Tests: add the domain to the `amazonUrl`/`signInUrl`/`isMarketplaceUrl` loop in `test/marketplace.test.ts` and
   periods to `test/order-periods.test.ts`. Run `npm test` and `npm run build`.
6. Run the live read-only checklist (below) with `AMAZON_DOMAIN=<domain>`.
7. Update the "amazon.de support" section of README.md (or add one for the new marketplace).

## Number parsing (`src/utils/numbers.ts`)

- Always use `parsePrice`, `parseRating`, `parseCount` to read and `formatPrice`, `formatCount`, `formatRating` to
  print. Never `parseFloat` page text. The locale defaults to the active marketplace; pass it in tests.
- Token rules: two different separators -> the last one is decimal; one separator repeated -> grouping; one
  separator once with 1-3 digits before (not `0`) and exactly 3 after (`1.299`, `1,234`) -> grouping in every
  locale (Amazon shows at most 2 price decimals); any other single separator (`29,99`, `4.5`) -> decimal.
- `parsePrice` takes the first number next to a currency symbol or ISO code (range -> lower bound).
- `parseCount` handles compact suffixes (`Tsd.`, `K`, `Mio.`, `M`, `Mrd.`, `B`), returns an integer.
- Formats seen on amazon.de, German UI: `13,10 €` (NBSP), `4,97€`, `(20.570)`, `4,8 von 5 Sternen`,
  `9.068 Bewertungen`. English UI on amazon.de: `€4.97`, `(57.4K)`. All must parse with locale `de-DE`.
- Cart rows expose `data-price` (`13.7`, always dot decimal): use `parseCartDataPrice`, not `parsePrice`.
- Search `--max-price` uses `p_36:-<cents>` (rounded), verified on amazon.de.

## Selector conventions

- Each chain is tried in order (`findFirst` throws `SelectorBreakageError(chain[0])`, `tryFindFirst` returns null).
  Put the most reliable selector first.
- Prefer ids, `data-*` and `name` attributes over text. They survive the UI language.
- Text fallbacks (`:has-text(...)`) go per language next to the English ones; never replace the English ones. Add a
  string only after you saw it verbatim on the live site. Do not translate from memory.
- The account UI language can differ from the marketplace: amazon.de can be shown in English. Never rely on German
  text alone. Scope text selectors to a tag (`span:has-text(...)`); a bare `:has-text()` also matches `<body>`.
- A "no results"/"empty" marker is read only when no item rows exist (generic classes).

## amazon.de DOM facts (learned live, December 2026)

- Auth: logged in = sign-out link / `a[data-nav-ref="nav_youraccount_btn"]` present; logged out =
  `a[data-nav-ref="nav_ya_signin"]`, greeting `Hallo, anmelden`. `a[data-nav-role="signin"]` exists in both states.
- Sign-in is identifier-first: step one has only `#ap_email_login` (no `#ap_email`, no `#signInSubmit`).
- Search: a search with zero hits still shows sponsored items and "Weitere Ergebnisse"; `SearchPage` reads
  `"totalResultCount"` from the page HTML. Results are deduped by ASIN (ads repeat organic results). Title is
  `a > h2 > span`; `[data-cy="title-recipe"] a` also matches the ad-info link, so `a:has(> h2)` comes first.
- Product: the price fallback must stay scoped to the buy box (`#corePrice_feature_div`, `#buybox`, `#apex_desktop`);
  an unscoped `.a-price` returned another product's price on an unavailable item. Availability:
  `#availability .primary-availability-message` (`#availability span` hits an empty spinner first).
- Cart: rows `div[data-asin].sc-list-item` with `data-quantity`, `data-price`, `data-itemtype="active"`,
  `data-producttitle`. Quantity is a stepper (`fieldset[name="sc-quantity"][data-a-component="stepper"]`); the
  hidden `input[name="quantityBox"]` cannot be set. At quantity 1 the decrement button is a trash icon that DELETES
  the item (`nextStepperAction` never decrements at 1; also checks `data-a-decrement-status="trash"`). Delete via
  `input[data-action="delete-active"]`. A deleted row stays as a stub with `data-removed="true"`: skip it. Subtotal:
  `#sc-subtotal-amount-buybox`. Empty cart: `Ihr Amazon-Einkaufswagen ist leer`. Saved-for-later is `#sc-saved-cart`.
- Orders: `select#time-filter` values `last30`, `months-3` (default), `year-YYYY` from 2020; no `months-6`, no
  `archived`. Hidden banners are always in the DOM, so no text checks on this page. Empty period: centred message
  `.js-yo-main-content .a-section.a-text-center`, read only when no order card exists.
- Addresses (`/a/addresses`): cards `div[id^="ya-myab-display-address-block-"]` inside `.address-column`; the first
  column is the add tile. Default address = no `[id^="ya-myab-set-default-shipping-btn"]` in its column and no
  `.address-section-no-default` in its card. The delete popover repeats the `address-ui-widgets-*` ids: read
  lines from the card only.
- Spar-Abo (product page): buy-box accordion row `#snsAccordionRowMiddle` (select by clicking its header, no
  checkbox), frequency popover `#replenishment-sns-frequency-trigger` with `[data-frequency-label]` rows, own
  submit button "Abonnieren" `#rcx-subscribe-submit-button-announce`. Never fall back to `#add-to-cart-button`
  (one-time purchase). Dashboard: `/auto-deliveries`; only the empty state is verified.
- Fresh: the storefront redirects to the home page; toast `Amazon Fresh ist für diesen Standort nicht verfügbar.`
  Whole Foods does not exist on amazon.de. The .de Prime search refinement id is unknown.
- Free delivery word: `GRATIS`; unavailable item: `Derzeit nicht verfügbar` (product page).

## Verified vs not verified on amazon.de

The test account had the English UI, no Prime, no orders, no subscriptions, and a delivery location outside
Germany. So:

- Verified working: `login`, `search` (EUR, ratings, counts, `--max-price`, `--sort price-asc`), `product`, `cart
  add/list/update/remove/clear`, `checkout --dry-run`, `orders list` (empty state, all .de periods), `address list`,
  `subscribe list` (empty state), `config`, `staples` (local).
- Implemented, not verified live: real checkout; `orders detail/track/cancel/return/reorder`; `subscribe info/add`;
  `address set`; `staples order`; German wording on logged-in pages.
- Not supported: Whole Foods, Amazon Fresh (all grocery commands, `checkout --grocery`, `grocery_*` MCP tools),
  `--prime`, order periods `6m`/`all`.
- Open items:
  - German strings on logged-in pages (cart, checkout, orders, addresses) never seen; only English was observed.
  - Order-card parsing (`SELECTORS.orders.*`, `TRACK_TEXTS`, `CANCEL_TEXTS`, ... in `orders.page.ts`) is
    English-only and untested on amazon.de.
  - The Spar-Abo subscribe path (`subscribe.page.ts`) was written from saved HTML and never executed.
  - The checkout page was never loaded on amazon.de (`checkout.page.ts` selectors are unverified there).
  - CAPTCHA wording not observed (`robotCheck` text is English only; URL/form detection is language-independent).
  - `npm run health` test "orders list" fails on accounts without orders in the last 3 months.

## SAFETY rules for live testing

- Never place an order. Run `checkout` only with `--dry-run`. The CLI dry run reads the cart only. The MCP
  `checkout` tool and library `placeOrder()` default to a dry run that clicks "Proceed to checkout" and reads the
  summary but never places the order; only `dryRun: false` places one.
- Never run against a real account: `orders cancel|return|reorder`, `staples order`, `subscribe add`,
  `address set`, `grocery setaddress|add`, or the MCP equivalents. Never change addresses, subscriptions,
  payment or settings.
- Cart tests: one cheap item only (add/list/update/remove/clear), and restore the cart to its prior state.
- Never type credentials. The user logs in manually with `amz login`. On a CAPTCHA, a sign-in or 2FA prompt, stop
  and ask the user.
- Non-interactive mode (`--non-interactive`, `AMZ_NON_INTERACTIVE=1`, no TTY on stdin, always in MCP) auto-confirms
  every prompt, including "Place this order?".
- One process per browser profile at a time (the persistent profile is locked). Close the session when done.
- Human pace: keep the `humanDelay` calls, no tight loops or parallel runs against the site.
- Keep personal data (names, addresses, order ids, e-mail) out of code, tests, fixtures, docs and reports.
- When unsure, ask the user or offer options. Do not guess.

## Recon method that worked

1. Write throwaway Playwright scripts outside the repo (or in a git-ignored folder) that import `getPage` and
   `closeSession` from `src/browser/session.ts` (run with `npx tsx`), so they use the logged-in profile.
2. Navigate read-only, save `page.content()` to a file, then close the session.
3. Grep the saved HTML offline for ids, `data-*` attributes and exact strings; design the selectors there.
4. Check the new selectors against the saved HTML before any live run; then do one short live run to confirm.
5. Do not commit the saved HTML (it contains account data).
