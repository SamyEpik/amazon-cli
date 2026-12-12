/**
 * Locale-aware parsing and formatting of the numbers Amazon pages show:
 * prices ("29,99 €", "$1,299.00"), ratings ("4,5 von 5 Sternen") and
 * counts ("1.234", "12,345 ratings", "1,2 Tsd.", "10K+").
 *
 * Pure functions: no Playwright, no I/O. The locale only defaults to the
 * active marketplace; pass it explicitly in tests.
 *
 * How a number token is read (the same for prices, ratings and counts):
 *   1. Two different separators ("1.299,00", "1,299.00", "1 299,00"):
 *      the last one is the decimal separator, the others group digits.
 *   2. One separator that occurs more than once ("1.234.567"): grouping.
 *   3. One separator that occurs once, with 1-3 digits before it (not "0")
 *      and exactly 3 digits after it ("1.299", "1,234"): grouping, in every
 *      locale. This is the one case that is ambiguous in theory ("1,299" is
 *      1.299 in de-DE). We resolve it as grouping because Amazon shows prices
 *      with at most 2 decimals (no Amazon marketplace uses a 3-decimal
 *      currency) and ratings with 1, so it also reads "€1,299" correctly when
 *      amazon.de runs with the English UI.
 *   4. Any other single separator ("29,99", "€29.99", "4,5", "4.5", "1,2 Tsd.")
 *      is the decimal separator, in every locale.
 * The locale supplies the separator characters (Intl.NumberFormat), so
 * space- and apostrophe-grouped locales ("1 299,00 €" fr-FR, "1'299.00" de-CH)
 * are tokenized correctly. "." and "," are always accepted as separators so a
 * page shown in the "other" format still parses.
 */
import { getMarketplace, type Marketplace } from '../core/marketplace.js';

export interface Separators {
  decimal: string;
  group: string;
}

const separatorCache = new Map<string, Separators>();

/** Whitespace of any kind (NBSP, narrow NBSP, thin space, ...) becomes ' ', typographic apostrophes become "'". */
function normalizeText(text: string): string {
  return text.replace(/\s/gu, ' ').replace(/[‘’ʼ´]/gu, "'");
}

/** Decimal and group separator of a BCP 47 locale, normalized like page text. */
export function getSeparators(locale: string): Separators {
  let seps = separatorCache.get(locale);
  if (!seps) {
    const parts = new Intl.NumberFormat(locale, { useGrouping: true }).formatToParts(12345678.5);
    seps = {
      decimal: normalizeText(parts.find((p) => p.type === 'decimal')?.value ?? '.'),
      group: normalizeText(parts.find((p) => p.type === 'group')?.value ?? ','),
    };
    separatorCache.set(locale, seps);
  }
  return seps;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
}

const tokenRegexCache = new Map<string, RegExp>();

/** Matches a run of digits joined by separators valid for the locale. */
function tokenRegex(locale: string): RegExp {
  let re = tokenRegexCache.get(locale);
  if (!re) {
    const { decimal, group } = getSeparators(locale);
    const chars = new Set(['.', ',', decimal, group]);
    // A space only joins digits as a thousands group, and only in locales
    // that group with spaces; otherwise "5 €" next to "12" would merge.
    const spaceGroup = chars.delete(' ') ? '| (?=\\d{3}(?!\\d))' : '';
    const cls = [...chars].map(escapeRegex).join('');
    re = new RegExp(`\\d+(?:(?:[${cls}]${spaceGroup})\\d+)*`, 'gu');
    tokenRegexCache.set(locale, re);
  }
  return new RegExp(re.source, re.flags);
}

