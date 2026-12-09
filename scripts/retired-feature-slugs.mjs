/**
 * The seven feature slugs Plan A pruned from the catalogue. One list, two readers:
 * `tests/communityCatalogue.test.ts` asserts the catalogue and the sitemap name none of them, and
 * `scripts/release-artifact-check.mjs` probes each one for a true 404 on the assembled artifact.
 * Source: the "7 removed slugs" line in `docs/superpowers/plans/notes/A-discovery.md`.
 */
export const RETIRED_FEATURE_SLUGS = [
  'compare-pdf',
  'grammar-and-spell-check',
  'pdf-qa-assistant',
  'pdf-summary',
  'vat-ready-workbooks',
  'per-client-rules-engine',
  'industry-templates',
];
