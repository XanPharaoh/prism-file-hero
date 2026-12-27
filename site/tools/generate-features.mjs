// Generates site/features/<slug>.html for every tool + financial feature.
// Reads the shared data module, writes static pages that reuse the runtime shell.
// PRISM_FEATURE_OUT redirects the pages (used to preview a prune) and PRISM_FEATURE_DATA the module.
import { createRequire } from "module";
import { writeFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createHash } from "crypto";
import { generateGuides } from "./generate-guides.mjs";

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.PRISM_FEATURE_DATA || join(HERE, "..", "assets", "features.data.js");
require(DATA);
const PRISM = globalThis.PRISM;
try { require(join(HERE, "..", "assets", "guides.data.js")); } catch {}
const BANK_GUIDES = globalThis.PRISM_GUIDES || [];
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
const ASSET_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const versionCache = new Map();
function v(rel) {
  if (!versionCache.has(rel)) {
    const hash = createHash("sha256").update(readFileSync(join(ASSET_ROOT, rel))).digest("hex").slice(0, 10);
    versionCache.set(rel, `v=${hash}`);
  }
  return versionCache.get(rel);
}

function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function meta(s) { return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;"); }

function toolTiles(slugs) {
  return slugs.map(function (s) {
    var f = PRISM.bySlug(s); if (!f) return "";
    return '<a href="/features/' + f.slug + '" class="tool-card group flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-5 py-4 transition-colors hover:border-[color:var(--accent)]">' +
      '<span><span class="block font-display font-semibold text-[15px] text-ink">' + esc(f.name) + '</span>' +
      '<span class="block mt-0.5 text-sm text-muted">' + esc(f.tag) + '</span></span>' +
      '<span class="text-accent transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span></a>';
  }).join("");
}

function articleBlock(f) {
  if (!f.article || !f.article.length) return "";
  const faq = f.faq && f.faq.length
    ? '<div class="mt-8 rounded-xl border border-line bg-surface p-5"><h2 class="font-display font-bold tracking-tight text-ink text-xl">Frequently asked</h2><div class="mt-4 space-y-4">' +
      f.faq.map(function (q) { return '<div><h3 class="font-display font-semibold text-[15px] text-ink">' + esc(q.q) + '</h3><p class="mt-1 text-[15px] leading-relaxed text-muted">' + esc(q.a) + "</p></div>"; }).join("") +
      "</div></div>"
    : "";
  return '<section class="mx-auto max-w-4xl px-6 pb-16"><div class="space-y-8">' +
    f.article.map(function (a) { return '<div><h2 class="font-display font-bold tracking-tight text-ink text-2xl">' + esc(a.h) + '</h2><p class="mt-3 text-[15px] leading-relaxed text-muted">' + esc(a.p) + "</p></div>"; }).join("") +
    faq + "</div></section>";
}

function bankGuidesBlock() {
  if (!BANK_GUIDES.length) return "";
  return '<section class="mx-auto max-w-4xl px-6 pb-14"><h2 class="font-display font-bold tracking-tight text-ink text-2xl">Bank statement guides</h2><p class="mt-2 text-[15px] leading-relaxed text-muted">Working with a specific South African bank? Open the guide for that bank.</p><div class="mt-5 grid gap-3 sm:grid-cols-2">' +
    BANK_GUIDES.map(function (g) { return '<a href="/guides/' + g.slug + '" class="tool-card group flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-5 py-4 transition-colors hover:border-[color:var(--accent)]"><span><span class="block font-display font-semibold text-[15px] text-ink">' + esc(g.name) + '</span><span class="block mt-0.5 text-sm text-muted">' + esc(g.lede) + '</span></span><span class="text-accent transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span></a>'; }).join("") +
    "</div></section>";
}

// Four neighbours from the tool's own group, in catalogue order.
function moreTools(f) {
  return PRISM.ALL.filter(function (o) { return o.group === f.group && o.slug !== f.slug; })
    .slice(0, 4)
    .map(function (o) { return o.slug; });
}

function breadcrumb(f) {
  var here = SITE_URL + "/features/" + f.slug;
  var groupHome = f.group === "financial" ? SITE_URL + "/financial" : SITE_URL + "/#tools";
  var items = [
    { name: "Home", url: SITE_URL + "/" },
    { name: f.group === "financial" ? "Accounting tools" : "All tools", url: groupHome },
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

// FAQPage + HowTo structured data: the reels' "schema markup" and "answer the buyer's next
// question" tactics. Both are emitted only when the entry actually carries that content, and the
// BreadcrumbList stays the first block so the existing crumb test keeps reading it.
function faqSchema(f) {
  if (!f.faq || !f.faq.length) return "";
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: f.faq.map(function (q) {
      return { "@type": "Question", name: q.q, acceptedAnswer: { "@type": "Answer", text: q.a } };
    }),
  }).replace(/</g, "\\u003c");
}

function howToSchema(f) {
  var steps = ["Select your PDF.", "Click " + f.action + ".", "Download your file."];
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: f.howTitle,
    step: steps.map(function (s, i) {
      return { "@type": "HowToStep", position: i + 1, name: s };
    }),
  }).replace(/</g, "\\u003c");
}

