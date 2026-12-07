// Generates site/features/<slug>.html for every tool + financial feature.
// Reads the shared data module, writes static pages that reuse the runtime shell.
// PRISM_FEATURE_OUT redirects the pages (used to preview a prune) and PRISM_FEATURE_DATA the module.
import { createRequire } from "module";
import { writeFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createHash } from "crypto";

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.PRISM_FEATURE_DATA || join(HERE, "..", "assets", "features.data.js");
require(DATA);
const PRISM = globalThis.PRISM;
const OUT = process.env.PRISM_FEATURE_OUT || join(HERE, "..", "features");
mkdirSync(OUT, { recursive: true });

// A related link that points at a slug with no page would be a 404 in the middle of a feature page,
// so the catalogue is validated before anything is written rather than skipped quietly.
{
  const slugs = new Set(PRISM.ALL.map(function (f) { return f.slug; }));
  const dangling = [];
  PRISM.ALL.forEach(function (f) {
    (f.related || []).forEach(function (s) { if (!slugs.has(s)) dangling.push(f.slug + " -> " + s); });
  });
  if (dangling.length) throw new Error("related slug missing from the catalogue: " + dangling.join(", "));
}

// Canonical absolute origin for SEO (Batch 10). Overridable via env for staging previews.
const SITE_URL = (process.env.PRF_SITE_URL || "https://prismfilehero.com").replace(/\/+$/, "");

// Asset cache invalidation: every local script/style reference carries a hash of the file it
// points at, so editing an asset changes the URL and the browser cannot serve a stale copy.
// A hand-maintained counter (the old ?v=20261009g) only works if someone remembers to bump it.
const ASSET_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const versionCache = new Map();
function v(rel) {
  if (!versionCache.has(rel)) {
    const hash = createHash("sha256").update(readFileSync(join(ASSET_ROOT, rel))).digest("hex").slice(0, 10);
    versionCache.set(rel, `v=${hash}`);
  }
  return versionCache.get(rel);
}

const FAMILY_BLURB = {
  Organize: "Everyday work on the pages themselves",
  Convert: "Get the content out in a format you can use",
  Optimize: "Make a file smaller, cleaner or more legible",
  Security: "Control who can see, change or run what",
  Financial: "The statement-to-ledger engine",
};
// Every catalogue entry is runs: ["browser"]; the desktop/android/offline labels that used to live here
// named products this one does not ship and could never be reached by the template below.
const RUN_LABEL = {
  browser: "Browser",
};

function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function meta(s) { return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;"); }

function runsChips(runs) {
  return runs.map(function (r) {
    return '<span class="inline-flex items-center rounded-full border border-line px-3 py-1 text-xs font-mono text-muted">' + (RUN_LABEL[r] || r) + "</span>";
  }).join("");
}
function relatedLinks(slugs) {
  return slugs.map(function (s) {
    var f = PRISM.bySlug(s); if (!f) return "";
    return '<a href="/features/' + f.slug + '" class="tool-card group flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-5 py-4 transition-colors hover:border-[color:var(--accent)]">' +
      '<span><span class="block font-display font-semibold text-[15px] text-ink">' + esc(f.name) + '</span>' +
      '<span class="block mt-0.5 text-sm text-muted">' + esc(f.tag) + "</span></span>" +
      '<span class="text-accent transition-transform group-hover:translate-x-0.5" aria-hidden="true">&rarr;</span></a>';
  }).join("");
}

// The spec keeps related tools inside the same job family, and the data's own `related` lists cross that
// line in twenty places. So the list is a preference, not a licence: same-group entries first, then the
// nearest neighbours in the group, until there are three to show.
function relatedFor(f) {
  var sameGroup = PRISM.ALL.filter(function (o) { return o.group === f.group && o.slug !== f.slug; });
  var picked = (f.related || []).filter(function (s) {
    var o = PRISM.bySlug(s);
    return o && o.group === f.group && o.slug !== f.slug;
  });
  sameGroup.forEach(function (o) { if (picked.length < 3 && picked.indexOf(o.slug) < 0) picked.push(o.slug); });
  return picked.slice(0, 3);
}

function breadcrumb(f) {
  var here = SITE_URL + "/features/" + f.slug;
  var groupHome = f.group === "financial" ? SITE_URL + "/financial" : SITE_URL + "/#tools";
  var items = [
    { name: "Home", url: SITE_URL + "/" },
    { name: f.group === "financial" ? "Bank statements" : "All tools", url: groupHome },
    { name: f.name, url: here },
  ];
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(function (it, i) {
      return { "@type": "ListItem", position: i + 1, name: it.name, item: it.url };
    }),
  }).replace(/</g, "\\u003c");
}

