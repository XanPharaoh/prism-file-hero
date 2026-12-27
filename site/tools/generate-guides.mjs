// Generates site/guides/<slug>.html for the bank-specific statement guide pages.
// Run directly with `node site/tools/generate-guides.mjs`, or via generate-features.mjs.
import { writeFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from "fs";
import { createHash } from "crypto";
import { fileURLToPath, pathToFileURL } from "url";
import { dirname, join, resolve } from "path";
import { createRequire } from "module";

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSET_ROOT = join(HERE, "..");

function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function meta(s) { return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;"); }

function makeVersioner() {
  const cache = new Map();
  return function v(rel) {
    if (!cache.has(rel)) cache.set(rel, `v=${createHash("sha256").update(readFileSync(join(ASSET_ROOT, rel))).digest("hex").slice(0, 10)}`);
    return cache.get(rel);
  };
}

function loadGuides() {
  const require = createRequire(import.meta.url);
  const dataPath = process.env.PRISM_GUIDE_DATA || join(ASSET_ROOT, "assets", "guides.data.js");
  require(dataPath);
  const guides = globalThis.PRISM_GUIDES || [];
  if (!Array.isArray(guides) || !guides.length) throw new Error("guides data is empty");
  return guides;
}

export function generateGuides(options = {}) {
  const guides = options.guides || loadGuides();
  const outDir = options.outDir || process.env.PRISM_GUIDE_OUT || join(ASSET_ROOT, "guides");
  const siteUrl = (options.siteUrl || process.env.PRF_SITE_URL || "https://prismfilehero.com").replace(/\/+$/, "");
  const v = options.version || makeVersioner();
  mkdirSync(outDir, { recursive: true });

  const guideCards = guides.map((g) =>
    '<a href="/guides/' + g.slug + '" class="tool-card group flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-5 py-4 transition-colors hover:border-[color:var(--accent)]">' +
      '<span><span class="block font-display font-semibold text-[15px] text-ink">' + esc(g.name) + '</span>' +
      '<span class="block mt-0.5 text-sm text-muted">' + esc(g.lede) + '</span></span>' +
      '<span class="text-accent transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span></a>'
  ).join("");

  function depthBlock(guide) {
    const hasArticle = guide.article && guide.article.length;
    const hasFaq = guide.faq && guide.faq.length;
    if (!hasArticle && !hasFaq) return "";
    const article = hasArticle
      ? guide.article.map((a) => '<div><h2 class="font-display font-bold tracking-tight text-ink text-2xl">' + esc(a.h) + '</h2><p class="mt-3 text-[15px] leading-relaxed text-muted">' + esc(a.p) + "</p></div>").join("")
      : "";
    const faq = hasFaq
      ? '<div class="mt-8 rounded-xl border border-line bg-surface p-5"><h2 class="font-display font-bold tracking-tight text-ink text-xl">Frequently asked</h2><div class="mt-4 space-y-4">' +
        guide.faq.map((q) => '<div><h3 class="font-display font-semibold text-[15px] text-ink">' + esc(q.q) + '</h3><p class="mt-1 text-[15px] leading-relaxed text-muted">' + esc(q.a) + "</p></div>").join("") +
        "</div></div>"
      : "";
    return '\n    <div class="mt-10 space-y-8">' + article + faq + "</div>";
  }

  const page = (guide) => {
    const canonical = `${siteUrl}/guides/${guide.slug}`;
    const others = guides.filter((o) => o.slug !== guide.slug).slice(0, 4).map((o) =>
      '<a href="/guides/' + o.slug + '" class="tool-card group flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-5 py-4 transition-colors hover:border-[color:var(--accent)]">' +
        '<span><span class="block font-display font-semibold text-[15px] text-ink">' + esc(o.name) + '</span>' +
        '<span class="block mt-0.5 text-sm text-muted">' + esc(o.lede) + '</span></span>' +
        '<span class="text-accent transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span></a>'
    ).join("");
    const crumb = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name: "Accounting tools", item: `${siteUrl}/financial` },
        { "@type": "ListItem", position: 3, name: guide.name, item: canonical },
      ],
    }).replace(/</g, "\\u003c");
    const description = guide.seoDescription;
    const faqJson = (guide.faq && guide.faq.length)
      ? JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: guide.faq.map(function (q) {
            return { "@type": "Question", name: q.q, acceptedAnswer: { "@type": "Answer", text: q.a } };
          }),
        }).replace(/</g, "\\u003c")
      : "";
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${meta(guide.seoTitle)}</title>
<meta name="description" content="${meta(description)}">
<link rel="canonical" href="${canonical}">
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
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${meta(guide.seoTitle)}">
<meta property="og:description" content="${meta(description)}">
<meta property="og:image" content="${siteUrl}/assets/img/brand/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${meta(guide.seoTitle)}">
<meta name="twitter:description" content="${meta(description)}">
<meta name="twitter:image" content="${siteUrl}/assets/img/brand/og-image.png">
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
<script type="application/ld+json">${crumb}</script>
${faqJson ? `<script type="application/ld+json">${faqJson}</script>` : ""}
</head>
<body data-page="financial" data-base="../">
<div id="nav-root"></div>

