export type SelectorChain = string[];

// Each chain is tried in order until one matches.
// First entry is the most current/reliable selector.

export const SELECTORS = {
  // Auth detection
  auth: {
    // Note: a[data-nav-role="signin"] is present logged in AND logged out (it is the account link), so it is no auth marker.
    signInLink: ['#nav-link-accountList', 'a[data-nav-role="signin"]', '#nav-signin-tooltip a'] as SelectorChain,
    // Present only when logged in (verified on amazon.de, logged-in vs logged-out pages). Language-independent.
    signedInMarker: ['#nav-item-signout', 'a[href*="/gp/flex/sign-out"]', 'a[data-nav-ref="nav_youraccount_btn"]'] as SelectorChain,
    // Present only when logged out (account link points to sign-in).
    signedOutMarker: ['a[data-nav-ref="nav_ya_signin"]'] as SelectorChain,
    signedInGreeting: ['#nav-link-accountList .nav-line-1', '#nav-link-accountList span.nav-line-1'] as SelectorChain,
    // amazon.de sign-in is identifier-first: step one has only #ap_email_login (no #ap_email / #signInSubmit).
    signInPage: ['form[name="signIn"]', '#ap_email', '#ap_email_login', '#signInSubmit'] as SelectorChain,
  },

  // Login page
  login: {
    emailField: ['#ap_email', '#ap_email_login', 'input[name="email"]'] as SelectorChain,
    passwordField: ['#ap_password', 'input[name="password"]'] as SelectorChain,
    submitButton: ['#signInSubmit', 'input[type="submit"]'] as SelectorChain,
    captcha: ['#auth-captcha-image', '#captchacharacters', '.a-row.a-spacing-large img[src*="captcha"]'] as SelectorChain,
  },

  // Bot / CAPTCHA detection
  botDetection: {
    captchaPage: ['form[action*="validateCaptcha"]', '#captchacharacters'] as SelectorChain,
    robotCheck: ['input[id="captchacharacters"]', 'p:has-text("Type the characters")'] as SelectorChain,
  },

  // Search results
  search: {
    searchBox: ['#twotabsearchtextbox', 'input[name="field-keywords"]', '#nav-search-bar-form input[type="text"]'] as SelectorChain,
    searchButton: ['#nav-search-submit-button', 'input[type="submit"][value="Go"]', 'input[type="submit"][value="Los"]'] as SelectorChain,
    resultItems: ['div[data-component-type="s-search-result"]', '.s-result-item[data-asin]'] as SelectorChain,
    // amazon.de: the title <h2> has no .a-text-normal span, and the <a> wraps the <h2> (a > h2 > span).
    resultTitle: ['h2 span', 'h2 span.a-text-normal', 'h2 a span', '.a-size-base-plus.a-text-normal'] as SelectorChain,
    // Note: [data-cy="title-recipe"] a.a-link-normal also matches the "Weitere Informationen zu dieser Anzeige" link on ads, so it comes after a:has(> h2).
    resultLink: ['a:has(> h2)', '[data-cy="title-recipe"] a.a-link-normal', 'h2 a.a-link-normal', 'h2 a'] as SelectorChain,
    resultPrice: ['.a-price > .a-offscreen', '.a-price span[aria-hidden="true"]', '.a-color-price'] as SelectorChain,
    resultRating: ['span.a-icon-alt', 'i.a-icon-star-small span.a-icon-alt'] as SelectorChain,
    resultReviewCount: ['a[href*="customerReviews"] span', 'span.a-size-base.s-underline-text'] as SelectorChain,
    resultPrimeBadge: ['i.a-icon-prime', 'span[aria-label="Amazon Prime"]', '.s-prime'] as SelectorChain,
    resultImage: ['img.s-image', '.s-product-image-container img'] as SelectorChain,
    resultAsin: ['[data-asin]'] as SelectorChain,
    sortDropdown: ['#s-result-sort-select', '#sort'] as SelectorChain,
    // amazon.de shows no "no results" sentence for an unscoped search (only "Weitere Ergebnisse" + ads);
    // SearchPage reads "totalResultCount" instead. Scoped searches show "Keine Ergebnisse für deine Suchanfrage in ...".
    noResults: [
      '.a-section .a-spacing-top-large .a-text-center',
      'span:has-text("No results for")',
      'h2:has-text("Keine Ergebnisse für")',
      'span:has-text("Keine Ergebnisse für")',
    ] as SelectorChain,
  },

  // Product detail page
  product: {
    title: ['#productTitle', '#title span', 'h1#title'] as SelectorChain,
    // Scoped to the buy box: an unscoped 'span.a-price .a-offscreen' matched a recommended product's price on unavailable pages.
    price: [
      '#corePrice_feature_div .a-offscreen',
      '#priceblock_ourprice',
      '#price_inside_buybox',
      '#buybox span.a-price .a-offscreen',
      '#apex_desktop span.a-price .a-offscreen',
    ] as SelectorChain,
    rating: ['#acrPopover span.a-icon-alt', '#averageCustomerReviews span.a-icon-alt'] as SelectorChain,
    reviewCount: ['#acrCustomerReviewText', '#averageCustomerReviews .a-size-base'] as SelectorChain,
    // '#availability span' matches an empty spinner span first on unavailable products ("Derzeit nicht verfügbar.").
    availability: [
      '#availability .primary-availability-message',
      '#outOfStock .a-text-bold',
      '#outOfStock',
      '#availability span',
      '#availability_feature_div',
    ] as SelectorChain,
    addToCartButton: [
      '#add-to-cart-button',
      '#add-to-cart-button-ubb',
      'input[name="submit.add-to-cart"]',
      'input[value="In den Einkaufswagen"]',
    ] as SelectorChain,
    buyNowButton: ['#buy-now-button', '#submitOrderButtonId input', 'input[title="Jetzt kaufen"]'] as SelectorChain,
    productImage: ['#imgTagWrapperId img', '#landingImage', '#main-image-container img'] as SelectorChain,
    primeBadge: ['#newAccordionRow i.a-icon-prime', '#primeBadge', 'i.a-icon-prime'] as SelectorChain,
    quantity: ['#quantity', 'select#quantity'] as SelectorChain,
  },

  // Cart
  cart: {
    cartCount: ['#nav-cart-count', '#nav-cart-count-container span'] as SelectorChain,
    // Row carries data-asin, data-itemtype ("active"), data-quantity, data-price ("13.7"), data-producttitle.
    cartItems: ['div[data-asin].sc-list-item', '.sc-list-item[data-asin]', 'div.sc-item-content-group'] as SelectorChain,
    cartItemTitle: ['.sc-product-title .a-truncate-cut', '.sc-product-title a', 'span.a-truncate-cut'] as SelectorChain,
    cartItemPrice: ['.sc-product-price', '.sc-item-price-block .a-offscreen', 'span.sc-price'] as SelectorChain,
    // amazon.de: .sc-quantity-textfield is a hidden <input type="number" name="quantityBox">; the visible control is the stepper.
    cartItemQuantity: ['select.sc-quantity-textfield', '.sc-quantity-textfield', 'input[name*="quantity"]'] as SelectorChain,
    // Quantity stepper. At quantity 1 the decrement button is a trash icon that DELETES the item.
    cartQtyStepper: ['fieldset[name="sc-quantity"][data-a-component="stepper"]', '[data-a-component="stepper"]'] as SelectorChain,
    cartQtyStepperValue: ['span[data-a-selector="inner-value"]', 'span[data-a-selector="value"]'] as SelectorChain,
    cartQtyStepperIncrement: ['button[data-a-selector="increment"]'] as SelectorChain,
    cartQtyStepperDecrement: ['button[data-a-selector="decrement"]'] as SelectorChain,
    // Language-independent first: <input type="submit" name="submit.delete-active.<id>" data-action="delete-active" data-feature-id="item-delete-button">.
    cartItemDelete: [
      'input[data-action="delete-active"]',
      'input[name^="submit.delete-active"]',
      '[data-feature-id="item-delete-button"]',
      'input[value="Delete"]',
      'a[value="Delete"]',
      '.sc-action-delete input',
    ] as SelectorChain,
    // amazon.de: only #sc-subtotal-amount-buybox exists (the activecart ids are absent).
    cartSubtotal: ['#sc-subtotal-amount-activecart span', '#sc-subtotal-amount-buybox span', '#sc-subtotal-label-activecart'] as SelectorChain,
    proceedToCheckout: ['input[name="proceedToRetailCheckout"]', '#sc-buy-box-ptc-button input', 'a[name="proceedToRetailCheckout"]'] as SelectorChain,
    emptyCart: [
      '.sc-your-amazon-cart-is-empty',
      '#sc-empty-cart',
      'h2:has-text("Your Amazon Cart is empty")',
      'h3:has-text("Your Amazon Cart is empty")',
      'h3:has-text("Ihr Amazon-Einkaufswagen ist leer")',
    ] as SelectorChain,
    cartItemImage: ['img.sc-product-image', '.sc-product-image img', '.sc-item-image img'] as SelectorChain,
  },

  // Checkout
  checkout: {
    deliveryAddress: ['#delivery-address-display', '.ship-to-this-address'] as SelectorChain,
    deliverySlots: ['.delivery-option', '.shipping-option', '#delivery-slot-form .a-row'] as SelectorChain,
    deliverySlotLabel: ['.delivery-option label', '.shipping-option-content'] as SelectorChain,
    orderTotal: ['#subtotals-marketplace-table .grand-total-price', '.order-summary-total .a-color-price'] as SelectorChain,
    placeOrderButton: ['#submitOrderButtonId input', '#placeYourOrder input', '#submitOrderButtonId-announce'] as SelectorChain,
    orderSummary: ['#order-summary', '.order-summary-container'] as SelectorChain,
    confirmationPage: ['#thankyou-container', '.a-box.order-confirm'] as SelectorChain,
  },

  // Grocery checkout (Whole Foods / Amazon Fresh)
  groceryCheckout: {
    checkoutButton: ['input[name="proceedToALMCheckout"]', '#sc-alm-buy-box .a-button-primary input', '#alm-byg-checkout-button input'] as SelectorChain,
    deliveryWindowContainer: ['#delivery-slot-form', '.ss-delivery-window', '#slot-container'] as SelectorChain,
    deliveryDayTabs: ['.ufss-date-select-toggle', '.ss-carousel-item', '.delivery-date-tab'] as SelectorChain,
    deliveryDayLabel: ['.ufss-date-select-toggle-text-container', '.date-text', 'span'] as SelectorChain,
    deliveryTimeSlots: ['.ufss-slot', '.ss-delivery-slot', '.delivery-time-slot'] as SelectorChain,
    deliveryTimeLabel: ['.ufss-slot-time-window-text', '.slot-time-text', 'span'] as SelectorChain,
    deliveryTimeCost: ['.ufss-slot-price-text', '.slot-price'] as SelectorChain,
    selectedSlot: ['.ufss-slot.ufss-selected', '.ss-delivery-slot.selected'] as SelectorChain,
    continueButton: ['input[name="continue-bottom"]', 'input[name="continue-top"]', '.a-button-primary input[type="submit"]'] as SelectorChain,
    tipSection: ['#tip-section', '.tip-amount-container'] as SelectorChain,
    tipOptions: ['input[name="tip"]', '.tip-amount-option input'] as SelectorChain,
    placeOrderButton: ['input[name="placeYourOrder1"]', '#place-order-button input', '#submitOrderButtonId input'] as SelectorChain,
    orderTotal: ['.grand-total-price', '.order-summary-total .a-color-price', '#subtotals-marketplace-table .a-text-right'] as SelectorChain,
    confirmationPage: ['#thankyou-container', '.a-box.order-confirm', 'h4:has-text("Order placed")'] as SelectorChain,
    substitutePrefs: ['input[name="substitution"]', '#substitution-preference'] as SelectorChain,
  },

  // Orders
  orders: {
    orderCards: ['.order-card', '.js-order-card', '.a-box-group.order'] as SelectorChain,
    orderDate: ['.order-header .a-size-base.a-color-secondary.aok-break-word', '.order-info span.value'] as SelectorChain,
    orderTotal: ['.order-header .a-column.a-span2 .a-size-base.a-color-secondary', '.yohtmlc-order-total .value'] as SelectorChain,
    orderId: ['span[dir="ltr"]', '.yohtmlc-order-id .value'] as SelectorChain,
    orderStatus: ['.delivery-box__primary-text', 'span.a-size-medium.a-color-success', '.shipment-status-content'] as SelectorChain,
    orderItemTitle: ['.yohtmlc-product-title', 'a[href*="/dp/"]'] as SelectorChain,
    orderItemLink: ['.yohtmlc-product-title a', 'a[href*="/dp/"]'] as SelectorChain,
    // amazon.de: select#time-filter[name="timeFilter"]; values see src/core/order-periods.ts.
    timeFilter: ['select#time-filter[name="timeFilter"]', '#time-filter', '#orderFilter'] as SelectorChain,
    // Shown instead of order cards when the period has no orders (amazon.de). Only read when no order card exists.
    emptyState: ['.js-yo-main-content .a-section.a-text-center'] as SelectorChain,
  },

  // Grocery (Whole Foods / Amazon Fresh)
  grocery: {
    freshAddToCart: ['#freshAddToCartButton', 'button:has-text("Add to Cart")', '#add-to-cart-button'] as SelectorChain,
    categoryLinks: ['a[href*="almBrandId"][href*="node"]'] as SelectorChain,
    locationText: ['span.nav-line-2#glow-ingress-line2', '#glow-ingress-line2'] as SelectorChain,
    // amazon.de toast (verified): #glow-toaster-body > span > strong "Amazon Fresh ist für diesen Standort nicht verfügbar."
    // (EN: "Amazon Fresh is not available for this location."). The toaster is generic, so it is scoped by text.
    freshUnavailable: [
      '.alm-location-alert',
      '#glow-toaster-body:has-text("not available")',
      '#glow-toaster-body:has-text("nicht verfügbar")',
      'span:has-text("not available")',
      'span:has-text("nicht verfügbar")',
    ] as SelectorChain,
    perUnitPrice: ['.a-price-per-unit', 'span:has-text("/oz")', 'span:has-text("/lb")', 'span:has-text("/ct")'] as SelectorChain,
    locationPopover: ['#nav-global-location-popover-link', '#glow-ingress-block'] as SelectorChain,
    addressList: ['#GLUXAddressList li'] as SelectorChain,
    addressSubmitButton: ['input[type="submit"].a-button-input'] as SelectorChain,
    deliveryTab: ['[role="tab"]:has-text("Delivery")', '.a-tab-heading:has-text("Delivery")'] as SelectorChain,
    pickupTab: ['[role="tab"]:has-text("Pickup")', '.a-tab-heading:has-text("Pickup")'] as SelectorChain,
    deliveryMessage: ['#alm-delivery-message', '#almLogoAndDeliveryMessage_feature_div'] as SelectorChain,
  },
  // Subscribe & Save
  subscribeAndSave: {
    // Product page. amazon.de ("Spar-Abo") uses a buy-box accordion row: #snsAccordionRowMiddle, selected by
    // clicking its header (no checkbox); frequency is a popover (no <select>); own submit button "Abonnieren".
    snsBadge: ['#snsAccordionRowMiddle', '#sns-caption-and-icon', '#snsDetailPageTrigger', '#sns-base-price', '.sns-content'] as SelectorChain,
    snsAccordionRow: ['#snsAccordionRowMiddle'] as SelectorChain,
    snsCheckbox: ['#snsAccordionRowMiddle .accordion-header', '#snsDetailPageTrigger input[type="checkbox"]', '#snsPriceBlock input'] as SelectorChain,
    snsFrequencySelect: ['#deliveryScheduleSelect', '#sns-frequency'] as SelectorChain,
    snsFrequencyTrigger: ['#replenishment-sns-frequency-trigger'] as SelectorChain,
    // Rows hidden behind "show more" (.aok-hidden) are left out so the list matches what a click can reach.
    snsFrequencyOptions: ['#replenishment-sns-frequency-accordion [data-frequency-label]:not(.aok-hidden)'] as SelectorChain,
    snsSubscribeButton: ['#rcx-subscribe-submit-button-announce', '#rcx-subscribe-submit-button'] as SelectorChain,
    snsPrice: ['#sns-base-price .a-offscreen', '#snsPriceBlock .a-offscreen'] as SelectorChain,
    // Subscriptions dashboard (/auto-deliveries). Populated layout not verified on amazon.de yet.
    snsSubscriptionsPage: ['.subscription-item', '.sns-dashboard-row'] as SelectorChain,
    // Empty dashboard (verified on amazon.de, EN UI: "You do not have any active subscriptions."). Generic class:
    // only read when no subscription row exists.
    snsEmptyState: ['span.a-size-medium.a-color-secondary'] as SelectorChain,
    snsItemTitle: ['.subscription-title', '.sns-item-title'] as SelectorChain,
    snsItemFrequency: ['.subscription-frequency', '.sns-frequency-text'] as SelectorChain,
    snsItemNextDelivery: ['.subscription-next-delivery', '.sns-next-delivery-text'] as SelectorChain,
    snsItemPrice: ['.subscription-price', '.sns-item-price'] as SelectorChain,
    snsSkipButton: ['input[name="skipNext"]', 'button:has-text("Skip")'] as SelectorChain,
    snsCancelButton: ['input[name="cancel"]', 'a:has-text("Cancel subscription")'] as SelectorChain,
  },

  // Address management
  // amazon.de /a/addresses (verified): each .address-column holds one card div#ya-myab-display-address-block-N; the
  // first column is the "add address" tile (#ya-myab-address-add-link). The column also holds the edit/delete links,
  // the delete-confirm popover (#a-popover-deleteAddressModal-N, repeats the address-ui-widgets-* ids) and, for a
  // non-default address, the "Set as Default" link #ya-myab-set-default-shipping-btn-N.
  address: {
    // Address columns, without the add-address tile. Last entry: old layout (#ya-myab-display-address-block wrapper).
    addressColumn: [
      '.address-column:has(div[id^="ya-myab-display-address-block-"])',
      '#ya-myab-display-address-block .address-column',
    ] as SelectorChain,
    // Card inside a column; reading lines from it keeps the popover's duplicate ids out.
    addressCard: ['div[id^="ya-myab-display-address-block-"]'] as SelectorChain,
    addressName: ['[id="address-ui-widgets-FullName"]', 'h5.a-text-bold'] as SelectorChain,
    // Field ids: FullName, AddressLineOne (absent on the verified page), AddressLineTwo, CityStatePostalCode, Country, PhoneNumber.
    addressLines: ['[id^="address-ui-widgets-"]', 'ul li', '.a-row'] as SelectorChain,
    // In a column: present only for addresses that are NOT the default. The default card's look is not verified.
    setDefaultLink: ['[id^="ya-myab-set-default-shipping-btn"]'] as SelectorChain,
    // In a card: section class of a non-default address (verified); the default variant's class is unknown.
    nonDefaultSection: ['.address-section-no-default'] as SelectorChain,
  },
} as const;
