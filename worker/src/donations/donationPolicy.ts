/**
 * The whole money surface of the free product, in one file.
 *
 * A donation unlocks nothing, so there is nothing to model beyond "is this one of the three amounts a visitor
 * may choose, and is this a real PayPal order id". Keeping the answers here is what lets D2–D5 refuse a
 * client-supplied amount without each of them re-deciding what an amount means.
 */
export const DONATION_CURRENCY = 'USD';

/** The only amounts a visitor may give. A free-form field would be a payment form, not a donation preset. */
export const DONATION_PRESETS = ['3.00', '5.00', '10.00'] as const;

export type DonationAmount = (typeof DONATION_PRESETS)[number];

export const DEFAULT_DONATION: DonationAmount = '5.00';

/** Written into the order so a wrong or foreign order can be recognised as not ours before it is captured. */
export const DONATION_MARKER = 'prism-community-donation-v1';

export const DONATION_DESCRIPTION = 'Prism File Hero community donation';

export function isDonationAmount(value: unknown): value is DonationAmount {
  return typeof value === 'string' && (DONATION_PRESETS as readonly string[]).includes(value);
}

/**
 * PayPal Orders v2 ids are 10–32 uppercase alphanumeric characters. Anything else is refused before a call is
 * made, so a crafted id cannot reach the API as a path segment.
 */
export function isPayPalOrderId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z0-9]{10,32}$/.test(value);
}