function page(f) {
  const isFin = f.group === "financial";
  const groupLabel = isFin ? "Bank statements" : f.family;
  const backHref = isFin ? "/financial" : "/#tools";
  const related = relatedFor(f);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${meta(f.seoTitle)}</title>
<meta name="description" content="${meta(f.seoDescription)}">
<link rel="canonical" href="${SITE_URL}/features/${f.slug}">
<meta name="theme-color" content="#C43C2C">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Prism File Hero">
<meta property="og:url" content="${SITE_URL}/features/${f.slug}">
<meta property="og:title" content="${meta(f.seoTitle)}">
<meta property="og:description" content="${meta(f.seoDescription)}">
<meta property="og:image" content="${SITE_URL}/assets/img/brand/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${meta(f.seoTitle)}">
<meta name="twitter:description" content="${meta(f.seoDescription)}">
<meta name="twitter:image" content="${SITE_URL}/assets/img/brand/og-image.png">
<link rel="stylesheet" href="../assets/fonts.css?${v("assets/fonts.css")}" integrity="sha384-YiRFjtFUpF14QV1s++pYX1JHYg0RF9mdJisd5Xb62y4JNjMvYQOWlMU0HtFH9E6Z" crossorigin="anonymous">
<script src="../assets/vendor/tailwind-jit.js?${v("assets/vendor/tailwind-jit.js")}" integrity="sha384-r6SdLxFNrT+/0GxNHTD+RxE7wK3cZsdzxOJp1T7+PN1TNyyrDk6jn1RDdlObV95f" crossorigin="anonymous"></script>
<script src="../assets/tw.js?${v("assets/tw.js")}"></script>
<link rel="stylesheet" href="../assets/site.css?${v("assets/site.css")}">
<link rel="icon" href="../assets/img/brand/favicon.svg" type="image/svg+xml">
<link rel="icon" type="image/png" sizes="32x32" href="../assets/img/brand/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="../assets/img/brand/favicon-16x16.png">
<link rel="apple-touch-icon" href="../assets/img/brand/apple-touch-icon.png">
<link rel="manifest" href="../assets/site.webmanifest">
<script type="application/ld+json">${breadcrumb(f)}</script>
</head>
<body data-page="${isFin ? "financial" : "tools"}" data-base="../">
<div id="nav-root"></div>

<main id="main" class="w-full font-body text-ink antialiased">

  <section id="top" class="mx-auto max-w-4xl px-6 pt-24 pb-2 md:pt-28">
    <nav aria-label="Breadcrumb" class="font-mono text-[11px] uppercase tracking-[0.16em]">
      <a href="/" class="text-muted hover:text-ink">Home</a>
      <span aria-hidden="true">&nbsp;&middot;&nbsp;</span>
      <a href="${backHref}" class="text-muted hover:text-ink">${esc(groupLabel)}</a>
    </nav>
    <h1 class="mt-3 font-display font-bold tracking-tight text-ink leading-[1.06]" style="font-size:clamp(1.9rem,4.4vw,3rem);">${esc(f.name)}</h1>
    <p class="mt-3 max-w-2xl text-base leading-relaxed text-muted md:text-lg">${esc(f.tag)}</p>
    <p class="tool-badge mt-5">Free &middot; Runs in your browser</p>
  </section>

  <section id="tool" class="mx-auto max-w-4xl px-6 pt-5 pb-14 scroll-mt-24">
    <div id="tool-mount" class="tool" data-tool="${f.slug}" data-name="${esc(f.name)}"></div>
  </section>

  <section class="mx-auto max-w-4xl px-6 pb-16">
    <div class="grid gap-8 md:grid-cols-3">
      <div class="md:col-span-2">
        <h2 class="font-display font-bold tracking-tight text-ink text-2xl">How it works</h2>
        <ul class="mt-4 space-y-3">
          ${f.how.map(function (h) { return '<li class="flex gap-3 text-[15px] leading-relaxed text-muted"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style="background:var(--accent);"></span><span>' + esc(h) + "</span></li>"; }).join("")}
        </ul>
      </div>
      <aside class="md:col-span-1">
        <div class="tool-note">
          <p class="tool-note-l">Runs on</p>
          <div class="mt-2 flex flex-wrap gap-2">${runsChips(f.runs)}</div>
          <p class="mt-4 text-sm leading-relaxed text-muted">Every job runs on your own device. Nothing is uploaded.</p>
        </div>
      </aside>
    </div>
  </section>

  ${related.length ? `<section class="mx-auto max-w-4xl px-6 pb-20">
    <h2 class="font-display font-bold tracking-tight text-ink text-xl">Related tools</h2>
    <div class="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">${relatedLinks(related)}</div>
  </section>` : ""}

</main>

<div id="footer-root"></div>

<script src="../assets/features.data.js?${v("assets/features.data.js")}"></script>
<script src="../assets/site.js?${v("assets/site.js")}"></script>
<script src="../assets/tool.js?${v("assets/tool.js")}"></script>
</body>
</html>
`;
}

let n = 0;
const keep = new Set();
PRISM.ALL.forEach(function (f) {
  writeFileSync(join(OUT, f.slug + ".html"), page(f), "utf-8");
  keep.add(f.slug + ".html");
  n++;
});
// A page left behind from an older catalogue keeps being indexed and linked by the sitemap's rivals,
// so anything in the output folder that is not a current slug is removed.
let dropped = 0;
readdirSync(OUT).forEach(function (name) {
  if (!name.endsWith(".html") || keep.has(name)) return;
  rmSync(join(OUT, name));
  dropped++;
});
console.log("wrote", n, "feature pages to", OUT, "- removed", dropped, "stale");
