/**
 * The WCAG 2.2 contrast maths the design-system tests run on, with no DOM and no dependencies.
 * Kept in `tests/helpers/` so every test that has to prove a colour pair is readable uses the same
 * arithmetic the approved mockups were measured with (`docs/superpowers/plans/notes/C-discovery.md`).
 */

const toChannel = (byte: number) => byte / 255;

const linear = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function parse(hex: string): [number, number, number] {
  const bare = hex.trim().replace(/^#/, '');
  const full = bare.length === 3 ? bare.split('').map((c) => c + c).join('') : bare;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`not a hex colour: "${hex}"`);
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

/** Relative luminance of a colour, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map(toChannel);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** Contrast ratio between two colours, always returned the higher way round (1:1 to 21:1). */
export function contrast(colorA: string, colorB: string): number {
  const [hi, lo] = [luminance(colorA), luminance(colorB)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}