<main id="main" class="w-full font-body text-ink antialiased">
  <section id="top" class="mx-auto max-w-4xl px-6 pt-24 pb-2 text-center md:pt-28">
    <p class="font-display text-sm font-semibold uppercase tracking-[0.16em] text-accent">Bank statement guide</p>
    <h1 class="mx-auto mt-3 font-display font-bold tracking-tight text-ink leading-[1.06]" style="font-size:clamp(2rem,4.6vw,2.5rem);">${esc(guide.name)}</h1>
    <p class="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-muted md:text-lg">${esc(guide.lede)}</p>
  </section>

  <section id="tool" class="mx-auto max-w-4xl px-6 pt-5 pb-14 scroll-mt-24">
    <div id="tool-mount" class="tool" data-tool="bank-statement-to-xlsx" data-name="Bank Statement to Excel" data-action="Convert to Excel"></div>
  </section>

  <section class="mx-auto max-w-3xl px-6 pb-14">
    <h2 class="font-display font-bold tracking-tight text-ink text-2xl">Convert a ${esc(guide.bank)} statement to Excel</h2>
    <p class="mt-4 text-base leading-relaxed text-muted">${esc(guide.intro)}</p>
    <h3 class="mt-8 font-display font-semibold tracking-tight text-ink text-lg">What it handles</h3>
    <p class="mt-2 text-base leading-relaxed text-muted">${esc(guide.handles)}</p>
    <h3 class="mt-8 font-display font-semibold tracking-tight text-ink text-lg">How to convert a ${esc(guide.bank)} statement</h3>
    <ol class="mt-3 space-y-3">
      <li class="flex gap-3 text-[15px] leading-relaxed text-muted"><span class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold" style="background:var(--accent);color:var(--on-accent);">1</span><span>Select your ${esc(guide.bank)} PDF statement above.</span></li>
      <li class="flex gap-3 text-[15px] leading-relaxed text-muted"><span class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold" style="background:var(--accent);color:var(--on-accent);">2</span><span>Keep <strong>Checked spreadsheet</strong> selected and click <strong>Convert to Excel</strong>.</span></li>
      <li class="flex gap-3 text-[15px] leading-relaxed text-muted"><span class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold" style="background:var(--accent);color:var(--on-accent);">3</span><span>Review the spreadsheet and click <strong>Download Excel file</strong>.</span></li>
    </ol>
    <p class="mt-6 text-[15px] leading-relaxed text-muted">${esc(guide.note)}</p>
    <p class="mt-4 text-[15px] leading-relaxed text-muted">Every tool on Prism File Hero is free. No account is needed, and your statement is handled in the browser and not sent anywhere.</p>${depthBlock(guide)}
    <p class="mt-4 text-[15px] leading-relaxed text-muted">Need to check the figures first? Use <a href="/features/ledger-guard" class="underline underline-offset-4 hover:text-ink">Check a Ledger</a> to test the exported rows against the opening and closing balance. For the general tool page, visit <a href="/features/bank-statement-to-xlsx" class="underline underline-offset-4 hover:text-ink">Bank Statement to Excel</a>.</p>
  </section>

  <section class="mx-auto max-w-4xl px-6 pb-12">
    <h2 class="font-display font-bold tracking-tight text-ink text-xl">Other bank statement guides</h2>
    <div class="mt-5 grid gap-3 sm:grid-cols-2">${others}</div>
  </section>

  <section class="mx-auto max-w-4xl px-6 pb-20">
    <a class="home-cta-quiet" href="/support">Something not working as intended? Contact us</a>
  </section>
</main>

<div id="footer-root"></div>

<script src="../assets/features.data.js?${v("assets/features.data.js")}"></script>
<script src="../assets/site.js?${v("assets/site.js")}"></script>
<script src="../assets/tool.js?${v("assets/tool.js")}"></script>
</body>
</html>
`;
  };

  let n = 0;
  const keep = new Set();
  for (const guide of guides) {
    writeFileSync(join(outDir, `${guide.slug}.html`), page(guide), "utf8");
    keep.add(`${guide.slug}.html`);
    n++;
  }
  let dropped = 0;
  for (const name of readdirSync(outDir)) {
    if (!name.endsWith(".html") || keep.has(name)) continue;
    rmSync(join(outDir, name));
    dropped++;
  }
  return { count: n, dropped };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = generateGuides();
  console.log(`wrote ${result.count} bank guide pages to ${process.env.PRISM_GUIDE_OUT || join(ASSET_ROOT, "guides")}`);
}
