/* Prism File Hero: shared shell: nav/footer, tool data, ticker, filters, motion.
   Each page sets <body data-page="home|tools|financial|support"> and provides mount points. */
(function () {
  "use strict";

  // Prefix for pages served from a subfolder (feature pages set data-base="../").
  var BASE = (typeof document !== "undefined" && document.body.getAttribute("data-base")) || "";

  /* ---------------- data ---------------- */
  // The catalogue lives in features.data.js and nowhere else. This page cannot advertise a tool the
  // data does not list, because there is no second list to drift out of sync with it.
  var ALL = (typeof window !== "undefined" && window.PRISM && window.PRISM.ALL) || [];
  var GROUP_LABEL = { organize: "Organize", convert: "Convert", optimize: "Optimize", security: "Security", ocr: "OCR", financial: "Financial" };
  function labelOf(group) { return GROUP_LABEL[group] || group; }

  /* ---------------- helpers ---------------- */
  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  /* ---------------- nav ---------------- */
  // One warm pill, the same destinations at every width. Links are root-absolute and extensionless
  // because Pages 308s `/x.html` to `/x`: a `.html` href would cost a redirect on every click.
  function mountNav() {
    var root = document.getElementById("nav-root");
    if (!root) return;
    var page = document.body.getAttribute("data-page") || "";
    var links = [
      { k: "tools", t: "All tools", href: "/#tools" },
      { k: "financial", t: "Bank statements", href: "/financial" },
      { k: "support", t: "Support", href: "/support" },
      // The one money word on the site, and it says what it is: an optional coffee, not a plan.
      { k: "donate", t: "Buy me a coffee", href: "/donate" }
    ];
    var linkHtml = links.map(function (l) {
      var cur = l.k === page ? ' aria-current="page"' : "";
      return '<a href="' + l.href + '" class="nav-link" data-nav="' + l.k + '"' + cur + ">" + l.t + "</a>";
    }).join("");
    // The same destinations, at every width. Below lg they live in the drawer behind the menu button
    // instead of disappearing.
    var drawerHtml = links.map(function (l) {
      var cur = l.k === page ? ' aria-current="page"' : "";
      return '<a href="' + l.href + '" class="nav-drawer-link" data-nav="' + l.k + '"' + cur + ">" + l.t + "</a>";
    }).join("");
    root.innerHTML =
      '<a href="#main" class="skip-link">Skip to content</a>' +
      '<header class="fixed top-4 inset-x-0 z-50 px-4 pointer-events-none">' +
        '<nav class="relative pointer-events-auto mx-auto max-w-5xl flex items-center justify-between gap-4 rounded-full border px-5 py-2.5 backdrop-blur-md" ' +
          'style="border-color:var(--line);background:color-mix(in srgb, var(--bg) 92%, transparent);color:var(--ink);box-shadow:0 12px 30px -18px rgba(23,32,42,.45);">' +
          '<a href="/" class="font-display font-semibold tracking-tight text-sm">Prism File Hero</a>' +
          '<div class="hidden lg:flex items-center gap-7 text-xs tracking-wide" style="color:var(--muted);">' + linkHtml + "</div>" +
          '<div class="flex items-center gap-2">' +
            '<button type="button" id="nav-menu-btn" class="nav-menu-btn" aria-expanded="false" aria-controls="nav-drawer" aria-label="Open menu">' +
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>' +
            "</button>" +
          "</div>" +
          '<div id="nav-drawer" class="nav-drawer" hidden>' + drawerHtml + "</div>" +
        "</nav>" +
      "</header>";
    bindNavMenu(root);
  }

  function bindNavMenu(root) {
    var btn = root.querySelector("#nav-menu-btn");
    var drawer = root.querySelector("#nav-drawer");
    if (!btn || !drawer) return;
    function setOpen(open) {
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      if (open) drawer.removeAttribute("hidden"); else drawer.setAttribute("hidden", "");
    }
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(btn.getAttribute("aria-expanded") !== "true");
    });
    document.addEventListener("click", function (e) { if (!root.contains(e.target)) setOpen(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
    window.addEventListener("resize", function () { if (window.innerWidth >= 1024) setOpen(false); });
    drawer.addEventListener("click", function (e) {
      if (e.target && e.target.closest && e.target.closest("a")) setOpen(false);
    });
  }

  /* ---------------- footer ---------------- */
  function mountFooter() {
    var root = document.getElementById("footer-root");
    if (!root) return;
    var link = 'class="transition-colors hover:text-ink" style="color:var(--muted);"';
    root.innerHTML =
      '<footer class="relative" style="background:var(--bg);color:var(--ink);border-top:1px solid var(--line);">' +
        '<div class="mx-auto max-w-6xl px-6 py-14">' +
          '<div class="flex flex-col md:flex-row md:items-start justify-between gap-10">' +
            "<div>" +
              '<p class="font-display font-semibold tracking-tight text-lg">Prism File Hero</p>' +
              '<p class="mt-2 text-sm max-w-xs" style="color:var(--muted);">Free PDF tools that run in your browser. No account, and your files stay on your device.</p>' +
            "</div>" +
            '<div class="grid grid-cols-2 gap-x-16 gap-y-2 text-sm">' +
              '<a href="/#tools" ' + link + ">All tools</a>" +
              '<a href="/financial" ' + link + ">Bank statements</a>" +
              '<a href="/support" ' + link + ">Support</a>" +
              '<a href="/donate" ' + link + ">Buy me a coffee</a>" +
              '<a href="/legal" ' + link + ">Legal</a>" +
            "</div>" +
          "</div>" +
          '<div class="mt-10 border-t pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm" style="border-color:var(--line);color:var(--muted);">' +
            '<p><span id="footer-brand">Prism File Hero</span> &copy; <span id="footer-year"></span>.</p>' +
            '<nav aria-label="Legal" class="flex flex-wrap items-center gap-x-4 gap-y-2">' +
              '<a href="/legal#terms" class="underline-offset-4 hover:text-ink hover:underline transition-colors" style="color:var(--muted);">Terms of Service</a>' +
              '<a href="/legal#privacy" class="underline-offset-4 hover:text-ink hover:underline transition-colors" style="color:var(--muted);">Privacy Policy</a>' +
            "</nav>" +
          "</div>" +
        "</div>" +
      "</footer>";
    // A year is data, not markup: it goes in through textContent so nothing can inject through it.
    var year = root.querySelector("#footer-year");
    if (year) year.textContent = String(new Date().getFullYear());
  }

  /* ---------------- homepage catalogue: every tool, one link each ---------------- */
  // The grid is the product: the homepage has no demo window and no separate tools page to walk through,
  // so this is the only place a visitor sees what exists. It reads PRISM.ALL and nothing else, and every
  // string it renders goes through textContent — the search box is visitor input, and visitor input is
  // never markup.
  var CHAPTERS = ["organize", "convert", "optimize", "security", "ocr"];
  var ICONS = {
    organize: '<path d="M4 6h16M4 12h10M4 18h13"/>',
    convert: '<path d="M4 9h12l-3-3M20 15H8l3 3"/>',
    optimize: '<path d="M12 4v6M9 7l3 3 3-3M12 20v-6M9 17l3-3 3 3"/>',
    security: '<path d="M12 3l7 3v6c0 4-3 6-7 9-4-3-7-5-7-9V6z"/>',
    ocr: '<path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M8 12h8"/>',
    financial: '<path d="M4 20h16M7 20v-6M12 20v-10M17 20v-4"/>',
  };

  function tileNode(tool) {
    var a = document.createElement("a");
    a.className = "home-tile";
    a.setAttribute("data-tile", "");
    a.setAttribute("data-group", tool.group);
    a.href = "/features/" + tool.slug;
    var chip = document.createElement("span");
    chip.className = "home-chip";
    chip.setAttribute("aria-hidden", "true");
    chip.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[tool.group] || ICONS.organize) + "</svg>";
    var name = document.createElement("span");
    name.className = "home-tile-name";
    name.textContent = tool.name;
    var tag = document.createElement("span");
    tag.className = "home-tile-tag";
    tag.textContent = tool.tag;
    a.appendChild(chip); a.appendChild(name); a.appendChild(tag);
    return { node: a, hay: (tool.name + " " + tool.tag).toLowerCase() };
  }

  function chapterNode(group, tools) {
    var section = document.createElement("section");
    section.className = group === "financial" ? "home-band" : "home-chapter";
    section.setAttribute("data-group", group);
    var top = document.createElement("div");
    top.className = "home-chapter-top";
    var h2 = document.createElement("h2");
    h2.textContent = group === "financial" ? "Bank statements and ledgers" : labelOf(group);
    var count = document.createElement("p");
    count.className = "home-count";
    count.textContent = tools.length + (tools.length === 1 ? " tool" : " tools");
    top.appendChild(h2); top.appendChild(count);
    var grid = document.createElement("div");
    grid.className = "home-grid";
    return { section: section, top: top, grid: grid, count: count, heading: h2 };
  }

  function mountHomeCatalogue() {
    var root = document.getElementById("home-catalogue");
    if (!root) return;
    var empty = document.getElementById("home-empty");
    var search = document.getElementById("tool-search");
    var buckets = {};
    ALL.forEach(function (t) { (buckets[t.group] = buckets[t.group] || []).push(t); });
    var order = CHAPTERS.concat(buckets.financial ? ["financial"] : []);
    var tiles = [], chapters = [], counts = [];
    order.forEach(function (group) {
      if (!buckets[group]) return;
      var c = chapterNode(group, buckets[group]);
      buckets[group].forEach(function (t) {
        var entry = tileNode(t);
        tiles.push(entry);
        c.grid.appendChild(entry.node);
      });
      c.section.appendChild(c.top); c.section.appendChild(c.grid);
      root.appendChild(c.section);
      chapters.push(c); counts.push(c.count);
    });

    function apply(raw) {
      var query = (raw || "").trim().toLowerCase();
      var shown = 0;
      tiles.forEach(function (t) {
        t.node.hidden = !!query && t.hay.indexOf(query) < 0;
        if (!t.node.hidden) shown++;
      });
      chapters.forEach(function (c) {
        var live = c.grid.querySelectorAll('[data-tile]:not([hidden])').length;
        c.section.hidden = live === 0;
      });
      counts.forEach(function (count) { count.hidden = !!query; });
      if (empty) {
        empty.hidden = shown !== 0;
        empty.textContent = shown ? "" : "No tool matches \u201c" + (raw || "").trim() + "\u201d.";
      }
    }

    if (search) search.addEventListener("input", function () { apply(search.value); });
  }

  /* ---------------- motion (guarded per element) ---------------- */
  function motion() {
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof gsap === "undefined") return;
    gsap.registerPlugin(ScrollTrigger);

    gsap.utils.toArray(".hero-in").length &&
      gsap.from(".hero-in", { y: 26, opacity: 0, duration: 0.9, stagger: 0.12, ease: "power3.out" });

    gsap.utils.toArray(".rise").forEach(function (node) {
      gsap.from(node, { y: 36, opacity: 0, duration: 0.8, ease: "power3.out",
        scrollTrigger: { trigger: node, start: "top 92%" } });
    });

    if (document.getElementById("band-img")) {
      gsap.fromTo("#band-img", { scale: 0.9, opacity: 0.45 },
        { scale: 1, opacity: 0.9, ease: "none",
          scrollTrigger: { trigger: "#band", start: "top bottom", end: "center center", scrub: true } });
    }

    gsap.utils.toArray(".tool-group").forEach(function (node) {
      gsap.from(node, { y: 30, opacity: 0, duration: 0.6, ease: "power3.out",
        scrollTrigger: { trigger: node, start: "top 92%" } });
    });

    var guard = document.querySelector(".guard-cards");
    if (guard) {
      gsap.from(guard.children, { y: 42, opacity: 0, duration: 0.7, stagger: 0.09, ease: "power3.out",
        scrollTrigger: { trigger: guard, start: "top 84%" } });
      var v = document.getElementById("variance");
      if (v) {
        var state = { val: 12480.14 };
        gsap.to(state, {
          val: 0, duration: 1.6, ease: "power2.inOut",
          scrollTrigger: { trigger: v, start: "top 90%" },
          onUpdate: function () {
            v.textContent = state.val.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
          },
          onComplete: function () { v.textContent = "0,00"; },
        });
      }
    }

    var p = document.getElementById("scrub");
    if (p) {
      var nodes = Array.prototype.slice.call(p.childNodes), words = [];
      nodes.forEach(function (n) {
        if (n.nodeType === 3 && n.textContent.trim()) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (part) {
            if (part.trim()) { var s = document.createElement("span"); s.textContent = part; frag.appendChild(s); words.push(s); }
            else if (part) { frag.appendChild(document.createTextNode(part)); }
          });
          p.replaceChild(frag, n);
        } else if (n.nodeType === 1 && !n.getAttribute("role")) { words.push(n); }
      });
      gsap.set(words, { opacity: 0.14 });
      gsap.to(words, { opacity: 1, stagger: 0.06, ease: "none",
        scrollTrigger: { trigger: p, start: "top 78%", end: "bottom 55%", scrub: true } });
    }

    if (document.getElementById("pipe") && document.getElementById("pipe-left")) {
      var mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", function () {
        ScrollTrigger.create({ trigger: "#pipe", start: "top top", end: "bottom bottom", pin: "#pipe-left", pinSpacing: false });
      });
    }
  }

  /* ---------------- boot ---------------- */
  function boot() {
    mountNav(); mountFooter(); mountHomeCatalogue(); motion();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
