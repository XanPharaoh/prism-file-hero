/* Prism File Hero: shared shell: nav/footer, tool grid, filters, motion.
   Each page sets <body data-page="home|tools|financial|support"> and provides mount points. */
(function () {
  "use strict";

  // Prefix for pages served from a subfolder (feature pages set data-base="../").
  var BASE = (typeof document !== "undefined" && document.body.getAttribute("data-base")) || "";

  /* ---------------- data ---------------- */
  // The catalogue lives in features.data.js and nowhere else. This page cannot advertise a tool the
  // data does not list, because there is no second list to drift out of sync with it.
  var ALL = (typeof window !== "undefined" && window.PRISM && window.PRISM.ALL) || [];
  var GROUP_LABEL = { organize: "Organize", convert: "Convert", optimize: "Optimize", security: "Security", ocr: "Scan to text" };

  /* ---------------- anonymous product telemetry ---------------- */
  // First-party only: counters for which tools are opened/run and coarse failure categories. No file names,
  // document contents, account identifiers or cookies. Global Privacy Control / Do Not Track disables it.
  var TELEMETRY_HOSTS = { "prismfilehero.com": true, "www.prismfilehero.com": true };
  var CONSENT_KEY = "prism-consent-v1";
  var VISITOR_KEY = "prism-visitor-v1";
  var jsErrorReported = false;

  function storedConsent() {
    try { return localStorage.getItem(CONSENT_KEY) || ""; } catch (e) { return ""; }
  }

  function telemetryPage() {
    var page = (typeof document !== "undefined" && document.body && document.body.getAttribute("data-page")) || "other";
    return ({ home: "home", financial: "financial", donate: "donate", support: "support", legal: "legal", tools: "tools" })[page] || "other";
  }

  function telemetryTool() {
    var mount = typeof document !== "undefined" && document.querySelector("[data-tool]");
    return mount ? mount.getAttribute("data-tool") || "" : "";
  }

  function telemetryJsKind(name) {
    var n = String(name || "");
    if (n === "TypeError") return "type_error";
    if (n === "ReferenceError") return "reference_error";
    if (n === "RangeError") return "range_error";
    if (n === "SyntaxError") return "syntax_error";
    return n ? "unhandled" : "unknown";
  }

  function telemetryAllowed() {
    try {
      if (typeof window === "undefined" || typeof navigator === "undefined" || typeof fetch !== "function") return false;
      if (window.location.protocol !== "https:" || !TELEMETRY_HOSTS[window.location.hostname]) return false;
      if (storedConsent() !== "analytics") return false;
      if (/jsdom/i.test(navigator.userAgent || "")) return false;
      if (navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" || navigator.doNotTrack === "yes") return false;
      return true;
    } catch (e) { return false; }
  }

  function telemetryVisitor() {
    try {
      var key = VISITOR_KEY;
      var id = localStorage.getItem(key);
      if (!/^[A-Za-z0-9_-]{16,64}$/.test(id || "")) {
        id = (window.crypto && typeof window.crypto.randomUUID === "function")
          ? window.crypto.randomUUID()
          : "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 14);
        localStorage.setItem(key, id);
      }
      return id;
    } catch (e) { return ""; }
  }

  function sendTelemetry(event, detail) {
    try {
      if (!telemetryAllowed()) return;
      var worker = (typeof window !== "undefined" && window.PRISM && window.PRISM.WORKER) || "";
      if (!/^https:\/\//.test(worker)) return;
      var payload = { event: event };
      var visitor = telemetryVisitor();
      if (visitor) payload.visitor = visitor;
      if (detail && detail.tool) payload.tool = String(detail.tool).slice(0, 64);
      if (detail && detail.page) payload.page = detail.page;
      if (detail && detail.kind) payload.kind = detail.kind;
      if (detail && typeof detail.durationMs === "number" && isFinite(detail.durationMs)) {
        payload.durationMs = Math.max(0, Math.min(600000, Math.round(detail.durationMs)));
      }
      fetch(worker + "/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        mode: "cors",
        credentials: "omit",
        keepalive: true,
        referrerPolicy: "no-referrer"
      }).catch(function () {});
    } catch (e) {}
  }

  function reportJsError(name) {
    if (jsErrorReported) return;
    jsErrorReported = true;
    sendTelemetry("js_error", { page: telemetryPage(), tool: telemetryTool(), kind: telemetryJsKind(name) });
  }

  if (typeof window !== "undefined") {
    window.PRISM_METRICS = { track: sendTelemetry, page: telemetryPage };
    window.addEventListener("error", function (event) {
      reportJsError(event && event.error && event.error.name);
    });
    window.addEventListener("unhandledrejection", function (event) {
      reportJsError(event && event.reason && event.reason.name);
    });
  }

  /* ---------------- helpers ---------------- */
  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  /* ---------------- nav ---------------- */
  // The same three destinations at every width. Links are root-absolute and extensionless because
  // Pages 308s /x.html to /x: a .html href would cost a redirect on every click.
  function mountNav() {
    var root = document.getElementById("nav-root");
    if (!root) return;
    var links = [
      { k: "financial", t: "Accounting tools", href: "/financial" },
      { k: "tools", t: "All tools", href: "/#tools" },
      { k: "donate", t: "Donate", href: "/donate" }
    ];
    var page = document.body.getAttribute("data-page") || "";
    var mount = document.querySelector("[data-tool]");
    var slug = mount ? mount.getAttribute("data-tool") : "";
    // "All tools" is not a page a visitor is on: it is the catalogue anchor. The accounting section
    // (its landing page and its financial tools) and /donate mark themselves.
    function current(k) { return k === "tools" ? false : (k === page || k === slug); }
    function hrefOf(l) { return l.href.indexOf("/") === 0 ? l.href : BASE + l.href; }
    var linkHtml = links.map(function (l) {
      return '<a href="' + hrefOf(l) + '" class="nav-link" data-nav="' + l.k + '"' + (current(l.k) ? ' aria-current="page"' : "") + '>' + l.t + "</a>";
    }).join("");
    var drawerHtml = links.map(function (l) {
      return '<a href="' + hrefOf(l) + '" class="nav-drawer-link" data-nav="' + l.k + '"' + (current(l.k) ? ' aria-current="page"' : "") + '>' + l.t + "</a>";
    }).join("");
    root.innerHTML =
      '<a href="#main" class="skip-link">Skip to content</a>' +
      '<header class="fixed top-4 inset-x-0 z-50 px-4 pointer-events-none">' +
        '<nav class="nav-pill relative pointer-events-auto mx-auto max-w-5xl flex items-center justify-between gap-4 rounded-full border px-5 py-2.5 backdrop-blur-md">' +
          '<a href="/" class="flex items-center gap-2 font-display font-semibold tracking-tight text-sm">' +
            '<img class="logo-img" src="' + BASE + 'assets/img/brand/logo.png" width="32" height="32" alt="">' +
            "<span>Prism File Hero</span></a>" +
          '<div class="hidden lg:flex items-center gap-7 text-[15px]">' + linkHtml + "</div>" +
          '<div class="flex items-center gap-2">' +
            '<button type="button" id="theme-toggle" class="theme-toggle" aria-label="Switch to dark theme" title="Toggle light or dark theme">' +
              '<svg class="theme-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>' +
              '<svg class="theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>' +
            "</button>" +
            '<button type="button" id="nav-menu-btn" class="nav-menu-btn" aria-expanded="false" aria-controls="nav-drawer" aria-label="Open menu">' +
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>' +
            "</button>" +
          "</div>" +
          '<div id="nav-drawer" class="nav-drawer" hidden>' + drawerHtml + "</div>" +
        "</nav>" +
      "</header>";
    bindNavMenu(root);
    bindThemeToggle(root);
  }

  function storedTheme() {
    try {
      var t = localStorage.getItem("theme");
      return t === "light" || t === "dark" ? t : "";
    } catch (e) { return ""; }
  }

  function systemDark() {
    if (typeof document === "undefined" || !document.documentElement) return false;
    var de = document.documentElement;
    if (de.getAttribute("data-darkreader-scheme") === "dark") return true;
    return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function effectiveTheme() {
    return storedTheme() || (systemDark() ? "dark" : "light");
  }

  function applyStoredTheme() {
    var t = storedTheme();
    if (t) document.documentElement.setAttribute("data-theme", t);
  }

  function syncThemeButton(root) {
    if (!root || typeof root.querySelector !== "function") return;
    var btn = root.querySelector("#theme-toggle");
    if (!btn) return;
    var dark = effectiveTheme() === "dark";
    btn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    btn.setAttribute("aria-pressed", dark ? "true" : "false");
    var sun = btn.querySelector(".theme-sun");
    var moon = btn.querySelector(".theme-moon");
    if (sun) {
      if (dark) sun.removeAttribute("hidden"); else sun.setAttribute("hidden", "");
    }
    if (moon) {
      if (dark) moon.setAttribute("hidden", ""); else moon.removeAttribute("hidden");
    }
  }

  function starPolygon(cx, cy, radius, vw, vh, ratio) {
    var pts = [];
    for (var i = 0; i < 5; i++) {
      var outer = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      pts.push(((cx + radius * Math.cos(outer)) / vw) * 100 + "% " + ((cy + radius * Math.sin(outer)) / vh) * 100 + "%");
      var inner = outer + Math.PI / 5;
      pts.push(((cx + radius * ratio * Math.cos(inner)) / vw) * 100 + "% " + ((cy + radius * ratio * Math.sin(inner)) / vh) * 100 + "%");
    }
    return "polygon(" + pts.join(", ") + ")";
  }

  function starPaths(cx, cy, maxRadius, vw, vh) {
    var R = maxRadius * Math.SQRT2 * 1.03;
    var startR = Math.max(2, R * 0.025);
    return [starPolygon(cx, cy, startR, vw, vh, 0.42), starPolygon(cx, cy, R, vw, vh, 0.42)];
  }

  function toggleTheme(root, btn) {
    var de = document.documentElement;
    if (de.getAttribute("data-theme-vt") === "active") return;
    var next = effectiveTheme() === "dark" ? "light" : "dark";
    var apply = function () {
      de.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) {}
      syncThemeButton(root);
    };
    var reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof document.startViewTransition !== "function" || reduce) {
      apply();
      return;
    }
    var rect = btn.getBoundingClientRect();
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var maxRadius = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy));
    var paths = starPaths(cx, cy, maxRadius, vw, vh);
    var duration = 400;
    var cleanup = function () {
      de.removeAttribute("data-theme-vt");
      de.style.removeProperty("--theme-vt-duration");
      de.style.removeProperty("--theme-vt-clip-from");
    };
    de.setAttribute("data-theme-vt", "active");
    de.style.setProperty("--theme-vt-duration", duration + "ms");
    de.style.setProperty("--theme-vt-clip-from", paths[0]);
    try {
      var transition = document.startViewTransition(apply);
      if (transition && transition.ready && typeof transition.ready.then === "function") {
        transition.ready.then(function () {
          de.animate(
            { clipPath: paths },
            { duration: duration, easing: "linear", fill: "forwards", pseudoElement: "::view-transition-new(root)" }
          );
        }).catch(function () {});
      }
      if (transition && transition.finished && typeof transition.finished.finally === "function") {
        transition.finished.finally(cleanup).catch(function () {});
      } else {
        cleanup();
      }
    } catch (e) {
      cleanup();
      apply();
    }
  }

  function bindThemeToggle(root) {
    applyStoredTheme();
    var btn = root.querySelector("#theme-toggle");
    if (!btn) return;
    syncThemeButton(root);
    btn.addEventListener("click", function () { toggleTheme(root, btn); });
    if (typeof window.matchMedia === "function") {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      if (mq && typeof mq.addEventListener === "function") mq.addEventListener("change", function () { syncThemeButton(root); });
    }
    if (typeof MutationObserver === "function") {
      new MutationObserver(function () { syncThemeButton(root); }).observe(document.documentElement, {
        attributes: true, attributeFilter: ["data-darkreader-scheme", "data-theme"]
      });
    }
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
        '<div class="mx-auto max-w-6xl px-6 py-12">' +
          '<div class="flex flex-col md:flex-row md:items-start justify-between gap-10">' +
            "<div>" +
              '<p class="font-display font-semibold tracking-tight text-lg">Prism File Hero</p>' +
              '<p class="mt-2 text-sm" style="color:var(--muted);">Free online PDF tools.</p>' +
            "</div>" +
            '<nav class="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm" aria-label="Footer">' +
              '<a href="/#tools" ' + link + ">All tools</a>" +
              '<a href="/financial" ' + link + ">Accounting tools</a>" +
              '<a href="/donate" ' + link + ">Donate</a>" +
              '<a href="/support" ' + link + ">Contact</a>" +
              '<a href="/legal#privacy" ' + link + ">Privacy</a>" +
              '<a href="/legal#terms" ' + link + ">Terms</a>" +
              '<button type="button" class="footer-cookie" data-cookie-settings="true">Cookie settings</button>' +
            "</nav>" +
          "</div>" +
        "</div>" +
      "</footer>";
    var settings = root.querySelector("[data-cookie-settings]");
    if (settings) settings.addEventListener("click", function () { showCookieBanner(); });
  }

  /* ---------------- homepage: heading, filter pills, one flat grid ---------------- */
  // One tile per tool, in catalogue order, with its own icon tinted by its group.
  var ICONS = {
    "merge-pdf": '<path d="M4 7h7v10H4z"/><path d="M13 7h7v10h-7z"/><path d="M11 12h2"/>',
    "split-pdf": '<path d="M4 6h6v12H4z"/><path d="M14 6h6v12h-6z"/><path d="M11 4v16"/>',
    "compress-pdf": '<path d="M12 3v8"/><path d="M8 7l4 4 4-4"/><path d="M4 14v6h16v-6"/>',
    "pdf-to-word": '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h6"/><path d="M9 16h4"/>',
    "pdf-to-excel": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 11h8"/><path d="M8 15h8"/><path d="M12 9v10"/>',
    "pdf-to-jpg": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 16l3-4 2 2 2-3 3 5z"/>',
    "jpg-to-pdf": '<path d="M4 5h11v9H4z"/><path d="M20 10v9H9"/><path d="M6 12l2-2 2 2 2-3 3 4"/>',
    "rotate-pdf": '<path d="M4 10a8 8 0 0 1 13-6"/><path d="M17 2v6h-6"/><path d="M20 14a8 8 0 0 1-13 6"/><path d="M7 22v-6h6"/>',
    "protect-pdf": '<path d="M6 3h9l4 4v14H6z"/><path d="M9 13h6v5H9z"/><path d="M10 13v-2a2 2 0 0 1 4 0v2"/>',
    "unlock-pdf": '<path d="M6 3h9l4 4v14H6z"/><path d="M9 13h6v5H9z"/><path d="M10 13v-2a2 2 0 0 1 4 0"/>',
    "watermark": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 14l3-6 3 6"/><path d="M9 12h4"/><path d="M8 18h8"/>',
    "add-page-numbers": '<path d="M6 3h9l4 4v14H6z"/><path d="M11 10h2v7"/>',
    "delete-pages": '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h6"/><path d="M9 15h4"/><path d="M4 4l2 2"/>',
    "extract-pages": '<path d="M6 3h6v7H6z"/><path d="M12 12h6v9h-6z"/><path d="M15 3v5h5"/>',
    "reorder-pages": '<path d="M5 4h6v6H5z"/><path d="M13 4h6v6h-6z"/><path d="M5 14h6v6H5z"/><path d="M13 14h6v6h-6z"/><path d="M2 7h2"/><path d="M2 17h2"/>',
    "ocr-to-searchable-pdf": '<path d="M4 8V4h4"/><path d="M20 8V4h-4"/><path d="M4 16v4h4"/><path d="M20 16v4h-4"/><path d="M8 12h8"/>',
    "redact-pdf": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 11h8"/><path d="M8 15h5"/><path d="M8 19h8"/>',
    "crop-and-resize": '<path d="M6 2v16h16"/><path d="M2 6h16v16"/>',
    "add-stamp-badge": '<path d="M12 3l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z"/><path d="M6 20h12"/>',
    "header-and-footer": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 6h6"/><path d="M8 18h6"/><path d="M8 12h4"/>',
    "multi-page-layout": '<path d="M4 4h16v16H4z"/><path d="M4 12h16"/><path d="M12 4v16"/>',
    "repair-pdf": '<path d="M6 3h9l4 4v14H6z"/><path d="M9 13l2-2 2 2 2-3 2 3"/><path d="M9 17h6"/>',
    "remove-blank-pages": '<path d="M6 3h9l4 4v14H6z"/><path d="M4 20L20 4"/><path d="M9 12h4"/>',
    "auto-rotate-pages": '<path d="M6 3h9l4 4v14H6z"/><path d="M9 14a3 3 0 1 1 3 3"/><path d="M12 17v-4"/>',
    "extract-images": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 16l3-4 2 2 2-3 3 5z"/><circle cx="10" cy="10" r="1"/>',
    "pdf-to-plain-text": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 11h8"/><path d="M8 14h8"/><path d="M8 17h5"/>',
    "ocr-to-markdown": '<path d="M4 8V4h4"/><path d="M20 8V4h-4"/><path d="M4 16v4h4"/><path d="M20 16v4h-4"/><path d="M8 10l2 6 2-6 2 6 2-6"/>',
    "edit-metadata": '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h6"/><path d="M9 16h3"/><path d="M4 20l4-4"/>',
    "flatten-pdf": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 12h8"/><path d="M12 8v8"/>',
    "sanitize-pdf": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 12h8"/><path d="M4 4l16 16"/>',
    "invert-colors": '<path d="M12 3a9 9 0 1 0 0 18z"/><path d="M12 3a9 9 0 1 1 0 18"/>',
    "scanner-paper-look": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 7h6"/><path d="M8 11h8"/><path d="M8 15h5"/><path d="M8 19h7"/>',
    "pdf-to-markdown": '<path d="M6 3h9l4 4v14H6z"/><path d="M8 16V10l2 2 2-2 2 2 2-2v6"/>',
    "bank-statement-to-xlsx": '<path d="M4 20h16"/><path d="M7 20v-6"/><path d="M12 20v-10"/><path d="M17 20v-4"/>',
    "ledger-guard": '<path d="M4 20h16"/><path d="M6 16l4-6 3 4 4-8"/><path d="M18 6h2"/>',
    "portfolio-statements": '<path d="M4 20h16"/><path d="M6 17l4-5 3 2 5-8"/><path d="M18 6v4h4"/>'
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
    chip.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[tool.slug] || ICONS["merge-pdf"]) + "</svg>";
    var name = document.createElement("span");
    name.className = "home-tile-name";
    name.textContent = tool.name;
    var tag = document.createElement("span");
    tag.className = "home-tile-tag";
    tag.textContent = tool.tag;
    a.appendChild(chip); a.appendChild(name); a.appendChild(tag);
    return { node: a, group: tool.group };
  }

  function mountHomeCatalogue() {
    var root = document.getElementById("home-catalogue");
    if (!root) return;
    // The brief's order is the catalogue's order: 33 tiles on the homepage, the financial tools last
    // and out of the filter pills.
    var shown = ALL.filter(function (t) { return t.group !== "financial"; });
    var pills = ["All", "Organize", "Convert", "Optimize", "Security", "Scan to text"];
    var bar = document.createElement("div");
    bar.className = "home-pills";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Filter tools");
    pills.forEach(function (p, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "home-pill" + (i === 0 ? " is-on" : "");
      b.textContent = p;
      b.setAttribute("data-pill", p);
      bar.appendChild(b);
    });
    root.appendChild(bar);

    var grid = document.createElement("div");
    grid.className = "home-grid";
    root.appendChild(grid);

    var tiles = shown.map(function (t) {
      var entry = tileNode(t);
      grid.appendChild(entry.node);
      return entry;
    });

    bar.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-pill]") : null;
      if (!b) return;
      var pick = b.getAttribute("data-pill");
      Array.prototype.forEach.call(bar.children, function (c) {
        c.classList.toggle("is-on", c === b);
      });
      tiles.forEach(function (t) {
        t.node.hidden = pick !== "All" && GROUP_LABEL[t.group] !== pick;
      });
    });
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
        { scale: 0.9, opacity: 0.9, ease: "none",
          scrollTrigger: { trigger: "#band", start: "top bottom", end: "center center", scrub: true } });
    }

    gsap.utils.toArray(".tool-group").forEach(function (node) {
      gsap.from(node, { y: 30, opacity: 0, duration: 0.6, ease: "power3.out",
        scrollTrigger: { trigger: node, start: "top 92%" } });
    });
  }

  /* ---------------- cookie / analytics consent ---------------- */
  function setConsent(value) {
    var previous = storedConsent();
    try {
      localStorage.setItem(CONSENT_KEY, value);
      if (value !== "analytics") localStorage.removeItem(VISITOR_KEY);
    } catch (e) {}
    var banner = document.getElementById("cookie-banner");
    if (banner) banner.setAttribute("hidden", "");
    if (value === "analytics" && previous !== "analytics") {
      var tool = telemetryTool();
      sendTelemetry(tool ? "tool_open" : "page_view", tool ? { tool: tool, page: telemetryPage() } : { page: telemetryPage() });
    }
  }

  function showCookieBanner() {
    var banner = document.getElementById("cookie-banner");
    if (banner) banner.removeAttribute("hidden");
  }

  function mountCookieBanner() {
    if (typeof document === "undefined" || !document.body) return;
    var existing = document.getElementById("cookie-banner");
    if (existing) {
      if (!storedConsent()) existing.removeAttribute("hidden");
      return;
    }
    var banner = el(
      '<div id="cookie-banner" class="cookie-banner" role="dialog" aria-label="Cookie and privacy choices" hidden>' +
        '<div class="cookie-banner-copy">' +
          '<p class="cookie-banner-title">Cookies and privacy</p>' +
          '<p>No advertising cookies. With your choice, we keep a random visitor ID in this browser and send anonymous tool and error counts to improve Prism File Hero. Necessary storage keeps your theme and this choice.</p>' +
          '<a href="/legal#cookies">Cookie policy</a>' +
        '</div>' +
        '<div class="cookie-banner-actions">' +
          '<button type="button" class="cookie-btn cookie-btn-quiet" data-consent="necessary">Necessary only</button>' +
          '<button type="button" class="cookie-btn cookie-btn-primary" data-consent="analytics">Accept analytics</button>' +
        '</div>' +
      '</div>'
    );
    document.body.appendChild(banner);
    var buttons = banner.querySelectorAll("[data-consent]");
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].addEventListener("click", function () { setConsent(this.getAttribute("data-consent")); });
    }
    if (!storedConsent()) banner.removeAttribute("hidden");
    window.PRISM_COOKIE_SETTINGS = { show: showCookieBanner };
  }

  /* ---------------- boot ---------------- */
  function boot() {
    mountNav(); mountFooter(); mountHomeCatalogue(); motion(); mountCookieBanner();
    if (!document.querySelector("[data-tool]")) sendTelemetry("page_view", { page: telemetryPage() });
  }
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator && typeof window !== "undefined") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {});
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
