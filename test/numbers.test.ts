import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePrice,
  parseRating,
  parseCount,
  formatPrice,
  formatCount,
  formatRating,
  getSeparators,
} from '../src/utils/numbers.js';

const DE = 'de-DE';
const EN = 'en-US';
const NBSP = ' ';
const NNBSP = ' ';

function table(fn: (t: string, l: string) => number | null, locale: string, cases: [string, number | null][]) {
  for (const [input, expected] of cases) {
    it(`${JSON.stringify(input)} -> ${expected}`, () => assert.equal(fn(input, locale), expected));
  }
}

describe('getSeparators', () => {
  it('de-DE', () => assert.deepEqual(getSeparators(DE), { decimal: ',', group: '.' }));
  it('en-US', () => assert.deepEqual(getSeparators(EN), { decimal: '.', group: ',' }));
  it('fr-FR groups with a space', () => assert.deepEqual(getSeparators('fr-FR'), { decimal: ',', group: ' ' }));
});

describe('parsePrice de-DE', () => {
  table(parsePrice, DE, [
    ['29,99 €', 29.99],
    [`29,99${NBSP}€`, 29.99],
    [`29,99${NNBSP}€`, 29.99],
    ['29,99€', 29.99],
    ['€ 29,99', 29.99],
    ['EUR 29,99', 29.99],
    ['1.299,00 €', 1299],
    ['1.299 €', 1299],
    ['12.345.678,90 €', 12345678.9],
    ['ab 5,49 €', 5.49],
    ['5,49 € - 12,99 €', 5.49],
    ['Preis: 29,99 €', 29.99],
    ['Zwischensumme (3 Artikel): 45,67 €', 45.67],
    ['  0,99 €  ', 0.99],
    ['5 €', 5],
  ]);
});

describe('parsePrice en-US', () => {
  table(parsePrice, EN, [
    ['$29.99', 29.99],
    ['$1,299.00', 1299],
    ['$1,299', 1299],
    ['US$29.99', 29.99],
    ['$5.49 - $12.99', 5.49],
    ['Subtotal (3 items): $45.67', 45.67],
    [`$${NBSP}29.99`, 29.99],
  ]);
});

describe('parsePrice other locales', () => {
  table(parsePrice, 'fr-FR', [[`1${NNBSP}299,00${NBSP}€`, 1299]]);
  table(parsePrice, 'de-CH', [["CHF 1'299.00", 1299], ['CHF 1’299.00', 1299]]);
});

describe('parsePrice mixed formats (text unambiguous on its own)', () => {
  // amazon.de with the English UI: prices render US-style.
  table(parsePrice, DE, [
    ['€29.99', 29.99],
    ['€1,299.00', 1299],
    ['€1,299', 1299],
  ]);
  // German-formatted text while the locale is en-US.
  table(parsePrice, EN, [
    ['29,99 €', 29.99],
    ['1.299,00 €', 1299],
    ['1.299 €', 1299],
  ]);
});

describe('parseRating', () => {
  table(parseRating, DE, [
    ['4,5 von 5 Sternen', 4.5],
    ['4,5', 4.5],
    ['5,0 von 5 Sternen', 5],
    ['4.5 out of 5 stars', 4.5], // mixed
  ]);
  table(parseRating, EN, [
    ['4.5 out of 5 stars', 4.5],
    ['4.5', 4.5],
    ['4,5 von 5 Sternen', 4.5], // mixed
  ]);
});

describe('parseCount de-DE', () => {
  table(parseCount, DE, [
    ['1.234', 1234],
    ['(1.234)', 1234],
    ['12.345 Sternebewertungen', 12345],
    ['1.234 Bewertungen', 1234],
    ['1.234.567 Bewertungen', 1234567],
    ['1,2 Tsd.', 1200],
    ['3 Mio.', 3000000],
    ['10.000+', 10000],
    ['42', 42],
    ['1,234', 1234], // mixed: a single separator + 3 digits is a group in any locale
  ]);
});

describe('parseCount en-US', () => {
  table(parseCount, EN, [
    ['1,234', 1234],
    ['(1,234)', 1234],
    ['12,345 ratings', 12345],
    ['1.2K', 1200],
    ['10K+', 10000],
    ['2M', 2000000],
    ['1.234', 1234], // mixed
    ['1,234,567 global ratings', 1234567],
  ]);
});

// Strings seen verbatim on amazon.de (logged-out recon, Dec 2026).
describe('verified amazon.de page text', () => {
  describe('prices (.a-offscreen)', () => {
    table(parsePrice, DE, [
      [`13,10${NBSP}€`, 13.1], // search result
      ['4,97€', 4.97], // product core price, no space
      ['11,60€', 11.6], // Spar-Abo price
      ['€12,10', 12.1],
      [`18.07${NBSP}€`, 18.07],
      ['null', null], // literal text "null" in an .a-offscreen span
      ['', null],
    ]);
  });
  describe('ratings', () => {
    table(parseRating, DE, [
      ['4,8 von 5 Sternen', 4.8],
      ['4,6 von 5 Sternen', 4.6],
    ]);
  });
  describe('review counts', () => {
    table(parseCount, DE, [
      ['(9068)', 9068],
      ['(20.570)', 20570],
      ['(57.492)', 57492],
      ['(322.954)', 322954],
      ['9.068 Bewertungen', 9068],
      ['57.492 Rezensionen', 57492],
    ]);
  });
});

describe('invalid input -> null', () => {
  for (const fn of [parsePrice, parseRating, parseCount]) {
    for (const input of [null, undefined, '', '   ', `${NBSP}`, 'null', 'Derzeit nicht verfügbar', '€', 'N/A']) {
      it(`${fn.name}(${JSON.stringify(input)})`, () => {
        assert.equal(fn(input, DE), null);
        assert.equal(fn(input, EN), null);
      });
    }
  }
});

describe('formatPrice', () => {
  it('de-DE/EUR', () => assert.equal(formatPrice(29.99, { locale: DE, currency: 'EUR' }), `29,99${NBSP}€`));
  it('de-DE/EUR thousands', () => assert.equal(formatPrice(1299, { locale: DE, currency: 'EUR' }), `1.299,00${NBSP}€`));
  it('en-US/USD', () => assert.equal(formatPrice(29.99, { locale: EN, currency: 'USD' }), '$29.99'));
  it('en-US/USD thousands', () => assert.equal(formatPrice(1299, { locale: EN, currency: 'USD' }), '$1,299.00'));
  it('round-trips through parsePrice', () => {
    for (const [locale, currency] of [[DE, 'EUR'], [EN, 'USD']]) {
      for (const n of [0.99, 5.49, 29.99, 1299, 12345.67]) {
        assert.equal(parsePrice(formatPrice(n, { locale, currency }), locale), n);
      }
    }
  });
});

describe('formatCount / formatRating', () => {
  it('formatCount de-DE', () => assert.equal(formatCount(12345, DE), '12.345'));
  it('formatCount en-US', () => assert.equal(formatCount(12345, EN), '12,345'));
  it('formatRating de-DE', () => assert.equal(formatRating(4.5, DE), '4,5'));
  it('formatRating en-US', () => assert.equal(formatRating(4.5, EN), '4.5'));
});
