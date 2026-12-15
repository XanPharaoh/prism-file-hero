/**
 * The whole money surface of the free product, in one file.
 *
 * A donation unlocks nothing, so there is nothing to model beyond "may a visitor give this amount, and is this
 * a real PayPal order id". Keeping the answers here is what lets D2–D5 refuse a client-supplied amount without
 * each of them re-deciding what an amount means.
 */
export const DONATION_CURRENCY = 'USD';

/** The three amounts a visitor may pick in one tap. */
export const DONATION_PRESETS = ['3.00', '5.00', '10.00'] as const;

/**
 * A visitor may also type an amount of their own: $1.00 to $500.00, to the cent. The bounds are what keep the
 * typed field from becoming an open payment form — the string must be canonical ("7.50", never "7", "7.5",
 * "07.50" or "$7.50"), and the same rule is checked again against the order read back before a capture.
 */
export const DONATION_CUSTOM_MIN_CENTS = 100;
export const DONATION_CUSTOM_MAX_CENTS = 50000;

export type DonationAmount = string;

export const DEFAULT_DONATION: DonationAmount = '5.00';

/** Written into the order so a wrong or foreign order can be recognised as not ours before it is captured. */
export const DONATION_MARKER = 'prism-community-donation-v1';

export const DONATION_DESCRIPTION = 'Prism File Hero community donation';

/** A canonical two-decimal USD string to whole cents, or null. Leading zeros are not canonical. */
function donationCents(value: string): number | null {
  if (!/^[1-9]\d{0,3}\.\d{2}$/.test(value)) return null;
  const [whole, cents] = value.split('.');
  return Number(whole) * 100 + Number(cents);
}

export function isDonationAmount(value: unknown): value is DonationAmount {
  if (typeof value !== 'string') return false;
  if ((DONATION_PRESETS as readonly string[]).includes(value)) return true;
  const cents = donationCents(value);
  return cents !== null && cents >= DONATION_CUSTOM_MIN_CENTS && cents <= DONATION_CUSTOM_MAX_CENTS;
}

/**
 * PayPal Orders v2 ids are 10–32 uppercase alphanumeric characters. Anything else is refused before a call is
 * made, so a crafted id cannot reach the API as a path segment.
 */
export function isPayPalOrderId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z0-9]{10,32}$/.test(value);
}
