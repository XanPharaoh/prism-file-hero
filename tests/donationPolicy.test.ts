/**
 * Plan D Task D1 — the money rules, in one module, before anything can spend them.
 *
 * A donation is the only place this free product touches money, and it moves in one direction: a visitor may
 * give. Nothing may be unlocked by giving, so the set of amounts is closed, the currency is fixed, and the
 * order-id shape is checked before a PayPal call is ever made. This file is the gate on all three.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DONATION,
  DONATION_CURRENCY,
  DONATION_DESCRIPTION,
  DONATION_MARKER,
  DONATION_PRESETS,
  isDonationAmount,
  isPayPalOrderId,
} from '../worker/src/donations/donationPolicy';

describe('the donation policy', () => {
  it('offers exactly the three approved presets, with a middle default', () => {
    expect([...DONATION_PRESETS]).toEqual(['3.00', '5.00', '10.00']);
    expect(DEFAULT_DONATION).toBe('5.00');
    expect(DONATION_CURRENCY).toBe('USD');
    expect(DONATION_DESCRIPTION).toBe('Prism File Hero community donation');
    expect(DONATION_MARKER).toBe('prism-community-donation-v1');
  });

  it('accepts only a preset string', () => {
    for (const value of ['3.00', '5.00', '10.00']) {
      expect(isDonationAmount(value), `${value} is a preset`).toBe(true);
    }
  });

  it('refuses every amount that is not exactly a preset string', () => {
    for (const value of [5, '5', '5.00 ', '0.01', '1.00', '$5', {}, null, ['5.00'], undefined, '5,00', '10.0']) {
      expect(isDonationAmount(value), `${JSON.stringify(value)} must not be a donation amount`).toBe(false);
    }
  });

  it('keeps a preset and its guard in step', () => {
    for (const value of DONATION_PRESETS) expect(isDonationAmount(value)).toBe(true);
    // a client-supplied free amount is the failure mode the closed set exists to prevent
    expect(isDonationAmount('250.00')).toBe(false);
  });

  it('recognises a PayPal Orders v2 id and nothing else', () => {
    expect(isPayPalOrderId('5O190127TN364715T')).toBe(true);
    expect(isPayPalOrderId('0BF77187FF7750502')).toBe(true);
    for (const value of ['abc', '5O19-0127', 'A'.repeat(33), 123, '', null, undefined, {}, '5O190127TN364715T; DROP TABLE']) {
      expect(isPayPalOrderId(value), `${JSON.stringify(value)} is not an order id`).toBe(false);
    }
  });

  it('holds the shortest legal id and the longest', () => {
    expect(isPayPalOrderId('A'.repeat(10))).toBe(true);
    expect(isPayPalOrderId('A'.repeat(32))).toBe(true);
    expect(isPayPalOrderId('A'.repeat(9))).toBe(false);
  });

  it('is lowercase-insensitive in the wrong direction: a lowercase id is refused', () => {
    // the documented pattern is uppercase alphanumerics; accepting lowercase would let a crafted id through
    expect(isPayPalOrderId('5o190127tn364715t')).toBe(false);
  });
});