function page(f) {
  const more = moreTools(f);
  const steps = ["Select your PDF.", "Click " + f.action + ".", "Download your file."];

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${meta(f.seoTitle)}</title>
<meta name="description" content="${meta(f.seoDescription)}">
<link rel="canonical" href="${SITE_URL}/features/${f.slug}">
<meta name="color-scheme" content="light dark">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Prism File Hero">
<script>try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);}catch(e){}
(function(){function d(){var els=document.querySelectorAll('style.darkreader,link.darkreader,style[class*="darkreader"],link[class*="darkreader"],style[id*="darkreader"],link[id*="darkreader"],style[data-darkreader],link[data-darkreader]');for(var i=0;i<els.length;i++){var e=els[i];try{if(e.sheet)e.sheet.disabled=true;e.disabled=true}catch(x){}if(e.getAttribute("media")!=="not all")e.setAttribute("media","not all")}}d();try{new MutationObserver(d).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["media"]})}catch(x){}})();</script>
<meta name="theme-color" content="#C43C2C" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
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
<link rel="icon" href="../assets/img/brand/favicon.svg?${v("assets/img/brand/favicon.svg")}" type="image/svg+xml">
<link rel="icon" href="../assets/img/brand/favicon.ico?${v("assets/img/brand/favicon.ico")}" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="../assets/img/brand/favicon-32x32.png?${v("assets/img/brand/favicon-32x32.png")}">
<link rel="icon" type="image/png" sizes="16x16" href="../assets/img/brand/favicon-16x16.png?${v("assets/img/brand/favicon-16x16.png")}">
<link rel="apple-touch-icon" href="../assets/img/brand/apple-touch-icon.png?${v("assets/img/brand/apple-touch-icon.png")}">
<link rel="manifest" href="../assets/site.webmanifest">
<script type="application/ld+json">${breadcrumb(f)}</script>
</head>
<body data-page="${f.group === "financial" ? "financial" : "tools"}" data-base="../">
<div id="nav-root"></div>

<main id="main" class="w-full font-body text-ink antialiased">

  <section id="top" class="mx-auto max-w-4xl px-6 pt-24 pb-2 text-center md:pt-28">
    <h1 class="mx-auto mt-3 font-display font-bold tracking-tight text-ink leading-[1.06]" style="font-size:clamp(2rem,4.6vw,2.5rem);">${esc(f.name)}</h1>
    <p class="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-muted md:text-lg">${esc(f.tag)}</p>
  </section>

  <section id="tool" class="mx-auto max-w-4xl px-6 pt-5 pb-14 scroll-mt-24">
    <div id="tool-mount" class="tool" data-tool="${f.slug}" data-name="${meta(f.name)}" data-action="${meta(f.action)}"></div>
  </section>

  <section class="mx-auto max-w-4xl px-6 pb-16">
    <h2 class="font-display font-bold tracking-tight text-ink text-2xl">${esc(f.howTitle)}</h2>
    <ol class="mt-4 space-y-3">
      ${steps.map(function (s, i) { return '<li class="flex gap-3 text-[15px] leading-relaxed text-muted"><span class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold" style="background:var(--accent);color:var(--on-accent);">' + (i + 1) + "</span><span>" + esc(s) + "</span></li>"; }).join("")}
    </ol>
    <p class="mt-5 text-[15px] leading-relaxed text-muted">${esc(f.name)} is free to use. ${esc(f.tag)} No account is needed, and your file is handled in the browser and not sent anywhere.</p>
  </section>

  ${articleBlock(f)}

  ${f.slug === "bank-statement-to-xlsx" ? bankGuidesBlock() : ""}

  ${f.slug === "pdf-to-excel" ? `<section class="mx-auto max-w-4xl px-6 pb-10">
    <p class="text-base leading-relaxed text-muted">Working with a bank statement? Try <a href="/features/bank-statement-to-xlsx" class="underline underline-offset-4 hover:text-ink">Bank Statement to Excel</a>.</p>
  </section>` : ""}

  <section class="mx-auto max-w-4xl px-6 pb-10">
    <h2 class="font-display font-bold tracking-tight text-ink text-xl">More PDF tools</h2>
    <div class="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">${toolTiles(more)}</div>
  </section>

  <section class="mx-auto max-w-4xl px-6 pb-20">
    <a class="home-cta-quiet" href="/support">Something not working as intended? Contact us</a>
  </section>

</main>

<div id="footer-root"></div>

<script src="../assets/features.data.js?${v("assets/features.data.js")}"></script>
<script src="../assets/site.js?${v("assets/site.js")}"></script>
<script src="../assets/tool.js?${v("assets/tool.js")}"></script>
${faqSchema(f) ? `<script type="application/ld+json">${faqSchema(f)}</script>\n` : ""}${howToSchema(f) ? `<script type="application/ld+json">${howToSchema(f)}</script>\n` : ""}</body>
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
if (!process.env.PRISM_FEATURE_OUT || process.env.PRISM_GUIDE_OUT) {
  const guideOut = process.env.PRISM_GUIDE_OUT || join(HERE, "..", "guides");
  const guides = generateGuides({ outDir: guideOut, siteUrl: SITE_URL, version: v });
  console.log("wrote", guides.count, "bank guide pages to", guideOut, "- removed", guides.dropped, "stale");
}
