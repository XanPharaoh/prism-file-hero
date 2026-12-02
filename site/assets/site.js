/* Prism File Hero: shared shell: nav/footer, tool data, ticker, filters, billing, motion.
   Each page sets <body data-page="home|tools|financial|pricing"> and provides mount points. */
(function () {
  "use strict";

  // Prefix for pages served from a subfolder (feature pages set data-base="../").
  var BASE = (typeof document !== "undefined" && document.body.getAttribute("data-base")) || "";
  var FEATURE = {}; // name -> slug, filled from window.PRISM at boot

  /* ---------------- data ---------------- */
  var TOOLS = [
    // Organize (11)
    { n: "Merge PDF", d: "Combine multiple PDFs into one document.", c: "Organize" },
    { n: "Split PDF", d: "Extract pages into separate files, zipped.", c: "Organize" },
    { n: "Rotate PDF", d: "Fix orientation: 90°, 180° or 270°.", c: "Organize" },
    { n: "Auto-Rotate Pages", d: "Standardise mixed landscape and portrait.", c: "Organize" },
    { n: "Delete Pages", d: "Remove unwanted pages or ranges.", c: "Organize" },
    { n: "Extract Pages", d: "Pull specific pages into a new PDF.", c: "Organize" },
    { n: "Reorder Pages", d: "Rearrange the page sequence.", c: "Organize" },
    { n: "Add Page Numbers", d: "Dynamic numbering with format and position.", c: "Organize" },
    { n: "Header & Footer", d: "Stamp counts, dates and titles on every page.", c: "Organize" },
    { n: "Multi-Page Layout (N-Up)", d: "Fit 2, 4 or 9 pages onto one sheet.", c: "Organize" },
    { n: "Add Stamp Badge", d: "Rubber APPROVED, CONFIDENTIAL, RECEIVED.", c: "Organize" },
    // Convert (7)
    { n: "Bank Statement Extraction", d: "Reconciled statement extraction to XLSX and CSV.", c: "Convert" },
    { n: "PDF to Markdown", d: "AI reconstruction with formatting kept.", c: "Convert" },
    { n: "PDF to Word (DOCX)", d: "Editable Microsoft Word output.", c: "Convert" },
    { n: "PDF to Plain Text", d: "Pure readable text, instantly.", c: "Convert" },
    { n: "PDF to JPG", d: "One high-quality image per page.", c: "Convert" },
    { n: "JPG to PDF", d: "Combine images into a single document.", c: "Convert" },
    { n: "Extract Images", d: "Pull every embedded graphic into a ZIP.", c: "Convert" },
    // Optimize (6)
    { n: "Compress PDF", d: "Shrink embedded images, keep page size.", c: "Optimize" },
    { n: "Repair PDF", d: "Recover corrupted, unreadable streams.", c: "Optimize" },
    { n: "Crop & Resize", d: "Trim margins or fit A4, Letter, Legal.", c: "Optimize" },
    { n: "Remove Blank Pages", d: "Detect and drop empty pages.", c: "Optimize" },
    { n: "Scanner / Paper Look", d: "Grain, toner contrast, deskew.", c: "Optimize" },
    { n: "Invert Colors", d: "Dark-mode reading, less eye strain.", c: "Optimize" },
    // Security (7)
    { n: "Protect PDF", d: "Encrypt the file with a password.", c: "Security" },
    { n: "Unlock PDF", d: "Remove password and editing locks.", c: "Security" },
    { n: "Redact PDF", d: "Detect and permanently remove PII.", c: "Security" },
    { n: "Watermark", d: "Tile or stamp text and image marks.", c: "Security" },
    { n: "Edit Metadata", d: "Rewrite or strip author, title, producer.", c: "Security" },
    { n: "Flatten PDF", d: "Lock form fields into static pages.", c: "Security" },
    { n: "Sanitize PDF", d: "Strip JavaScript, triggers, attachments.", c: "Security" },
    // AI Labs (6)
    { n: "OCR to Searchable PDF", d: "Turn scans into searchable pages.", c: "AI Labs" },
    { n: "OCR to Markdown", d: "Structured text from scanned documents.", c: "AI Labs" },
    { n: "Compare PDF", d: "Version diff between two documents.", c: "AI Labs" },
    { n: "Grammar & Spell Check", d: "AI grammar, spelling and style pass.", c: "AI Labs" },
    { n: "PDF Q&A Assistant", d: "Source-grounded answers about a file.", c: "AI Labs" },
    { n: "PDF Summary", d: "Executive summaries and action items.", c: "AI Labs" }
  ];

  var FINANCIAL = [
    { n: "Bank Statement to XLSX", d: "Fourteen profiles, one canonical schema." },
    { n: "VAT-Ready Workbooks", d: "Nine-column SARS categories, EN & Afrikaans." },
    { n: "Ledger Guard", d: "Five deterministic checks before export." },
    { n: "Per-Client Rules Engine", d: "Passive learning with hard isolation." },
    { n: "Industry Templates", d: "Bootstrap rules from real client books." },
    { n: "Portfolio Statements", d: "Unit trusts and holdings reconciled." }
  ];

  var TICKER = [
    "Merge", "Split", "Compress", "Repair", "Redact PII", "OCR", "Watermark",
    "Bank Statement Extraction", "PDF to Word", "Flatten", "Sanitize", "Compare versions",
    "Ask your PDF", "Summarise", "Auto-rotate", "N-up layout", "Unlock", "Encrypt",
    "Bank statements", "VAT workbooks", "Reconcile balances", "Portfolio units",
    "Scan on your phone", "Offline desktop"
  ];

  /* ---------------- helpers ---------------- */
  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  /* ---------------- nav ---------------- */
  var NAV_AUTH_CLASS = "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-white/10";
  var NAV_AUTH_STYLE = "border-color:var(--nav-line);color:var(--nav-ink);";
  function navAuthHtml(signedIn) {
    return '<a href="' + BASE + 'account.html" class="' + NAV_AUTH_CLASS + '" style="' + NAV_AUTH_STYLE + '">' + (signedIn ? "Account" : "Sign in") + "</a>";
  }
  // What a signed-in visitor recognises as themselves: the username chosen at sign-up, then the
  // address they signed up with. First and last name are deliberately not consulted.
  function navAuthLabel(clerk) {
    var u = (clerk && clerk.user) || {};
    var username = String(u.username || "").trim();
    if (username) return { text: "@" + username, generic: false };
    var email = "";
    try { email = String((u.primaryEmailAddress && u.primaryEmailAddress.emailAddress) || "").trim(); } catch (e) { email = ""; }
    if (email) return { text: email, generic: false };
    return { text: "Account", generic: true };
  }
  function syncNavAuth(clerk) {
    var slot = document.getElementById("nav-auth");
    if (!slot) return;
    if (!(clerk && clerk.isSignedIn)) { slot.innerHTML = navAuthHtml(false); return; }
    var label = navAuthLabel(clerk);
    var a = document.createElement("a");
    a.setAttribute("href", BASE + "account.html");
    a.setAttribute("class", NAV_AUTH_CLASS + (label.generic ? "" : " nav-auth-user"));
    a.setAttribute("style", NAV_AUTH_STYLE);
    // A name is typed by the visitor, so it is set as text and never interpolated into markup.
    a.textContent = label.text;
    if (!label.generic) a.setAttribute("aria-label", "Account, signed in as " + label.text);
    slot.replaceChildren(a);
  }
  function mountNavAuth() {
    if (!(window.PRFAuth && window.PRFAuth.enabled)) return;
    function start() {
      window.PRFAuth.onChange(syncNavAuth);
      window.PRFAuth.ensure().then(syncNavAuth).catch(function () { /* keep the signed-out link */ });
    }
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
  }
  function mountNav() {
    var root = document.getElementById("nav-root");
    if (!root) return;
    var page = document.body.getAttribute("data-page") || "";
    var links = [
      { k: "tools", t: "Tools", href: BASE + "tools.html" },
      { k: "financial", t: "Financial Engine", href: BASE + "financial.html" },
      { k: "pricing", t: "Pricing", href: BASE + "pricing.html" }
    ];
    var linkHtml = links.map(function (l) {
      var cur = l.k === page ? ' aria-current="page"' : "";
      return '<a href="' + l.href + '" class="nav-link" data-nav="' + l.k + '"' + cur + ">" + l.t + "</a>";
    }).join("");
    // The same destinations, at every width. Below lg they live in the drawer behind the menu
    // button instead of disappearing; the account action is never hidden either.
    var drawerHtml = links.map(function (l) {
      var cur = l.k === page ? ' aria-current="page"' : "";
      return '<a href="' + l.href + '" class="nav-drawer-link" data-nav="' + l.k + '"' + cur + ">" + l.t + "</a>";
    }).join("");
    root.innerHTML =
      '<a href="#main" class="skip-link">Skip to content</a>' +
      '<header class="fixed top-4 inset-x-0 z-50 px-4 pointer-events-none">' +
        '<nav class="relative pointer-events-auto mx-auto max-w-5xl flex items-center justify-between gap-4 rounded-full border px-5 py-2.5 backdrop-blur-md shadow-lg shadow-black/20" ' +
          'style="border-color:var(--nav-line);background:var(--nav-bg);color:var(--nav-ink);">' +
          '<a href="' + BASE + 'index.html" class="font-display font-semibold tracking-tight text-sm">Prism File Hero</a>' +
          '<div class="hidden lg:flex items-center gap-7 text-xs tracking-wide" style="color:var(--nav-muted);">' + linkHtml + "</div>" +
          '<div class="flex items-center gap-2">' +
            '<span id="nav-auth" class="inline-block">' + navAuthHtml(false) + "</span>" +
            '<button type="button" id="nav-menu-btn" class="nav-menu-btn" aria-expanded="false" aria-controls="nav-drawer" aria-label="Open menu">' +
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>' +
            "</button>" +
          "</div>" +
          '<div id="nav-drawer" class="nav-drawer" hidden>' + drawerHtml + "</div>" +
        "</nav>" +
      "</header>";
    bindNavMenu(root);
    mountNavAuth();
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
    root.innerHTML =
      '<footer class="relative isolate overflow-hidden" style="background:var(--slab);color:var(--slab-ink);">' +
        '<div class="mx-auto max-w-6xl px-6 py-16">' +
          '<div class="flex flex-col md:flex-row md:items-start justify-between gap-10">' +
            "<div>" +
              '<p class="font-display font-semibold tracking-tight text-lg">Prism File Hero</p>' +
              '<p class="mt-2 text-sm max-w-xs" style="color:var(--slab-muted);">The complete document management tool.</p>' +
            "</div>" +
            '<div class="grid grid-cols-2 gap-x-16 gap-y-2 text-sm" style="color:var(--slab-muted);">' +
              '<a href="' + BASE + 'tools.html" class="hover:text-white transition-colors">Tools</a>' +
              '<a href="' + BASE + 'financial.html" class="hover:text-white transition-colors">Financial Engine</a>' +
              '<a href="' + BASE + 'pricing.html" class="hover:text-white transition-colors">Pricing</a>' +
              '<a href="' + BASE + 'pricing.html#faq" class="hover:text-white transition-colors">FAQ</a>' +
              '<a href="' + BASE + 'support.html" class="hover:text-white transition-colors">Support</a>' +
            "</div>" +
          "</div>" +
          '<div class="mt-12 border-t pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm" style="border-color:var(--slab-line);color:var(--slab-muted);">' +
            "<p>&copy; " + new Date().getFullYear() + " Prism File Hero.</p>" +
            '<nav aria-label="Legal" class="flex flex-wrap items-center gap-x-4 gap-y-2">' +
              '<a href="' + BASE + 'legal.html#terms" class="underline-offset-4 hover:text-white hover:underline transition-colors">Terms of Service</a>' +
              '<a href="' + BASE + 'legal.html#privacy" class="underline-offset-4 hover:text-white hover:underline transition-colors">Privacy Policy</a>' +
            "</nav>" +
          "</div>" +
        "</div>" +
      "</footer>";
  }

  /* ---------------- ticker ---------------- */
  function mountTicker() {
    var track = document.querySelector("[data-ticker]");
    if (!track) return;
    var set = TICKER.map(function (w) {
      return '<span class="whitespace-nowrap">' + w + "</span><span class=\"text-accent\">&middot;</span>";
    }).join("");
    track.innerHTML = set + set; // two identical halves for a seamless -50% loop
  }

  /* ---------------- tool grid: five category chapters, gapless 6-col rows ---------------- */
  var FEATURED = { Organize: "Merge PDF", Convert: "Bank Statement Extraction", Optimize: "Compress PDF", Security: "Redact PDF", "AI Labs": "PDF Q&A Assistant" };

  function mountTools() {
    var root = document.getElementById("tool-groups");
    if (!root) return;
    var cats = [];
    TOOLS.forEach(function (t) { if (cats.indexOf(t.c) < 0) cats.push(t.c); });

    function slugOf(name) {
      if (FEATURE[name]) return FEATURE[name];
      return name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    }
    function toolHref(name) {
      return BASE + "features/" + slugOf(name) + ".html";
    }
    function card(t, featured) {
      var href = toolHref(t.n);
      if (featured) {
        return '<a href="' + href + '" class="tool-card group relative overflow-hidden rounded-2xl border border-line bg-surface p-7 col-span-full lg:col-span-3 block" data-cat="' + t.c + '">' +
            '<span class="absolute -right-3 -bottom-12 font-display font-extrabold leading-none pointer-events-none select-none" style="font-size:9rem;color:var(--ink);opacity:.07;" aria-hidden="true">' + t.c.charAt(0) + "</span>" +
            '<h3 class="font-display font-bold text-2xl tracking-tight text-ink">' + t.n + "</h3>" +
            '<p class="mt-2 text-sm leading-relaxed text-muted max-w-sm">' + t.d + "</p>" +
          "</a>";
      }
      return '<a href="' + href + '" class="tool-card rounded-2xl border border-line bg-surface p-5 lg:col-span-2 block" data-cat="' + t.c + '">' +
          '<h3 class="font-display font-semibold text-[15px] tracking-tight text-ink">' + t.n + "</h3>" +
        "</a>";
    }

    function group(cat, items, chrome) {
      var feat = items.find(function (t) { return t.n === FEATURED[cat]; });
      var rest = items.filter(function (t) { return t !== feat; });
      var cells = [];
      if (chrome) {
        cells.push({ s: 3, h: '<div class="rounded-2xl p-7 col-span-full lg:col-span-3 flex flex-col justify-end" style="background:var(--sunken);">' +
            '<p class="font-display font-extrabold leading-[0.9] tracking-tighter text-ink" style="font-size:clamp(3rem,5vw,4.6rem);opacity:.14;">' + cat + "</p>" +
          "</div>" });
      }
      if (feat) cells.push({ s: 3, h: card(feat, true) });
      if (!chrome && feat) {
        cells.push({ s: 3, h: '<div class="rounded-2xl col-span-full lg:col-span-3 grid place-items-center" style="border:1px dashed var(--line);">' +
            '<p class="font-mono text-xs text-muted">every tool, unlimited on Pro &middot; see pricing</p></div>' });
      }
      rest.forEach(function (t) { cells.push({ s: 2, h: card(t, false) }); });
      if (chrome) {
        cells.push({ s: 2, h: '<div class="rounded-2xl p-5 grid place-items-center lg:col-span-2" style="background:var(--surface);border:1px dashed var(--line);" aria-hidden="true">' +
            '<span class="font-display font-extrabold text-4xl num text-ink">' + items.length + "</span></div>" });
      }
      var sum = cells.reduce(function (s, c) { return s + c.s; }, 0);
      var pad = (6 - (sum % 6)) % 6;
      if (pad) {
        cells.push({ s: pad, h: '<div class="rounded-2xl col-span-full px-4 py-5 lg:col-span-' + pad + ' grid place-items-center text-center" style="border:1px dashed var(--line);">' +
            '<p class="font-mono text-xs text-muted">every tool, unlimited on Pro &middot; see pricing</p></div>' });
      }
      return '<section class="tool-group" data-cat="' + cat + '">' +
          '<div class="mt-20 mb-6 flex items-baseline justify-between gap-4">' +
            '<h2 class="font-display font-bold tracking-tight text-ink" style="font-size:clamp(1.5rem,2.4vw,2.1rem);">' + cat + "</h2>" +
            '<p class="font-mono text-xs text-muted num">' + items.length + " tools</p>" +
          "</div>" +
          '<div class="grid grid-cols-2 lg:grid-cols-6 grid-flow-dense gap-4">' + cells.map(function (c) { return c.h; }).join("") + "</div>" +
        "</section>";
    }

    root.innerHTML = cats.map(function (c) { return group(c, TOOLS.filter(function (t) { return t.c === c; }), true); }).join("");

    var buttons = Array.prototype.slice.call(document.querySelectorAll(".filter-btn"));
    function apply(cat) {
      root.innerHTML = (cat === "all" ? cats : [cat]).map(function (c) {
        return group(c, TOOLS.filter(function (t) { return t.c === c; }), cat === "all");
      }).join("");
      buttons.forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-filter") === cat ? "true" : "false");
      });
      if (window.gsap) {
        gsap.utils.toArray(".tool-group").forEach(function (node) {
          gsap.from(node, { y: 30, opacity: 0, duration: 0.6, ease: "power3.out",
            scrollTrigger: { trigger: node, start: "top 92%" } });
        });
      }
    }
    buttons.forEach(function (b) {
      b.addEventListener("click", function () { apply(b.getAttribute("data-filter")); });
    });
  }

  /* ---------------- financial band ---------------- */
  function mountFinBand() {
    var band = document.getElementById("fin-band");
    if (!band) return;
    band.innerHTML = FINANCIAL.map(function (t, i) {
      var hot = i === 0;
      return '<div class="rounded-2xl bg-surface p-6 ' + (hot ? "border-2" : "border border-line") + '"' +
          (hot ? ' style="border-color:var(--accent);"' : "") + ">" +
          (hot ? '<p class="text-[10px] uppercase tracking-[0.16em] font-semibold text-accent">Flagship</p>' : "") +
          '<h3 class="' + (hot ? "mt-1 " : "") + 'font-display font-semibold text-base tracking-tight text-ink">' + t.n + "</h3>" +
          '<p class="mt-1.5 text-sm text-muted">' + t.d + "</p>" +
        "</div>";
    }).join("");
  }

  /* ---------------- billing toggle ---------------- */
  function mountBilling() {
    var buttons = Array.prototype.slice.call(document.querySelectorAll(".bill-switch"));
    if (!buttons.length) return;
    var prices = Array.prototype.slice.call(document.querySelectorAll("[data-price]"));
    var notes = Array.prototype.slice.call(document.querySelectorAll("[data-bill-note]"));
    var ctas = Array.prototype.slice.call(document.querySelectorAll("a[data-plan]"));
    function apply(mode) {
      prices.forEach(function (elx) {
        elx.textContent = "$" + (mode === "monthly" ? elx.getAttribute("data-monthly") : elx.getAttribute("data-annual"));
      });
      notes.forEach(function (elx) {
        elx.textContent = mode === "monthly" ? "· billed monthly" : "· billed annually";
      });
      buttons.forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-bill") === mode ? "true" : "false");
      });
      // The cycle the visitor is looking at is the cycle they buy. Carrying it in the link means the
      // checkout page never has to guess, and a monthly shopper is never silently sold an annual plan.
      ctas.forEach(function (a) {
        a.setAttribute("href", "upgrade.html?plan=" + a.getAttribute("data-plan") + "&cycle=" + mode);
      });
    }
    buttons.forEach(function (b) {
      b.addEventListener("click", function () { apply(b.getAttribute("data-bill")); });
    });
  }

  /* ---------------- hero demo window ---------------- */
  var libQueue = null;
  function ensureLib(cb) {
    if (window.PDFLib) return cb(window.PDFLib);
    if (libQueue) { libQueue.push(cb); return; }
    libQueue = [cb];
    var s = document.createElement("script");
    s.src = "assets/vendor/pdf-lib.min.js";
    s.integrity = "sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI";
    s.crossOrigin = "anonymous";
    s.onload = function () { var q = libQueue; libQueue = null; q.forEach(function (f) { f(window.PDFLib); }); };
    s.onerror = function () { var q = libQueue; libQueue = null; q.forEach(function (f) { f(null); }); };
    document.head.appendChild(s);
  }

  function mountDemo() {
    var win = document.getElementById("demo-window");
    if (!win) return;
    var zone = win.querySelector("#drop-zone");
    var list = win.querySelector("#drop-list");
    var idle = win.querySelector("#drop-idle");
    var input = win.querySelector("#pdf-input");
    var bar = win.querySelector(".demo-proc-bar");
    var pEmpty = win.querySelector('[data-state="empty"]');
    var pJobs = win.querySelector('[data-state="jobs"]');
    var pResult = win.querySelector('[data-state="result"]');
    var rTitle = win.querySelector("#result-title");
    var rNote = win.querySelector("#result-note");
    var rBadge = win.querySelector("#result-badge");
    var rStats = win.querySelector("#result-stats");
    var rDl = win.querySelector("#result-dl");
    var jobGrid = win.querySelector("#job-grid");
    var fileCount = win.querySelector("#file-count");
    var docs = [], lastUrl = null, busy = false;

    function setState(name) {
      [[pEmpty, "empty"], [pJobs, "jobs"], [pResult, "result"]].forEach(function (p) {
        p[0].hidden = p[1] !== name;
      });
    }
    function sweep() {
      if (!bar) return;
      bar.style.transition = "none"; bar.style.width = "0";
      requestAnimationFrame(function () { bar.style.transition = "width .7s ease-in-out"; bar.style.width = "100%"; });
    }
    function total() { return docs.reduce(function (s, d) { return s + (d.pages || 0); }, 0); }
    function valid() { return docs.filter(function (d) { return d.doc; }); }

    function addFiles(files) {
      var pdfs = Array.prototype.filter.call(files, function (f) { return /\.pdf$/i.test(f.name) || f.type === "application/pdf"; });
      if (!pdfs.length) return;
      if (!docs.length && idle) { idle.style.opacity = "0"; idle.style.visibility = "hidden"; }
      if (list) list.style.visibility = "visible";
      pdfs.slice(0, 12 - docs.length).forEach(chip);
      setState("jobs");
    }

    function chip(file) {
      var row = document.createElement("div");
      row.className = "demo-chip flex items-center gap-3 rounded-lg px-3 py-2.5";
      row.style.cssText = "background:var(--sunken);border:1px solid var(--slab-line);";
      var tag = document.createElement("span");
      tag.className = "shrink-0 rounded font-mono text-[9px] px-1.5 py-0.5";
      tag.style.cssText = "background:rgba(200,16,46,.18);color:#ff5266;";
      tag.textContent = "PDF";
      var nm = document.createElement("span");
      nm.className = "text-xs truncate"; nm.style.color = "var(--slab-ink)"; nm.textContent = file.name; nm.title = file.name;
      var pg = document.createElement("span");
      pg.className = "ml-auto shrink-0 font-mono text-[10px]"; pg.style.color = "var(--slab-muted)"; pg.textContent = "…";
      row.appendChild(tag); row.appendChild(nm); row.appendChild(pg);
      if (list) list.appendChild(row);
      var entry = { doc: null, pages: 0 };
      docs.push(entry);
      ensureLib(function (PDFLib) {
        if (!PDFLib) { pg.textContent = "n/a"; refresh(); return; }
        file.arrayBuffer().then(function (buf) { return PDFLib.PDFDocument.load(buf, { ignoreEncryption: true }); })
          .then(function (d) { entry.doc = d; entry.pages = d.getPageCount(); pg.textContent = entry.pages + " pp"; })
          .catch(function () { pg.textContent = "unreadable"; })
          .then(refresh);
      });
    }

    function refresh() {
      if (fileCount) { var n = docs.length; fileCount.textContent = n + (n === 1 ? " file" : " files") + (total() ? " · " + total() + " pp" : ""); }
      if (jobGrid) Array.prototype.forEach.call(jobGrid.querySelectorAll("[data-job]"), function (b) {
        var need = +b.getAttribute("data-needs") || 1;
        var ok = valid().length >= need;
        b.disabled = !ok;
        b.title = ok ? "" : "Needs " + need + " valid PDF" + (need > 1 ? "s" : "");
      });
    }

    function showResult(o) {
      if (rTitle) rTitle.textContent = o.title;
      if (rNote) rNote.textContent = o.note;
      if (rStats) { rStats.hidden = !o.stats; if (o.stats) rStats.textContent = o.stats; }
      if (rBadge) {
        rBadge.textContent = o.badge || (o.bytes ? "Done · on this device" : "Read");
        rBadge.style.background = o.ok === false ? "color-mix(in srgb,var(--accent) 10%,transparent)" : "color-mix(in srgb,var(--credit) 10%,transparent)";
        rBadge.style.color = o.ok === false ? "var(--accent)" : "var(--credit)";
      }
      if (rDl) {
        if (lastUrl) { URL.revokeObjectURL(lastUrl); lastUrl = null; }
        if (o.bytes) {
          lastUrl = URL.createObjectURL(new Blob([o.bytes], { type: "application/pdf" }));
          rDl.href = lastUrl; rDl.setAttribute("download", o.filename || "prism.pdf");
          rDl.textContent = "Download " + (o.filename || "prism.pdf");
          rDl.hidden = false;
        } else { rDl.hidden = true; rDl.removeAttribute("href"); }
      }
      setState("result");
    }

    var JOBS = {
      merge: { needs: 2, run: function (PDFLib) {
        return PDFLib.PDFDocument.create().then(function (out) {
          return Promise.all(valid().map(function (d) {
            return out.copyPages(d.doc, d.doc.getPageIndices()).then(function (ps) { ps.forEach(function (p) { out.addPage(p); }); });
          })).then(function () { return out.save(); }).then(function (bytes) {
            return { bytes: bytes, filename: "combined.pdf", title: "combined.pdf",
              note: valid().length + " files, " + total() + " pages merged in your browser. Nothing uploaded." };
          });
        });
      } },
      rotate: { needs: 1, run: function (PDFLib) {
        var d = valid()[0].doc;
        d.getPages().forEach(function (p) { p.setRotation(PDFLib.degrees((p.getRotation().angle + 90) % 360)); });
        return d.save().then(function (bytes) {
          return { bytes: bytes, filename: "rotated.pdf", title: "rotated.pdf", note: "All " + d.getPageCount() + " pages turned 90 degrees." };
        });
      } },
      meta: { needs: 1, run: function (PDFLib) {
        var d = valid()[0].doc;
        ["setTitle", "setAuthor", "setSubject", "setProducer", "setCreator"].forEach(function (m) { try { d[m](undefined); } catch (e) {} });
        try { d.setKeywords([]); } catch (e) {}
        return d.save().then(function (bytes) {
          return { bytes: bytes, filename: "clean.pdf", title: "clean.pdf", note: "Author, title and producer stripped from the file." };
        });
      } },
      pagenum: { needs: 1, run: function (PDFLib) {
        var d = valid()[0].doc, pages = d.getPages();
        pages.forEach(function (p, i) { var s = p.getSize(); p.drawText(String(i + 1), { x: s.width / 2 - 8, y: 18, size: 10, color: PDFLib.rgb(0.42, 0.42, 0.42) }); });
        return d.save().then(function (bytes) {
          return { bytes: bytes, filename: "numbered.pdf", title: "numbered.pdf", note: "All " + pages.length + " pages numbered, bottom centre." };
        });
      } },
      watermark: { needs: 1, run: function (PDFLib) {
        var d = valid()[0].doc, pages = d.getPages();
        pages.forEach(function (p) { var s = p.getSize(); p.drawText("DRAFT", { x: s.width / 2 - 78, y: s.height / 2, size: 60, color: PDFLib.rgb(0.78, 0.06, 0.18), opacity: 0.18, rotate: PDFLib.degrees(30) }); });
        return d.save().then(function (bytes) {
          return { bytes: bytes, filename: "watermarked.pdf", title: "watermarked.pdf", note: "A DRAFT mark laid across every page." };
        });
      } },
      info: { needs: 1, run: function () {
        var d = valid()[0].doc, size = d.getPage(0).getSize();
        return { title: "Page details",
          note: "Read locally, in a few milliseconds.",
          stats: valid().length + " file(s) \u00b7 " + total() + " pages \u00b7 first page " + Math.round(size.width) + "\u00d7" + Math.round(size.height) + " pt" };
      } }
    };

    function runJob(key) {
      var job = JOBS[key]; if (!job || busy) return;
      if (valid().length < job.needs) { return; }
      busy = true; sweep(); setState("result");
      if (rTitle) rTitle.textContent = "Working…";
      if (rNote) rNote.textContent = "Running this in your browser.";
      if (rStats) rStats.hidden = true;
      if (rBadge) { rBadge.textContent = "In progress"; rBadge.style.background = "rgba(255,255,255,.06)"; rBadge.style.color = "#8b95a3"; }
      if (rDl) rDl.hidden = true;
      ensureLib(function (PDFLib) {
        if (!PDFLib) { busy = false; showResult({ title: "Engine unavailable", note: "The in-browser engine didn't load.", ok: false }); return; }
        Promise.resolve(job.run(PDFLib)).then(showResult).catch(function (e) {
          showResult({ title: "Couldn't run that", note: (e && e.message) || "Try a different file.", ok: false });
        }).then(function () { busy = false; });
      });
    }

    if (zone) {
      zone.addEventListener("click", function () { if (input) input.click(); });
      zone.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && input) { e.preventDefault(); input.click(); } });
      zone.addEventListener("dragover", function (e) { e.preventDefault(); zone.classList.add("is-drop"); });
      zone.addEventListener("dragleave", function (e) { if (!zone.contains(e.relatedTarget)) zone.classList.remove("is-drop"); });
      zone.addEventListener("drop", function (e) { e.preventDefault(); zone.classList.remove("is-drop"); addFiles(e.dataTransfer && e.dataTransfer.files); });
    }
    if (input) input.addEventListener("change", function () { addFiles(input.files); input.value = ""; });
    if (jobGrid) jobGrid.addEventListener("click", function (e) {
      var b = e.target.closest("[data-job]"); if (b && !b.disabled) { e.preventDefault(); runJob(b.getAttribute("data-job")); }
    });
    Array.prototype.forEach.call(win.querySelectorAll("[data-reset]"), function (r) {
      r.addEventListener("click", function () { setState(docs.length ? "jobs" : "empty"); });
    });

    setState("empty");
    refresh();
    if (typeof gsap !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.from(win, { y: 24, opacity: 0, duration: 0.8, ease: "power3.out", scrollTrigger: { trigger: win, start: "top 88%" } });
    }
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

  /* ---------------- Clerk headless auth bridge (lazy; powers AI session tokens) ---------------- */
  // Clerk needs a real session origin. The production key is bound to prismfilehero.com and cannot
  // establish a session anywhere else, so the bridge disables itself off-https — loading it would
  // just spin and get rate-limited ("too many requests"), as measured on a file:// preview. The one
  // exception is an explicit one: a DEVELOPMENT key (pk_test_) on loopback http, which is exactly
  // what Clerk builds for local testing. A live key never enables off https, wherever it is served.
  window.PRFAuth = (function () {
    function pk() { return (window.PRISM && window.PRISM.AUTH && window.PRISM.AUTH.clerkPublishableKey) || ""; }
    function testKey() { return pk().indexOf("pk_test_") === 0; }
    function originAllowed() {
      try {
        if (window.location.protocol === "https:") return true;
        var host = window.location.hostname;
        return testKey() && (host === "localhost" || host === "127.0.0.1");
      } catch (e) { return false; }
    }
    var inst = null, loading = null, listeners = [];
    function clerkDomain() { var k = pk(); try { return atob(k.split("_")[2]).slice(0, -1); } catch (e) { return "clerk.prismfilehero.com"; } }
    function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = src; s.async = true; s.crossOrigin = "anonymous"; s.onload = res; s.onerror = function () { rej(new Error("Clerk script failed: " + src)); }; document.head.appendChild(s); }); }
    function fire() { listeners.slice().forEach(function (l) { try { l(inst); } catch (e) {} }); }
    function ensure() {
      var key = pk();
      if (!key || !originAllowed()) return Promise.resolve(null);
      if (inst) return Promise.resolve(inst);
      if (loading) return loading;
      loading = new Promise(function (res, rej) {
        var s = document.createElement("script"); s.async = true; s.crossOrigin = "anonymous";
        s.src = BASE + "assets/vendor/clerk.browser.js";
        s.setAttribute("data-clerk-publishable-key", key);
        s.onload = function () { setTimeout(res, 250); }; s.onerror = function () { rej(new Error("Clerk script failed to load")); };
        document.head.appendChild(s);
      })
        .then(function () {
          var C = window.Clerk;
          if (C && typeof C.load === "function") { inst = C; return C.load(); }
          if (typeof C === "function") { inst = new C(key); return inst.load(); }
          throw new Error("Clerk unavailable");
        })
        .then(function () { fire(); return inst; })
        .catch(function (e) { loading = null; inst = null; throw e; });
      return loading;
    }
    function onChange(l) { listeners.push(l); if (inst) { try { l(inst); } catch (e) {} } }
    function getToken() { return ensure().then(function (c) { return (c && c.isSignedIn && c.session) ? c.session.getToken() : null; }).catch(function () { return null; }); }
    return {
      enabled: !!pk() && originAllowed(), ensure: ensure, getToken: getToken, onChange: onChange, clerkDomain: clerkDomain,
      mountSignIn: function (el) { return ensure().then(function (c) { if (c) { c.isSignedIn ? c.mountUserButton(el) : c.mountSignIn(el); } }); },
      mountSignUp: function (el) { return ensure().then(function (c) { if (c) c.mountSignUp(el); }); },
      mountUserButton: function (el) { return ensure().then(function (c) { if (c) c.mountUserButton(el); }); },
      signOut: function () { return (inst && inst.signOut) ? inst.signOut() : Promise.resolve(); }
    };
  })();

  /* ---------------- account: sign in, then the signed-in dashboard ---------------- */
  function acctEl(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function acctBtn(cls, label) {
    var b = acctEl("button", "acct-btn " + cls, label);
    b.type = "button";
    return b;
  }
  function acctProfileOf(clerk) {
    var u = (clerk && clerk.user) || {};
    var username = String(u.username || "").trim();
    var email = "";
    try { email = String((u.primaryEmailAddress && u.primaryEmailAddress.emailAddress) || "").trim(); } catch (e) { email = ""; }
    var image = "";
    try { image = String(u.imageUrl || "").trim(); } catch (e) { image = ""; }
    var initials = (username || email || "PF").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "PF";
    return { handle: username ? "@" + username : (email || "Your account"), email: email, image: image, initials: initials };
  }
  function acctDate(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? null : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }
  function acctPlanLabel(plan) {
    return plan === "pro" ? "Pro" : plan === "business" ? "Business" : plan === "free" ? "Free" : String(plan || "Free");
  }

  function mountAuth() {
    var root = document.getElementById("clerk-auth-root");
    if (!root) return;
    var fb = document.getElementById("auth-fallback");
    if (!(window.PRFAuth && window.PRFAuth.enabled)) { if (fb) fb.hidden = false; return; }
    function entry() {
      root.innerHTML = '<div id="clerk-sign-in"></div><p class="auth-entry-note">Secure sign-in powered by Clerk.</p>';
      window.PRFAuth.mountSignIn(document.getElementById("clerk-sign-in")).catch(function () {
        if (fb) fb.hidden = false;
      });
    }
    entry(); // render immediately; never a blank card
    window.PRFAuth.ensure().then(function (c) {
      if (c && c.isSignedIn) renderAccount(c);
    }).catch(function () { /* keep the entry buttons */ });
  }

  function renderAccount(clerk) {
    var shell = document.getElementById("account-shell");
    if (!shell) return;
    var section = document.getElementById("top");
    if (section) { section.style.display = "block"; section.style.minHeight = "0"; }
    shell.style.paddingTop = "8rem";
    document.title = "Your account | Prism File Hero";
    var p = acctProfileOf(clerk);

    var head = acctEl("div", "acct-head");
    head.appendChild(acctEl("p", "acct-kicker", "Prism File Hero account"));
    head.appendChild(acctEl("h1", "acct-title", "Hi, " + p.handle + "."));
    head.appendChild(acctEl("p", "acct-lede", "Your plan, your profile and this month's limits — everything below is read from the server, not typed in by the page."));

    var profile = acctEl("section", "acct-card acct-profile");
    var identity = acctEl("div", "acct-identity");
    var avatar = acctEl("div", "acct-avatar");
    if (p.image) { var img = document.createElement("img"); img.src = p.image; img.alt = ""; avatar.appendChild(img); }
    else avatar.textContent = p.initials;
    var who = acctEl("div"); who.style.minWidth = "0";
    who.appendChild(acctEl("p", "acct-handle", p.handle));
    if (p.email) who.appendChild(acctEl("p", "acct-email", p.email));
    identity.appendChild(avatar); identity.appendChild(who);
    profile.appendChild(identity);
    var edit = acctBtn("acct-btn-accent", "Edit profile");
    edit.addEventListener("click", function () {
      try { if (typeof clerk.openUserProfile === "function") clerk.openUserProfile({}); } catch (e) { /* modal unavailable */ }
    });
    var out = acctBtn("acct-btn-ghost", "Sign out");
    out.addEventListener("click", function () { window.PRFAuth.signOut().then(function () { location.href = "/"; }); });
    var profileActions = acctEl("div", "acct-actions");
    profileActions.appendChild(edit); profileActions.appendChild(out);
    profile.appendChild(profileActions);

    var plan = acctEl("section", "acct-card acct-plan");

    var grid = acctEl("div", "acct-grid");
    grid.appendChild(profile); grid.appendChild(plan);
    shell.replaceChildren(head, grid);

    loadAccountPlan(plan);
  }

  // Signed-in subpages (usage.html, receipts.html) share one gate; each passes its own loader.
  function mountAccountSubpage(root, noun, load) {
    if (!(window.PRFAuth && window.PRFAuth.enabled)) {
      root.replaceChildren(acctEl("p", "acct-status", "Sign in to see your " + noun + "."));
      return;
    }
    window.PRFAuth.ensure().then(function (c) {
      if (!c || !c.isSignedIn) {
        var p = acctEl("p", "acct-status");
        p.appendChild(document.createTextNode("Sign in to see your " + noun + " — "));
        var a = acctEl("a", null, "go to your account");
        a.setAttribute("href", BASE + "account.html");
        p.appendChild(a);
        p.appendChild(document.createTextNode("."));
        root.replaceChildren(p);
        return;
      }
      load(root);
    }).catch(function () {
      root.replaceChildren(acctEl("p", "acct-status", "We couldn't check your session. Refresh to try again."));
    });
  }

  function mountUsagePage() {
    var root = document.getElementById("usage-root");
    if (!root) return;
    var monthEl = document.getElementById("usage-month");
    mountAccountSubpage(root, "usage", function (r) { loadAccountUsage(r, monthEl); });
  }

  function mountReceiptsPage() {
    var root = document.getElementById("receipts-root");
    if (!root) return;
    mountAccountSubpage(root, "receipts", loadAccountPayments);
  }

  function loadAccountPlan(card) {
    var W = (window.PRISM && window.PRISM.WORKER) || "";
    card.replaceChildren();
    var planHead = acctEl("div", "acct-plan-head");
    var left = acctEl("div");
    left.appendChild(acctEl("p", "acct-kicker", "Your plan"));
    var name = acctEl("p", "acct-plan-name", "Checking…");
    left.appendChild(name);
    var badge = acctEl("span", "acct-badge", "…");
    badge.setAttribute("data-kind", "muted");
    planHead.appendChild(left); planHead.appendChild(badge);
    var status = acctEl("p", "acct-status", "Reading your plan from the server…");
    var actions = acctEl("div", "acct-actions");
    var confirm = acctEl("div", "acct-confirm"); confirm.hidden = true;
    card.appendChild(planHead); card.appendChild(status); card.appendChild(actions); card.appendChild(confirm);
    var ui = { name: name, badge: badge, status: status, actions: actions, confirm: confirm, manage: null };

    function fail(message, retry) {
      ui.name.textContent = "—";
      ui.badge.textContent = "Unavailable";
      ui.badge.setAttribute("data-kind", "muted");
      ui.status.textContent = message;
      ui.status.setAttribute("data-kind", "error");
      ui.actions.replaceChildren();
      if (retry) {
        var b = acctBtn("acct-btn-ghost", "Try again");
        b.addEventListener("click", function () { loadAccountPlan(card); });
        ui.actions.appendChild(b);
      }
    }
    window.PRFAuth.getToken().then(function (token) {
      if (!token) { fail("Sign in again to see your plan.", false); return null; }
      return fetch(W + "/api/billing/entitlement", { headers: { Authorization: "Bearer " + token } }).then(function (r) {
        if (r.status === 401) { fail("Sign in again to see your plan.", false); return null; }
        if (!r.ok) { fail("We couldn't read your plan right now.", true); return null; }
        return r.json().then(function (ent) { renderPlan(ui, ent, W); });
      });
    }).catch(function () { fail("We couldn't reach the server. Check your connection and try again.", true); });
  }

  function renderPlan(ui, ent, W) {
    var plan = String(ent.plan || "free");
    var label = acctPlanLabel(plan);
    var entitled = !!ent.entitled;
    var through = ent.paid_until ? acctDate(ent.paid_until) : null;
    var statusKey = String(ent.subscription_status || "").toUpperCase();
    ui.name.textContent = label;
    ui.confirm.hidden = true;
    ui.confirm.replaceChildren();
    ui.actions.replaceChildren();

    if (entitled) {
      if (statusKey === "SUSPENDED") renderPaused(ui, ent, label, through, W);
      else renderActive(ui, ent, label, through, W);
      return;
    }
    ui.badge.textContent = plan === "free" ? label : plan === "" ? "Free" : "Inactive";
    ui.badge.setAttribute("data-kind", "muted");
    if (statusKey === "APPROVAL_PENDING") {
      ui.status.textContent = "A payment is still awaiting confirmation from PayPal. Nothing is charged twice; this page updates when the confirmation lands.";
      ui.status.setAttribute("data-kind", "warn");
    } else if (plan !== "free") {
      ui.status.textContent = "Your " + label + " subscription is not active right now.";
      ui.status.setAttribute("data-kind", "warn");
    } else {
      ui.status.textContent = "Your account is on the Free plan.";
    }
    var up = acctEl("a", "acct-btn acct-btn-accent", statusKey === "CANCELLED" ? "Subscribe again" : "Upgrade to Pro");
    up.setAttribute("href", BASE + "upgrade.html?plan=pro&cycle=annual");
    ui.actions.appendChild(up);
    acctAppendPlanLinks(ui.actions);
  }

  function acctPlanLinks() {
    var compare = acctEl("a", "acct-btn acct-btn-ghost", "Compare plans");
    compare.setAttribute("href", BASE + "pricing.html");
    var usage = acctEl("a", "acct-btn acct-btn-ghost", "View usage");
    usage.setAttribute("href", BASE + "usage.html");
    var receipts = acctEl("a", "acct-btn acct-btn-ghost", "View receipts");
    receipts.setAttribute("href", BASE + "receipts.html");
    return [compare, usage, receipts];
  }
  function acctAppendPlanLinks(actions) {
    acctPlanLinks().forEach(function (a) { actions.appendChild(a); });
  }

  function renderActive(ui, ent, label, through, W) {
    ui.badge.textContent = "Active";
    ui.badge.removeAttribute("data-kind");
    ui.status.textContent = through ? "Paid through " + through + "." : "Active subscription on file.";
    ui.status.setAttribute("data-kind", "ok");
    ui.actions.replaceChildren();
    if (ent.activeSubscriptionId) {
      ui.manage = acctBtn("acct-btn-ghost", "Manage subscription");
      ui.manage.addEventListener("click", function () { ui.confirm.hidden = !ui.confirm.hidden; });
      ui.actions.appendChild(ui.manage);
      buildManagePanel(ui, ent, label, through, W);
    }
    acctAppendPlanLinks(ui.actions);
  }

  function renderPaused(ui, ent, label, through, W) {
    ui.badge.textContent = "Paused";
    ui.badge.setAttribute("data-kind", "muted");
    ui.status.textContent = "Billing is paused." + (through ? " " + label + " stays active until " + through + "." : "") + " Resume membership any time.";
    ui.status.setAttribute("data-kind", "warn");
    ui.confirm.hidden = true;
    ui.confirm.replaceChildren();
    ui.actions.replaceChildren();
    var resume = acctBtn("acct-btn-accent", "Resume membership");
    resume.addEventListener("click", function () {
      if (resume.disabled) return;
      resume.disabled = true;
      resume.textContent = "Resuming…";
      billingPost(W, "/api/billing/paypal/resume", ent.activeSubscriptionId).then(function (r) {
        if (r.ok) { renderActive(ui, ent, label, through, W); return; }
        return r.json().catch(function () { return {}; }).then(function (body) { billingFail(ui, r.status, body, "resume"); });
      }).catch(function () { billingFail(ui, 0, null, "resume"); }).then(function () {
        if (resume.isConnected) { resume.disabled = false; resume.textContent = "Resume membership"; }
      });
    });
    ui.actions.appendChild(resume);
    acctAppendPlanLinks(ui.actions);
  }

  function billingPost(W, path, subscriptionId) {
    return window.PRFAuth.getToken().then(function (token) {
      if (!token) throw new Error("no-token");
      return fetch(W + path, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId: subscriptionId }),
      });
    });
  }

  function billingFail(ui, status, body, verb) {
    if (status === 401) {
      ui.status.textContent = "Sign in again to " + verb + ".";
      ui.status.setAttribute("data-kind", "error");
    } else if (status === 409) {
      ui.status.textContent = (body && body.detail) || "That action is not available for this subscription.";
      ui.status.setAttribute("data-kind", "warn");
    } else {
      ui.status.textContent = body && body.detail ? "PayPal refused: " + body.detail : "We couldn't " + verb + " right now. Nothing changed.";
      ui.status.setAttribute("data-kind", "error");
    }
  }

  function fileFeedback(W, action, reason, subscriptionId) {
    // Fire-and-forget by design: a lost reason must never block or fail the billing action itself.
    try {
      window.PRFAuth.getToken().then(function (token) {
        if (!token) return null;
        return fetch(W + "/api/billing/feedback", {
          method: "POST",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ action: action, reason: reason, subscriptionId: subscriptionId }),
        });
      }).catch(function () { });
    } catch (e) { /* the billing action proceeds regardless */ }
  }

  function pauseMembership(ui, ent, label, through, W, btn) {
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = "Pausing…";
    billingPost(W, "/api/billing/paypal/suspend", ent.activeSubscriptionId).then(function (r) {
      if (r.ok) { renderPaused(ui, ent, label, through, W); return; }
      return r.json().catch(function () { return {}; }).then(function (body) { billingFail(ui, r.status, body, "pause"); });
    }).catch(function (err) {
      billingFail(ui, String(err && err.message) === "no-token" ? 401 : 0, null, "pause");
    }).then(function () {
      if (btn.isConnected) { btn.disabled = false; btn.textContent = "Pause membership"; }
    });
  }

  function stopRenewal(ui, ent, label, through, W, btn) {
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = "Stopping…";
    var stays = label + " stays active" + (through ? " until " + through : "") + ", then the account moves to Free.";
    billingPost(W, "/api/billing/paypal/cancel", ent.activeSubscriptionId).then(function (r) {
      if (r.ok) {
        ui.confirm.hidden = true;
        ui.badge.textContent = "Cancelled";
        ui.badge.setAttribute("data-kind", "muted");
        ui.status.textContent = "Renewal stopped. " + stays;
        ui.status.setAttribute("data-kind", "ok");
        if (ui.manage && ui.manage.parentNode) ui.manage.parentNode.removeChild(ui.manage);
        return;
      }
      return r.json().catch(function () { return {}; }).then(function (body) { billingFail(ui, r.status, body, "stop the renewal"); });
    }).catch(function (err) {
      billingFail(ui, String(err && err.message) === "no-token" ? 401 : 0, null, "stop the renewal");
    }).then(function () {
      if (btn.isConnected) { btn.disabled = false; btn.textContent = "Still stop renewal"; }
    });
  }

  // Two steps: the panel offers pause; choosing to leave anyway swaps to the keep-tools step with an
  // optional reason, which is stored before (never instead of) the cancel.
  function buildManagePanel(ui, ent, label, through, W) {
    function stepManage() {
      ui.confirm.replaceChildren();
      var row = acctEl("div", "acct-actions");
      var pause = acctBtn("acct-btn-accent", "Pause membership");
      var stop = acctBtn("acct-btn-ghost", "Stop renewal");
      pause.addEventListener("click", function () { pauseMembership(ui, ent, label, through, W, pause); });
      stop.addEventListener("click", stepLeave);
      row.appendChild(pause);
      row.appendChild(stop);
      ui.confirm.appendChild(row);
    }

    function stepLeave() {
      ui.confirm.replaceChildren();
      ui.confirm.appendChild(acctEl("p", null, "Before you go — keep the tools and pause instead."));
      var input = acctEl("input", "acct-feedback");
      input.type = "text";
      input.maxLength = 500;
      input.placeholder = "What made you stop? (optional)";
      input.setAttribute("aria-label", "What made you stop?");
      ui.confirm.appendChild(input);
      var row = acctEl("div", "acct-actions");
      var pause = acctBtn("acct-btn-accent", "Pause membership");
      var still = acctBtn("acct-btn-ghost", "Still stop renewal");
      pause.addEventListener("click", function () {
        var reason = String(input.value || "").trim();
        if (reason) fileFeedback(W, "pause_offered", reason, ent.activeSubscriptionId);
        pauseMembership(ui, ent, label, through, W, pause);
      });
      still.addEventListener("click", function () {
        var reason = String(input.value || "").trim();
        if (reason) fileFeedback(W, "stop_renewal", reason, ent.activeSubscriptionId);
        stopRenewal(ui, ent, label, through, W, still);
      });
      row.appendChild(pause);
      row.appendChild(still);
      ui.confirm.appendChild(row);
    }

    ui.confirm.hidden = true;
    stepManage();
  }

  function acctMoney(amount, currency) {
    var cur = String(currency || "").toUpperCase();
    if (amount == null || isNaN(Number(amount))) return "—";
    var sym = cur === "USD" ? "$" : cur === "EUR" ? "€" : cur === "GBP" ? "£" : "";
    return sym + Number(amount).toFixed(2) + (cur ? " " + cur : "");
  }

  function loadAccountPayments(body) {
    var W = (window.PRISM && window.PRISM.WORKER) || "";
    window.PRFAuth.getToken().then(function (token) {
      if (!token) { body.replaceChildren(acctEl("p", "acct-status", "Sign in again to see your receipts.")); return null; }
      return fetch(W + "/api/billing/payments", { headers: { Authorization: "Bearer " + token } }).then(function (r) {
        if (!r.ok) { body.replaceChildren(acctEl("p", "acct-status", "We couldn't read your receipts right now.")); return null; }
        return r.json().then(function (data) { renderPayments(body, data); });
      });
    }).catch(function () {
      body.replaceChildren(acctEl("p", "acct-status", "We couldn't reach the server for your receipts."));
    });
  }

  function renderPayments(body, data) {
    var rows = (data && data.payments) || [];
    if (!rows.length) {
      body.replaceChildren(acctEl("p", "acct-empty", "No payments yet — Free plan runs don't appear here."));
      return;
    }
    var list = acctEl("div", "acct-pays");
    var head = acctEl("div", "acct-pay acct-pays-head");
    ["Date", "Amount", "Covers", "Status"].forEach(function (h) { head.appendChild(acctEl("span", null, h)); });
    list.appendChild(head);
    rows.forEach(function (p) {
      var row = acctEl("div", "acct-pay acct-pay-row");
      row.appendChild(acctEl("span", "acct-pay-date", p.capturedAt ? acctDate(p.capturedAt) : "—"));
      row.appendChild(acctEl("span", "acct-pay-amount", acctMoney(p.grossAmount, p.currency)));
      var coverStart = p.periodStart ? acctDate(p.periodStart) : null;
      var coverEnd = p.periodEnd ? acctDate(p.periodEnd) : null;
      row.appendChild(acctEl("span", "acct-pay-cover", coverStart && coverEnd ? coverStart + " – " + coverEnd : "—"));
      row.appendChild(acctEl("span", "acct-pay-status", p.status ? String(p.status) : "—"));
      list.appendChild(row);
    });
    body.replaceChildren(list);
  }

  function loadAccountUsage(body, monthEl) {
    var W = (window.PRISM && window.PRISM.WORKER) || "";
    body.replaceChildren(acctEl("p", "acct-status", "Reading this month's usage from the server…"));
    window.PRFAuth.getToken().then(function (token) {
      if (!token) { body.replaceChildren(acctEl("p", "acct-status", "Sign in again to see this month's usage.")); return null; }
      return fetch(W + "/api/usage/summary", { headers: { Authorization: "Bearer " + token } }).then(function (r) {
        if (!r.ok) { body.replaceChildren(acctEl("p", "acct-status", "We couldn't read this month's usage right now.")); return null; }
        return r.json().then(function (s) { renderUsage(body, monthEl, s); });
      });
    }).catch(function () {
      body.replaceChildren(acctEl("p", "acct-status", "We couldn't reach the server for this month's usage."));
    });
  }

  function acctMeter(label, used, limit) {
    var wrap = acctEl("div");
    var labels = acctEl("div", "acct-meter-label");
    labels.appendChild(acctEl("span", null, label));
    var count = acctEl("span", "acct-meter-count");
    count.appendChild(acctEl("strong", null, String(used)));
    count.appendChild(document.createTextNode(" of " + (limit ? limit.toLocaleString("en-GB") : "—")));
    labels.appendChild(count);
    var bar = acctEl("div", "acct-bar");
    var fill = acctEl("span");
    fill.style.width = (limit ? Math.min(100, Math.round((used / limit) * 1000) / 10) : 0) + "%";
    bar.appendChild(fill);
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuenow", String(used));
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(limit || 0));
    bar.setAttribute("aria-label", label + " used this month");
    wrap.appendChild(labels); wrap.appendChild(bar);
    return wrap;
  }

  function renderUsage(body, monthEl, s) {
    var key = String(s.month || "");
    var week = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    var legacyMonth = /^(\d{4})-(\d{2})$/.exec(key);
    if (week) {
      monthEl.textContent = "Week of " + new Date(Date.UTC(Number(week[1]), Number(week[2]) - 1, Number(week[3]))).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    } else if (legacyMonth) {
      monthEl.textContent = new Date(Date.UTC(Number(legacyMonth[1]), Number(legacyMonth[2]) - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    } else {
      monthEl.textContent = key || "This week";
    }
    var meters = acctEl("div", "acct-meters");
    meters.appendChild(acctMeter("AI pages", Number(s.aiPagesUsed) || 0, Number(s.aiPagesLimit) || 0));
    meters.appendChild(acctMeter("Operations", Number(s.operationsUsed) || 0, Number(s.operationsLimit) || 0));
    body.replaceChildren(meters);

    var byTool = s.byTool || {};
    var rows = Object.keys(byTool).map(function (slug) {
      var t = byTool[slug] || {};
      return { slug: slug, operations: Number(t.operations) || 0, aiPages: Number(t.aiPages) || 0 };
    }).filter(function (t) { return t.operations + t.aiPages > 0; })
      .sort(function (a, b) { return (b.operations + b.aiPages) - (a.operations + a.aiPages); })
      .slice(0, 3);
    if (!rows.length) {
      body.appendChild(acctEl("p", "acct-empty", "Nothing yet this month — run any tool and it shows up here."));
      return;
    }
    body.appendChild(acctEl("p", "acct-kicker acct-tools-head", "Used most"));
    var list = acctEl("div", "acct-tools");
    rows.forEach(function (t) {
      var row = acctEl("div", "acct-tool");
      var tool = window.PRISM && window.PRISM.bySlug ? window.PRISM.bySlug(t.slug) : null;
      row.appendChild(acctEl("span", null, tool && tool.name ? tool.name : t.slug));
      var parts = [];
      if (t.operations) parts.push(t.operations + (t.operations === 1 ? " operation" : " operations"));
      if (t.aiPages) parts.push(t.aiPages + (t.aiPages === 1 ? " AI page" : " AI pages"));
      row.appendChild(acctEl("span", "acct-tool-count", parts.join(" · ")));
      list.appendChild(row);
    });
    body.appendChild(list);
  }


  /* ---------------- payment return: the root page confirms what the server says ---------------- */
  // PayPal returns the buyer to /?checkout=… because production is this site alone: the React app is
  // no longer published and /app only redirects back here. The parameter decides only WHICH MESSAGE is
  // shown — the plan, the paid-through date and the cancellation all come from the Worker, so a
  // reloaded or shared URL cannot assert an entitlement, and the parameter is dropped once read.
  function mountCheckoutReturn() {
    var q = new URLSearchParams(location.search);
    var state = q.get("checkout");
    if (state !== "success" && state !== "cancelled") return;
    q.delete("checkout");
    history.replaceState({}, "", location.pathname + (q.toString() ? "?" + q.toString() : "") + location.hash);

    var card = document.createElement("div");
    card.className = "pay-return";
    card.setAttribute("role", "status");
    card.setAttribute("aria-live", "polite");
    var title = document.createElement("p"); title.className = "pay-return-title";
    var bodyText = document.createElement("p"); bodyText.className = "pay-return-body";
    var actions = document.createElement("div"); actions.className = "pay-return-actions";
    card.appendChild(title); card.appendChild(bodyText); card.appendChild(actions);
    document.body.appendChild(card);

    function say(tone, t, b, action) {
      card.className = "pay-return pay-return-" + tone;
      title.textContent = t; bodyText.textContent = b;
      actions.replaceChildren();
      if (action) {
        var a = document.createElement("a");
        a.className = "pay-return-btn"; a.href = action.href; a.textContent = action.label;
        actions.appendChild(a);
      }
    }

    if (state === "cancelled") {
      say("flat", "Checkout cancelled", "PayPal reported the checkout as cancelled. Your plan is whatever the server confirms for your account.");
      return;
    }

    say("wait", "Confirming your payment with PayPal…", "This page only reports what PayPal has confirmed server-side — returning here does not unlock anything.");
    var tries = 0;
    function fmt(iso) {
      try { return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); }
      catch (e) { return null; }
    }
    function ask() {
      var p = (window.PRFAuth && window.PRFAuth.getToken) ? window.PRFAuth.getToken() : Promise.resolve(null);
      p.then(function (tok) {
        if (!tok) return { unauthenticated: true };
        return fetch((window.PRISM && window.PRISM.WORKER ? window.PRISM.WORKER : "") + "/api/billing/entitlement", {
          headers: { authorization: "Bearer " + tok },
        }).then(function (r) {
          if (r.status === 401) return { unauthenticated: true };
          if (!r.ok) throw new Error("entitlement " + r.status);
          return r.json();
        });
      }).then(function (e) {
        if (e.unauthenticated) {
          say("flat", "Sign in to confirm your subscription",
            "You returned from PayPal, but this browser has no session, so there is no account to check.",
            { href: BASE + "account.html", label: "Sign in" });
          return;
        }
        if (e.entitled) {
          var through = e.paid_until ? fmt(e.paid_until) : null;
          say("ok", (e.plan || "pro") + " is active",
            (through ? "Paid through " + through + ". " : "") + "Access is granted by the server from a verified payment, so it survives refresh and sign-out.");
          return;
        }
        tries += 1;
        if (tries >= 6) {
          say("warn", "Not confirmed yet",
            "PayPal has not confirmed a payment covering this period yet" +
            (e.subscription_status ? " (subscription: " + e.subscription_status + ")" : "") +
            ". If you paid, check again in a minute — the confirmation arrives with PayPal's webhook.");
          return;
        }
        window.setTimeout(ask, 2000);
      }).catch(function () {
        tries += 1;
        if (tries >= 6) say("warn", "Not confirmed yet", "The payment check could not reach the server. Try again shortly.");
        else window.setTimeout(ask, 2000);
      });
    }
    ask();
  }


  /* ---------------- boot ---------------- */
  function boot() {
    if (window.PRISM) window.PRISM.ALL.forEach(function (f) { FEATURE[f.name] = f.slug; });
    mountNav(); mountFooter(); mountTicker(); mountTools(); mountFinBand(); mountBilling(); mountDemo(); mountAuth(); mountCheckoutReturn(); mountUsagePage(); mountReceiptsPage(); motion();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.PrismSite = { TOOLS: TOOLS, FINANCIAL: FINANCIAL };
})();
