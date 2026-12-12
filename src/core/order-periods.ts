import { AmzError } from '../errors/index.js';

/**
 * Order history periods (`amz orders list [period]`) → value of the `timeFilter` URL parameter.
 *
 * amazon.de (verified, select#time-filter[name="timeFilter"]): last30, months-3 (default), year-YYYY for
 * 2020..current year. There is no months-6 and no archived; an unknown value silently shows months-3.
 * amazon.com: keeps the values this code already used (months-6, archived); not re-verified.
 */

/** Periods every marketplace supports. */
const COMMON_PERIODS: Record<string, string> = {
  '30d': 'last30',
  '3m': 'months-3',
};

interface MarketplaceOrderPeriods {
  /** Extra fixed periods, e.g. "6m" → "months-6". */
  extra: Record<string, string>;
  /** Oldest year accepted as an explicit period ("2024"), or null if explicit years are not supported. */
  minYear: number | null;
}

const ORDER_PERIODS: Record<string, MarketplaceOrderPeriods> = {
  'amazon.de': { extra: {}, minYear: 2020 },
  'amazon.com': { extra: { '6m': 'months-6', all: 'archived' }, minYear: null },
};

const FALLBACK: MarketplaceOrderPeriods = { extra: {}, minYear: null };

export const DEFAULT_ORDER_PERIOD = '3m';

export class UnsupportedOrderPeriodError extends AmzError {
  constructor(period: string, marketplaceName: string, supported: string[]) {
    super(`Order period "${period}" is not supported on ${marketplaceName}. Supported: ${supported.join(', ')}.`);
    this.name = 'UnsupportedOrderPeriodError';
  }
}

/** Human-readable list of the periods a marketplace supports, e.g. ["30d", "3m", "1y", "2020-2026"]. */
export function supportedOrderPeriods(domain: string, now = new Date()): string[] {
  const cfg = ORDER_PERIODS[domain] ?? FALLBACK;
  const list = [...Object.keys(COMMON_PERIODS), '1y', ...Object.keys(cfg.extra)];
  if (cfg.minYear !== null) list.push(`${cfg.minYear}-${now.getFullYear()}`);
  return list;
}

/**
 * Maps a period ("30d", "3m", "1y", "6m", "all", "2024") to the timeFilter value for the marketplace.
 * Throws UnsupportedOrderPeriodError for periods the marketplace does not have, instead of letting
 * Amazon silently fall back to the default.
 */
export function resolveOrderTimeFilter(
  period: string,
  marketplace: { domain: string; name: string },
  now = new Date(),
): string {
  const p = period.trim().toLowerCase();
  const cfg = ORDER_PERIODS[marketplace.domain] ?? FALLBACK;
  const year = now.getFullYear();

  if (COMMON_PERIODS[p]) return COMMON_PERIODS[p];
  if (cfg.extra[p]) return cfg.extra[p];
  if (p === '1y') return `year-${year}`;
  if (/^\d{4}$/.test(p) && cfg.minYear !== null) {
    const y = Number(p);
    if (y >= cfg.minYear && y <= year) return `year-${y}`;
  }
  throw new UnsupportedOrderPeriodError(period, marketplace.name, supportedOrderPeriods(marketplace.domain, now));
}
