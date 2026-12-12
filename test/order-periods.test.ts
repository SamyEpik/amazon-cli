import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveOrderTimeFilter,
  supportedOrderPeriods,
  UnsupportedOrderPeriodError,
} from '../src/core/order-periods.js';

const DE = { domain: 'amazon.de', name: 'Amazon.de' };
const COM = { domain: 'amazon.com', name: 'Amazon.com' };
const NOW = new Date(2026, 11, 12);

describe('resolveOrderTimeFilter on amazon.de', () => {
  for (const [period, expected] of [
    ['3m', 'months-3'],
    ['30d', 'last30'],
    ['1y', 'year-2026'],
    ['2026', 'year-2026'],
    ['2020', 'year-2020'],
    [' 3M ', 'months-3'],
  ]) {
    it(`${JSON.stringify(period)} -> ${expected}`, () => {
      assert.equal(resolveOrderTimeFilter(period, DE, NOW), expected);
    });
  }

  for (const period of ['6m', 'all', '2019', '2027', 'last30', 'foo', '']) {
    it(`rejects ${JSON.stringify(period)}`, () => {
      assert.throws(() => resolveOrderTimeFilter(period, DE, NOW), UnsupportedOrderPeriodError);
    });
  }

  it('error lists supported periods', () => {
    assert.throws(
      () => resolveOrderTimeFilter('6m', DE, NOW),
      /Order period "6m" is not supported on Amazon\.de\. Supported: 30d, 3m, 1y, 2020-2026\./,
    );
  });
});

describe('resolveOrderTimeFilter on amazon.com', () => {
  for (const [period, expected] of [
    ['3m', 'months-3'],
    ['30d', 'last30'],
    ['1y', 'year-2026'],
    ['6m', 'months-6'],
    ['all', 'archived'],
  ]) {
    it(`${period} -> ${expected}`, () => {
      assert.equal(resolveOrderTimeFilter(period, COM, NOW), expected);
    });
  }

  it('explicit years are not offered (not verified on .com)', () => {
    assert.throws(() => resolveOrderTimeFilter('2025', COM, NOW), UnsupportedOrderPeriodError);
  });
});

describe('supportedOrderPeriods', () => {
  it('amazon.de', () => {
    assert.deepEqual(supportedOrderPeriods('amazon.de', NOW), ['30d', '3m', '1y', '2020-2026']);
  });
  it('amazon.com', () => {
    assert.deepEqual(supportedOrderPeriods('amazon.com', NOW), ['30d', '3m', '1y', '6m', 'all']);
  });
});