/** Interpret one number token; see the rules in the file header. */
function readToken(token: string): number | null {
  const seps = token.replace(/\d/g, '');
  if (seps === '') return Number(token);

  let decimal: string | null;
  const distinct = new Set(seps);
  if (distinct.size >= 2) {
    decimal = seps[seps.length - 1];
    if (seps.indexOf(decimal) !== seps.length - 1) return null; // e.g. "1,2.3,4"
  } else if (seps.length > 1) {
    decimal = null;
  } else {
    const [intPart, fracPart] = token.split(seps);
    const looksGrouped = fracPart.length === 3 && intPart.length <= 3 && intPart !== '0';
    decimal = seps === ' ' || seps === "'" || looksGrouped ? null : seps;
  }

  let normalized = '';
  for (const ch of token) {
    if (ch >= '0' && ch <= '9') normalized += ch;
    else if (ch === decimal) normalized += '.';
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

interface Match {
  token: string;
  index: number;
  end: number;
}

function findTokens(text: string, locale: string): Match[] {
  const out: Match[] = [];
  for (const m of text.matchAll(tokenRegex(locale))) {
    out.push({ token: m[0], index: m.index!, end: m.index! + m[0].length });
  }
  return out;
}

const CURRENCY_BEFORE = /(?:\p{Sc}|\b[A-Z]{3})\s*$/u;
const CURRENCY_AFTER = /^\s*(?:\p{Sc}|[A-Z]{3}\b)/u;

function prepare(text: string | null | undefined): string | null {
  if (text == null) return null;
  const t = normalizeText(String(text)).trim();
  return /\d/.test(t) ? t : null;
}

/**
 * Parse a price. Takes the first number next to a currency symbol or ISO code
 * ("Zwischensumme (3 Artikel): 45,67 €" -> 45.67), else the first number.
 * For a range ("5,49 € - 12,99 €") this is the lower bound.
 */
export function parsePrice(text: string | null | undefined, locale: string = getMarketplace().locale): number | null {
  const t = prepare(text);
  if (t === null) return null;
  const tokens = findTokens(t, locale);
  if (tokens.length === 0) return null;
  const withCurrency = tokens.find(
    (m) => CURRENCY_BEFORE.test(t.slice(0, m.index)) || CURRENCY_AFTER.test(t.slice(m.end)),
  );
  return readToken((withCurrency ?? tokens[0]).token);
}

/** Parse a star rating: the first number ("4,5 von 5 Sternen" -> 4.5). */
export function parseRating(text: string | null | undefined, locale: string = getMarketplace().locale): number | null {
  const t = prepare(text);
  if (t === null) return null;
  const [first] = findTokens(t, locale);
  return first ? readToken(first.token) : null;
}

// Compact suffixes Amazon uses for counts, German and English. Hardcoded
// because Intl's compact names are not reversible (de has no short form for
// thousands, ja groups by 10^4, "billion" is 10^12 in German).
const COUNT_SUFFIX =
  /^ ?(tsd\.?|tausend|k|mio\.?|millionen|million|mill?\.?|m|mrd\.?|milliarden|milliarde|bn|b)(?!\p{L})/iu;

function suffixMultiplier(suffix: string): number {
  const s = suffix.toLowerCase().replace(/\.$/, '');
  if (['tsd', 'tausend', 'k'].includes(s)) return 1e3;
  if (['mrd', 'milliarden', 'milliarde', 'bn', 'b'].includes(s)) return 1e9;
  return 1e6;
}

/**
 * Parse a count (reviews, ratings, units): the first number, with an optional
 * compact suffix ("1,2 Tsd." -> 1200, "10K+" -> 10000, "2M" -> 2000000).
 * Always an integer.
 */
export function parseCount(text: string | null | undefined, locale: string = getMarketplace().locale): number | null {
  const t = prepare(text);
  if (t === null) return null;
  const [first] = findTokens(t, locale);
  if (!first) return null;
  const n = readToken(first.token);
  if (n === null) return null;
  const suffix = COUNT_SUFFIX.exec(t.slice(first.end));
  return Math.round(suffix ? n * suffixMultiplier(suffix[1]) : n);
}

/** Localized currency string: 29.99 -> "29,99 €" (de-DE/EUR, NBSP before €) or "$29.99" (en-US/USD). */
export function formatPrice(
  amount: number,
  marketplace: Pick<Marketplace, 'locale' | 'currency'> = getMarketplace(),
): string {
  return new Intl.NumberFormat(marketplace.locale, { style: 'currency', currency: marketplace.currency }).format(amount);
}

/** Localized integer with grouping: 1234 -> "1.234" (de-DE) or "1,234" (en-US). */
export function formatCount(n: number, locale: string = getMarketplace().locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n);
}

/** Localized rating with up to one decimal: 4.5 -> "4,5" (de-DE) or "4.5" (en-US). */
export function formatRating(n: number, locale: string = getMarketplace().locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n);
}
