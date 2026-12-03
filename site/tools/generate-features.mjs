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
  "AI Labs": "Reading, comparing and answering with a model",
  Financial: "The statement-to-ledger engine",
};
const RUN_LABEL = {
  browser: "Browser", desktop: "Desktop", android: "Android", offline: "Offline",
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
    return '<a href="' + f.slug + '.html" class="group flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-5 py-4 transition-colors hover:border-[color:var(--accent)]">' +
      '<span><span class="block font-display font-semibold text-[15px] text-ink">' + esc(f.name) + '</span>' +
      '<span class="block mt-0.5 text-sm text-muted">' + esc(f.tag) + "</span></span>" +
      '<span class="text-accent transition-transform group-hover:translate-x-0.5" aria-hidden="true">&rarr;</span></a>';
  }).join("");
}

function page(f) {
  const isFin = f.family === "Financial";
  const toolsHref = "../tools.html";
  const finHref = "../financial.html";
  const backHref = isFin ? finHref : toolsHref;
  const backLabel = isFin ? "Back to the financial engine" : "Back to all tools";
  const demoCta = '<a href="#tool" class="rounded-full bg-white px-7 py-3.5 font-display font-semibold text-sm transition-transform duration-300 hover:-translate-y-0.5" style="color:#0b0f16;">Try it here</a>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${meta(f.name)} &middot; Prism File Hero</title>
<meta name="description" content="${meta(f.lede)}">
<link rel="stylesheet" href="../assets/fonts.css?${v("assets/fonts.css")}" integrity="sha384-YiRFjtFUpF14QV1s++pYX1JHYg0RF9mdJisd5Xb62y4JNjMvYQOWlMU0HtFH9E6Z" crossorigin="anonymous">
<script src="../assets/vendor/tailwind-jit.js" integrity="sha384-r6SdLxFNrT+/0GxNHTD+RxE7wK3cZsdzxOJp1T7+PN1TNyyrDk6jn1RDdlObV95f" crossorigin="anonymous"></script>
<script src="../assets/tw.js?${v("assets/tw.js")}"></script>
<link rel="stylesheet" href="../assets/site.css?${v("assets/site.css")}">
<link rel="icon" href="../assets/img/brand/favicon.svg" type="image/svg+xml">
<link rel="icon" type="image/png" sizes="32x32" href="../assets/img/brand/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="../assets/img/brand/favicon-16x16.png">
<link rel="apple-touch-icon" href="../assets/img/brand/apple-touch-icon.png">
<link rel="manifest" href="../assets/site.webmanifest">
<meta name="theme-color" content="#0b0f16">
<link rel="canonical" href="${SITE_URL}/features/${f.slug}.html">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Prism File Hero">
<meta property="og:url" content="${SITE_URL}/features/${f.slug}.html">
<meta property="og:title" content="${meta(f.name)} &middot; Prism File Hero">
<meta property="og:description" content="${meta(f.lede)}">
<meta property="og:image" content="${SITE_URL}/assets/img/brand/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${meta(f.name)} &middot; Prism File Hero">
<meta name="twitter:description" content="${meta(f.lede)}">
<meta name="twitter:image" content="${SITE_URL}/assets/img/brand/og-image.png">
</head>
<body data-page="${isFin ? "financial" : "tools"}" data-base="../">
<div id="nav-root"></div>

<main id="main" class="overflow-x-hidden w-full max-w-full bg-ground text-ink font-body antialiased">

  <section id="top" class="relative isolate overflow-hidden" style="background:var(--slab);color:var(--slab-ink);">
    <div class="absolute inset-0 -z-10" style="background:radial-gradient(90% 80% at 85% 0%, rgba(200,16,46,.18) 0%, rgba(11,15,22,0) 55%);"></div>
    <div class="mx-auto max-w-4xl px-6 pt-40 pb-20 md:pt-48 md:pb-24">
      <a href="${backHref}" class="font-mono text-[11px] uppercase tracking-[0.16em]" style="color:#8b95a3;">${isFin ? "Financial engine" : f.family} &middot; ${esc(FAMILY_BLURB[f.family] || "")}</a>
      <h1 class="hero-in mt-4 font-display font-bold tracking-tighter leading-[1.04]" style="font-size:clamp(2.3rem,5vw,4rem);">${esc(f.name)}</h1>
      <p class="hero-in mt-6 max-w-2xl text-lg md:text-xl leading-relaxed" style="color:#b6bfcb;">${esc(f.lede)}</p>
      <div class="hero-in mt-10 flex flex-wrap items-center gap-4">
        ${demoCta}
        <a href="../pricing.html" class="rounded-full border px-7 py-3.5 font-display font-medium text-sm transition-colors hover:bg-white/10" style="border-color:rgba(242,244,248,.35);color:#f2f4f8;">Compare plans</a>
      </div>
    </div>
  </section>

  <section id="tool" class="mx-auto max-w-4xl px-6 pt-14 md:pt-16 scroll-mt-24">
    <div id="tool-mount" data-tool="${f.slug}" data-name="${esc(f.name)}"></div>
  </section>

  <section class="mx-auto max-w-4xl px-6 py-20 md:py-28">
    <div class="grid grid-cols-1 md:grid-cols-3 gap-10">
      <div class="md:col-span-2">
        <h2 class="font-display font-bold tracking-tight text-ink text-2xl">How it works</h2>
        <ul class="mt-5 space-y-4">
          ${f.how.map(function (h) { return '<li class="flex gap-3 text-[15px] leading-relaxed text-muted"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style="background:var(--accent);"></span><span>' + esc(h) + "</span></li>"; }).join("")}
        </ul>
      </div>
      <aside class="md:col-span-1">
        <div class="rounded-2xl border border-line bg-surface p-6">
          <p class="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">Runs on</p>
          <div class="mt-3 flex flex-wrap gap-2">${runsChips(f.runs)}</div>
          <p class="mt-5 text-sm text-muted">Files are processed on your machine. Nothing is uploaded for local jobs.</p>
        </div>
      </aside>
    </div>
  </section>

  ${f.related && f.related.length ? `<section class="border-t border-line bg-ground">
    <div class="mx-auto max-w-4xl px-6 py-16 md:py-20">
      <h2 class="font-display font-bold tracking-tight text-ink text-xl">Related tools</h2>
      <div class="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">${relatedLinks(f.related)}</div>
    </div>
  </section>` : ""}

  <section class="relative isolate overflow-hidden" style="background:var(--slab);color:var(--slab-ink);">
    <div class="mx-auto max-w-4xl px-6 py-20 md:py-24 text-center">
      <h2 class="font-display font-bold tracking-tighter leading-[1.05]" style="font-size:clamp(1.8rem,4vw,2.8rem);">Run ${esc(f.name)} right in your browser.</h2>
      <p class="mt-4 text-lg" style="color:#b6bfcb;">No install to start &middot; it runs in this tab. Unlimited runs, advanced OCR and the AI suite are what Pro unlocks.</p>
      <div class="mt-9 flex flex-wrap items-center justify-center gap-4">
        <a href="#tool" class="rounded-full bg-white px-8 py-4 font-display font-semibold text-base transition-transform duration-300 hover:-translate-y-0.5" style="color:#0b0f16;">Use this tool</a>
        <a href="../upgrade.html?plan=pro&cycle=annual" class="rounded-full border px-8 py-4 font-display font-medium text-base transition-colors hover:bg-white/10" style="border-color:rgba(242,244,248,.35);color:#f2f4f8;">Upgrade to Pro</a>
      </div>
    </div>
  </section>

</main>

<div id="footer-root"></div>

<script src="../assets/vendor/gsap.min.js" integrity="sha384-g4NTh/Iv5PPU4xPyhEWqPcwtNXOvdaDI8LLnyYfyNZOjKJeYQyjzQ9X5275eBjpt" crossorigin="anonymous"></script>
<script src="../assets/vendor/scrolltrigger.min.js" integrity="sha384-Z3REaz79l2IaAZqJsSABtTbhjgOUYyV3p90XNnAPCSHg3EMTz1fouunq9WZRtj3d" crossorigin="anonymous"></script>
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
