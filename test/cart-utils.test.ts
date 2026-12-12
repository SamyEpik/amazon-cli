import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCartDataQuantity,
  parseCartDataPrice,
  isActiveCartRow,
  nextStepperAction,
} from '../src/utils/cart.js';
import { cleanAddressLines } from '../src/core/address.js';

describe('parseCartDataQuantity', () => {
  it('parses positive integers', () => {
    assert.equal(parseCartDataQuantity('1'), 1);
    assert.equal(parseCartDataQuantity(' 12 '), 12);
  });
  it('rejects missing, zero and non-integers', () => {
    for (const v of [null, undefined, '', '0', '1.5', 'abc', '-1']) assert.equal(parseCartDataQuantity(v), null, String(v));
  });
});

describe('parseCartDataPrice', () => {
  it('parses dot decimals (data-price is not locale-formatted)', () => {
    assert.equal(parseCartDataPrice('13.7'), 13.7);
    assert.equal(parseCartDataPrice('1234.56'), 1234.56);
    assert.equal(parseCartDataPrice('5'), 5);
  });
  it('rejects missing and formatted values', () => {
    for (const v of [null, undefined, '', '13,70', '€13.70', 'null']) assert.equal(parseCartDataPrice(v), null, String(v));
  });
});

describe('isActiveCartRow', () => {
  it('keeps active and unknown rows outside the saved section', () => {
    assert.equal(isActiveCartRow({ itemType: 'active', inSavedSection: false }), true);
    assert.equal(isActiveCartRow({ itemType: null, inSavedSection: false }), true);
  });
  it('drops saved-for-later rows', () => {
    assert.equal(isActiveCartRow({ itemType: 'active', inSavedSection: true }), false);
    assert.equal(isActiveCartRow({ itemType: 'saved', inSavedSection: false }), false);
  });
});

describe('nextStepperAction', () => {
  it('steps toward the target', () => {
    assert.equal(nextStepperAction(1, 3), 'increment');
    assert.equal(nextStepperAction(3, 1), 'decrement');
    assert.equal(nextStepperAction(2, 2), 'done');
  });
  it('never decrements at quantity 1 (trash icon)', () => {
    assert.notEqual(nextStepperAction(1, 1), 'decrement');
    assert.notEqual(nextStepperAction(0, 1), 'decrement');
  });
  it('target 0 means delete, invalid targets throw', () => {
    assert.equal(nextStepperAction(1, 0), 'delete');
    assert.equal(nextStepperAction(5, 0), 'delete');
    assert.throws(() => nextStepperAction(1, -1), RangeError);
    assert.throws(() => nextStepperAction(1, 1.5), RangeError);
  });
});

describe('cleanAddressLines', () => {
  it('trims, collapses whitespace, drops empty and repeated lines', () => {
    assert.deepEqual(cleanAddressLines(['  Jane  Doe ', '', null, 'Main St 1', 'Main St 1', '\n 12345 Town\n']), [
      'Jane Doe',
      'Main St 1',
      '12345 Town',
    ]);
  });
});
