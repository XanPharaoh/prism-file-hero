# Plan C discovery notes

Written during Plan B, before any Plan C task, so the design and SEO tasks start from measurements rather
than from the assumption that a `.html` URL is the URL a visitor gets.

## Cloudflare Pages canonicalises away the extension with a 308 (measured 2026-12-03)

Probed against the built artifact with `npx wrangler pages dev deploy --port 8791` + `curl -sI` (full table in
`B-discovery.md`):

```
/features/merge-pdf.html   308 → /features/merge-pdf     (200 after the hop)
/tools.html                308 → /tools
/financial.html            308 → /financial
/features/merge-pdf        200
```

So today, on every real page, the extensionless form is the canonical URL **as far as the host is
concerned** — and the site disagrees with itself about it:

- `site/features/*.html` (generated) emits `<link rel="canonical" href="https://prismfilehero.com/features/<slug>.html">`
  and `<meta property="og:url" content="…/<slug>.html">`;
- `site/sitemap.xml` lists the `.html` forms;
- internal links in the pages and in `site/assets/site.js` are `.html` too.

Every one of those is a URL that answers 308. The page is not broken — it resolves in one hop — but the
signal sent to a crawler is "the canonical address of this document is something that redirects", and every
internal click pays a redirect.

## What Plan C has to decide, deliberately, in one place

Plan C's task-first redesign and SEO work should pick **extensionless as the canonical form** and make the
three sources agree, because that is the form the host already redirects to:

1. **Canonicals + `og:url`** in the generator (`site/tools/generate-features.mjs`) → drop `.html`.
2. **Sitemap URLs** (`site/tools/generate-sitemap.mjs`) → same form as the canonicals, or the two disagree
   again.
3. **Internal links** — the nav and footer in `site/assets/site.js`, every hand-written page, and the
   generated pages → extensionless, so ordinary navigation stops costing a 308.
4. **The `.html` URLs must keep working.** Plan B's redirect table proves the router is the place to do
   that; a 301 from `/tools.html` to `/tools` is a permanent, cacheable statement, and it is the only way a
   bookmark or an old search hit arrives without a hop through a redirect chain. Do not solve this by
   deleting the 308 path's target.
5. **Two pages are absent from the sitemap today** — `support.html` and `legal.html` (the core list was
   `["", "tools", "financial"]` before Plan B, and Plan B only removed `pricing`). If Plan C's SEO strategy
   wants them advertised, add them as a decision with a test row, not as a side effect of the URL change.

`tests/communityCatalogue.test.ts` (sitemap case), `tests/seoMetadata.test.ts`, `tests/communityFreeSite.test.ts`
and `site/tools/generate-features.mjs` all assert the `.html` form. Plan C changes them together; a change to
only one of them makes the site contradict itself about its own URLs, which is the failure this note exists
to prevent.

No Plan C file has been touched to write this. The 308 is host behaviour, identical in production Pages, and
it is why the extensionless retired paths had to be added to `REDIRECTS` during B1.
