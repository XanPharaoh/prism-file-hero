/* Prism File Hero: per-tool runtime. Renders a working in-browser tool for the
   client-side-capable tools and an honest "runs in the app" panel for the rest.
   Lazy-loads pdf-lib, pdf.js and jszip only when a tool needs them. */
(function () {
  "use strict";

  var B = (document.body.getAttribute("data-base")) || "";
  var PDFLIB = B + "assets/vendor/pdf-lib.min.js";
  var PDFLIB_SRI = "sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI";
  function track(event, extra) {
    try {
      if (window.PRISM_METRICS && typeof window.PRISM_METRICS.track === "function") window.PRISM_METRICS.track(event, extra || {});
    } catch (e) {}
  }
  function elapsedMs(start) {
    var now = window.performance && typeof window.performance.now === "function" ? window.performance.now() : Date.now();
    return Math.max(0, Math.round(now - start));
  }
  function errorKind(err) {
    if (err && Array.isArray(err.reasons) && err.reasons.length) return "reconcile";
    var msg = String((err && err.message) || "").toLowerCase();
    if (/password|encrypted|decrypt/.test(msg)) return "password";
    if (/no readable text|no text|ocr found/.test(msg)) return "no_text";
    if (/no embedded images/.test(msg)) return "no_images";
    if (/didn.t add up|reconcil|balance/.test(msg)) return "reconcile";
    if (/not a pdf|invalid|unsupported|corrupt/.test(msg)) return "invalid_file";
    if (/empty|no files|no pages/.test(msg)) return "empty_file";
    return "unknown";
  }

  function loadScript(src, integrity) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = src; if (integrity) { s.integrity = integrity; s.crossOrigin = "anonymous"; }
      s.onload = res; s.onerror = function () { rej(new Error("load failed: " + src)); };
      document.head.appendChild(s);
    });
  }
  var libP = null;
  function pdfLib() { if (!libP) libP = window.PDFLib ? Promise.resolve(window.PDFLib) : loadScript(PDFLIB, PDFLIB_SRI).then(function () { return window.PDFLib; }); return libP; }

  /* pdf-lib reads an encrypted document's STRUCTURE but cannot decrypt its page content, so copying
     pages or re-saving one yields a file with the right page count and nothing inside it (measured on
     this product's own statements: 14,476 characters in, 8 out). Anything that rebuilds a document
     loads through here and refuses instead. Reading, OCR and redaction use pdf.js, which can decrypt
     a file that opens without a password. */
  function loadForRebuild(L, b, op) {
    return L.PDFDocument.load(b, { ignoreEncryption: false }).catch(function (err) {
      var msg = String((err && err.message) || err);
      if (/is encrypted/i.test(msg)) {
        var e = new Error((op || "This tool") + " cannot rebuild a password-protected PDF: its pages" +
          " can be viewed, OCR'd and redacted, but not copied or re-saved without the password." +
          " Unlock it first with the password, then run this again.");
        e.code = "encrypted";
        throw e;
      }
      throw err;
    });
  }
  var pdfjsP = null;
  function pdfJs() {
    if (!pdfjsP) pdfjsP = import(B + "assets/vendor/pdf/pdf.min.mjs").then(function (m) {
      m.GlobalWorkerOptions.workerSrc = B + "assets/vendor/pdf/pdf.worker.min.mjs";
      return m;
    });
    return pdfjsP;
  }
  var zipP = null;
  function jszip() { if (!zipP) zipP = window.JSZip ? Promise.resolve(window.JSZip) : loadScript(B + "assets/vendor/jszip.min.js").then(function () { return window.JSZip; }); return zipP; }
  var docxP = null;
  function docxLib() { if (!docxP) docxP = window.docx ? Promise.resolve(window.docx) : loadScript(B + "assets/vendor/docx.umd.min.js").then(function () { return window.docx; }); return docxP; }
  var finP = null;
  // The bank, portfolio and table-to-workbook jobs share one bundle (Task A3) holding the app's own
  // parsers. Classic script, same origin, injected once; every later run reuses the same promise.
  function financialTools() {
    if (window.PrismFinancial) return Promise.resolve(window.PrismFinancial);
    if (!finP) finP = loadScript(B + "assets/generated/financial-tools.js").then(function () {
      if (!window.PrismFinancial) throw new Error("the financial bundle loaded without defining PrismFinancial");
      return window.PrismFinancial;
    });
    return finP;
  }
  function finOut(result) {
    var outs = [{ blob: result.blob, name: result.filename }];
    if (result.review && result.review.required) outs.push({ note: "Draft (not checked). " + (result.review.reasons || []).join("; ") });
    return outs;
  }
  var encP = null;
  function pdfEncrypt() { if (!encP) encP = import(B + "assets/vendor/pdfencrypt/pdf-encrypt.mjs").then(function (m) { return m.encryptPDF; }); return encP; }
  var tessP = null;
  function tessLib() { if (!tessP) tessP = window.Tesseract ? Promise.resolve(window.Tesseract) : loadScript(B + "assets/vendor/tesseract.min.js").then(function () { return window.Tesseract; }); return tessP; }
  // Same-origin vendored OCR assets (scripts/vendor-ocr-assets.mjs) so OCR runs OFFLINE, not from
  // the jsdelivr CDN. A missing file 404s and surfaces loudly rather than silently fetching.
  var OCR_OPTS = { workerPath: B + "assets/vendor/tesseract/tesseract-worker.min.js", corePath: B + "assets/vendor/tesseract/core", langPath: B + "assets/vendor/tesseract/langdata" };

  function bytes(file) { return file.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function canvasJpeg(page, scale, quality) {
    var vp = page.getViewport({ scale: scale || 1.5 });
    var c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
    return page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise.then(function () {
      return new Promise(function (r) { c.toBlob(function (b) { r(b); }, "image/jpeg", quality || 0.85); });
    });
  }
  function parseRange(str, max) {
    // Browser mirror of shared/pdf/pageSelection.parseSelection (non-strict):
    // accept commas/spaces/semicolons, "a-b", "a to b" and the word "and",
    // drop out-of-range, and DE-DUPLICATE so e.g. "2,2" selects page 2 once.
    var seen = {}, out = [];
    (str || "").replace(/\band\b/gi, ",").replace(/&/g, ",").split(/[\s,;]+/).forEach(function (part) {
      part = (part || "").trim(); if (!part) return;
      var m = part.match(/^(\d+)\s*(?:[-–—]|to)\s*(\d+)$/i);
      if (m) {
        var a = +m[1], b = +m[2]; if (a > b) { var t = a; a = b; b = t; }
        for (var i = Math.max(1, a); i <= Math.min(max, b); i++) { if (!seen[i]) { seen[i] = 1; out.push(i - 1); } }
      } else if (/^\d+$/.test(part)) {
        var p = +part; if (p >= 1 && p <= max && !seen[p]) { seen[p] = 1; out.push(p - 1); }
      }
    });
    return out.sort(function (x, y) { return x - y; });
  }

  // Reorder parser: rejects explicit duplicates (BUG-11: "1,1,1" must not replace
  // a 3-page doc) and out-of-range values; then fills any unlisted pages so a
  // partial order still reorders the WHOLE document (site UX). Throws so no
  // download is produced on invalid input.
  function parseOrder(str, n) {
    var order = (str || "").replace(/\band\b/gi, ",").replace(/&/g, ",").split(/[\s,;]+/)
      .map(function (t) { return parseInt((t || "").trim(), 10); })
      .filter(function (x) { return !isNaN(x); })
      .map(function (x) { return x - 1; });
    var seen = {};
    order.forEach(function (i) {
      if (i < 0 || i >= n) throw new Error("Page " + (i + 1) + " is not valid (1-" + n + ").");
      if (seen[i]) throw new Error("Page " + (i + 1) + " appears more than once — list each page only once.");
      seen[i] = 1;
    });
    for (var i = 0; i < n; i++) if (!seen[i]) order.push(i); // keep unlisted pages, appended in order
    return order;
  }

  // Declared N-up grids: two-up is one column of two rows (never 1x1).
  function nUpGrid(per) {
    if (per === 1) return { cols: 1, rows: 1 };
    if (per === 2) return { cols: 1, rows: 2 };
    if (per === 4) return { cols: 2, rows: 2 };
    if (per === 6) return { cols: 2, rows: 3 };
    if (per === 9) return { cols: 3, rows: 3 };
    if (per === 16) return { cols: 4, rows: 4 };
    var cols = Math.ceil(Math.sqrt(per)); return { cols: cols, rows: Math.ceil(per / cols) };
  }

  // Each runner: fn(files, opts) -> Promise<[{blob, name}]>
  var TOOLS = {
    "merge-pdf": { accept: ".pdf,application/pdf", multi: true, min: 2,
      run: function (f) { return pdfLib().then(function (L) {
        return Promise.all(f.map(function (x) { return bytes(x).then(function (b) { return loadForRebuild(L, b, "This tool"); }); }))
          .then(function (docs) { return L.PDFDocument.create().then(function (out) {
            return docs.reduce(function (p, d) { return p.then(function () { return out.copyPages(d, d.getPageIndices()).then(function (ps) { ps.forEach(function (pg) { out.addPage(pg); }); }); }); }, Promise.resolve())
              .then(function () { return out.save(); }).then(function (b) { return [{ blob: new Blob([b], { type: "application/pdf" }), name: "merged.pdf" }]; });
          }); });
      }); } },
    "split-pdf": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [
        { key: "mode", label: "Split by", type: "select", def: "each", choices: [["each", "Every page (one file per page)"], ["ranges", "Each range/group I list"], ["every", "Every N pages"]] },
        { key: "ranges", label: "Groups (for 'Each range')", type: "text", def: "1-3, 4-6", hint: "e.g. 1-3, 5, 8-10 — each comma group becomes its own PDF" },
        { key: "n", label: "N (for 'Every N pages')", type: "text", def: "2" }
      ],
      run: function (f, o) { return Promise.all([pdfLib(), jszip()]).then(function (rr) { var L = rr[0], Z = rr[1];
        return bytes(f[0]).then(function (b) { return loadForRebuild(L, b, "This tool"); }).then(function (src) {
          var n = src.getPageCount(), groups = [];
          if (o.mode === "each" || !o.mode) {
            for (var i = 0; i < n; i++) groups.push([i]);
          } else if (o.mode === "every") {
            var step = Math.max(1, parseInt(o.n, 10) || 2);
            for (var s0 = 0; s0 < n; s0 += step) { var g = []; for (var k = s0; k < Math.min(n, s0 + step); k++) g.push(k); groups.push(g); }
          } else { // ranges: each comma group -> its own PDF, preserving the group's order
            (String(o.ranges || "").split(/[,;]+/).map(function (t) { return t.trim(); }).filter(Boolean)).forEach(function (tok) {
              var idx = parseRange(tok, n); if (idx.length) groups.push(idx);
            });
            if (!groups.length) groups.push(parseRange("1", n));
          }
          var zip = new Z(), seq = Promise.resolve(), made = [];
          groups.forEach(function (grp, gi) {
            seq = seq.then(function () {
              return L.PDFDocument.create().then(function (out) {
                return out.copyPages(src, grp).then(function (ps) {
                  ps.forEach(function (p) { out.addPage(p); });
                  return out.save();
                }).then(function (bytesOut) {
                  var name = "part-" + String(gi + 1).padStart(3, "0") + ".pdf";
                  zip.file(name, bytesOut); made.push(name);
                });
              });
            });
          });
          return seq.then(function () { return zip.generateAsync({ type: "blob" }); }).then(function (z) { return [{ blob: z, name: "split-" + made.length + "-files.zip" }]; });
        });
      }); } },
    "rotate-pdf": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "angle", label: "Turn", type: "select", def: "90", choices: [["90", "90°"], ["180", "180°"], ["270", "270°"]] }],
      run: function (f, o) { return pdfLib().then(function (L) {
        return bytes(f[0]).then(function (b) { return loadForRebuild(L, b, "This tool"); }).then(function (d) {
          var a = +o.angle; d.getPages().forEach(function (p) { p.setRotation(L.degrees((p.getRotation().angle + a) % 360)); });
          return d.save().then(function (b2) { return [{ blob: new Blob([b2], { type: "application/pdf" }), name: "rotated.pdf" }]; });
        });
      }); } },
    "jpg-to-pdf": { accept: ".jpg,.jpeg,.png,image/jpeg,image/png", multi: true, min: 1,
      run: function (f) { return pdfLib().then(function (L) {
        return L.PDFDocument.create().then(function (out) {
          return f.reduce(function (p, file) { return p.then(function () { return bytes(file).then(function (b) {
            var embed = /\.png$/i.test(file.name) || file.type === "image/png" ? out.embedPng(b) : out.embedJpg(b);
            return embed.then(function (e) { var pg = out.addPage([e.width, e.height]); pg.drawImage(e, { x: 0, y: 0, width: e.width, height: e.height }); });
          }); }); }, Promise.resolve()).then(function () { return out.save(); })
            .then(function (b) { return [{ blob: new Blob([b], { type: "application/pdf" }), name: "images.pdf" }]; });
        });
      }); } },
    "pdf-to-jpg": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return Promise.all([pdfJs(), jszip()]).then(function (r) {
        var js = r[0], Z = r[1]; return bytes(f[0]).then(function (b) { return js.getDocument({ data: b }).promise; }).then(function (doc) {
          var zip = new Z(); var seq = Promise.resolve();
          for (var n = 1; n <= doc.numPages; n++) (function (n) {
            seq = seq.then(function () { return doc.getPage(n).then(function (p) { return canvasJpeg(p, 2, 0.9).then(function (blob) { zip.file("page-" + n + ".jpg", blob); }); }); });
          })(n);
          return seq.then(function () { return zip.generateAsync({ type: "blob" }); }).then(function (z) { return [{ blob: z, name: "pages.zip" }]; });
        });
      }); } },
    "pdf-to-plain-text": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return pdfJs().then(function (js) {
        return bytes(f[0]).then(function (b) { return js.getDocument({ data: b }).promise; }).then(function (doc) {
          var text = "", n = 1;
          function page() { if (n > doc.numPages) return Promise.resolve(); return doc.getPage(n++).then(function (p) { return p.getTextContent(); }).then(function (tc) { text += tc.items.map(function (i) { return i.str; }).join(" ") + "\n\n"; return page(); }); }
          return page().then(function () { text = text.trim(); if (!text) throw new Error("No text found - scanned pages need OCR in the app"); return [{ blob: new Blob([text], { type: "text/plain" }), name: "text.txt" }]; });
        });
      }); } },
    "edit-metadata": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [
        { key: "title", label: "Title", type: "text", def: "", hint: "leave blank to clear the title" },
        { key: "author", label: "Author", type: "text", def: "", hint: "leave blank to clear the author" },
        { key: "subject", label: "Subject", type: "text", def: "", hint: "leave blank to clear the subject" },
        { key: "keywords", label: "Keywords", type: "text", def: "", hint: "comma-separated; leave blank to clear keywords" }
      ],
      run: function (f, o) { return pdfLib().then(function (L) {
        return bytes(f[0]).then(function (b) { return loadForRebuild(L, b, "This tool"); }).then(function (d) {
          try { d.setTitle((o.title || "").trim()); d.setAuthor((o.author || "").trim()); d.setSubject((o.subject || "").trim()); } catch (e) {}
          try { d.setKeywords((o.keywords || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean)); } catch (e) {}
          ["setProducer", "setCreator"].forEach(function (m) { try { d[m](""); } catch (e) {} });
          return d.save().then(function (b2) { return [{ blob: new Blob([b2], { type: "application/pdf" }), name: "metadata.pdf" }]; });
        });
      }); } },
    "compress-pdf": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "quality", label: "Quality", type: "select", def: "0.6", choices: [["0.75", "High"], ["0.6", "Balanced"], ["0.4", "Small"]] }],
      run: function (f, o) { return Promise.all([pdfJs(), pdfLib()]).then(function (r) {
        var js = r[0], L = r[1];
        return bytes(f[0]).then(function (b) { return js.getDocument({ data: b }).promise; }).then(function (doc) {
          return L.PDFDocument.create().then(function (out) {
            var seq = Promise.resolve();
            for (var n = 1; n <= doc.numPages; n++) (function (n) {
              seq = seq.then(function () { return doc.getPage(n).then(function (p) { var vp = p.getViewport({ scale: 1.4 }); return canvasJpeg(p, 1.4, +o.quality).then(function (blob) { return blob.arrayBuffer(); }).then(function (ab) { return out.embedJpg(new Uint8Array(ab)).then(function (e) { var pg = out.addPage([vp.width, vp.height]); pg.drawImage(e, { x: 0, y: 0, width: vp.width, height: vp.height }); }); }); }); });
            })(n);
            return seq.then(function () { return out.save(); }).then(function (b2) { return [{ blob: new Blob([b2], { type: "application/pdf" }), name: "compressed.pdf" }]; });
          });
        });
      }); } }
  };

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  // Second wave: the remaining client-side-capable tools (Organize, Optimize, Convert).
  function toPdf(b, name) { return [{ blob: new Blob([b], { type: "application/pdf" }), name: name }]; }
  function loadPdf(f) { return pdfLib().then(function (L) { return bytes(f).then(function (b) { return loadForRebuild(L, b, "This tool").then(function (d) { return { L: L, d: d, b: b }; }); }); }); }
  function repairMalformedHeader(b) {
    var limit = Math.min(b.length, 1024), at = -1;
    for (var i = 0; i + 6 <= limit; i++) {
      if (b[i] === 37 && b[i + 1] === 80 && b[i + 2] === 68 && b[i + 3] === 68 && b[i + 4] === 70 && b[i + 5] === 45) { at = i; break; }
    }
    if (at < 0) return b;
    var end = at + 6;
    while (end < limit && b[end] !== 10 && b[end] !== 13) end++;
    if (end === limit) return b;
    // Keep the header line's byte length so existing xref offsets remain valid.
    var fixed = b.slice(), versionLength = end - (at + 6);
    fixed.set([37, 80, 68, 70, 45], at); // %PDF-
    fixed.copyWithin(at + 5, at + 6, end);
    for (var j = at + 5 + versionLength; j <= end; j++) fixed[j] = 10;
    return fixed;
  }
  Object.assign(TOOLS, {
    "add-page-numbers": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return loadPdf(f[0]).then(function (r) { var ps = r.d.getPages(); ps.forEach(function (p, i) { p.drawText(String(i + 1), { x: p.getSize().width / 2 - 8, y: 16, size: 11 }); }); return r.d.save().then(function (b) { return toPdf(b, "numbered.pdf"); }); }); } },
    "header-and-footer": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "text", label: "Header text", type: "text", def: "Prism File Hero" }],
      run: function (f, o) { return loadPdf(f[0]).then(function (r) { var ps = r.d.getPages(), n = ps.length, txt = o.text || " "; ps.forEach(function (p, i) { var w = p.getSize().width, h = p.getSize().height; p.drawText(txt, { x: w / 2 - txt.length * 2.6, y: h - 20, size: 9 }); p.drawText("Page " + (i + 1) + " of " + n, { x: w / 2 - 20, y: 14, size: 9 }); }); return r.d.save().then(function (b) { return toPdf(b, "stamped.pdf"); }); }); } },
    "watermark": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "text", label: "Watermark text", type: "text", def: "DRAFT" }],
      run: function (f, o) { return loadPdf(f[0]).then(function (r) { var t = (o.text || "DRAFT").toUpperCase(); r.d.getPages().forEach(function (p) { var s = p.getSize(); p.drawText(t, { x: s.width / 2 - t.length * 17, y: s.height / 2, size: 54, opacity: 0.16, rotate: r.L.degrees(30) }); }); return r.d.save().then(function (b) { return toPdf(b, "watermarked.pdf"); }); }); } },
    "add-stamp-badge": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "word", label: "Stamp", type: "select", def: "APPROVED", choices: [["APPROVED", "Approved"], ["CONFIDENTIAL", "Confidential"], ["PAID", "Paid"], ["DRAFT", "Draft"]] }],
      run: function (f, o) { return loadPdf(f[0]).then(function (r) { var t = o.word || "APPROVED"; r.d.getPages().forEach(function (p) { var s = p.getSize(); p.drawText(t, { x: 40, y: s.height - 90, size: 30, color: r.L.rgb(0.78, 0.06, 0.18), rotate: r.L.degrees(-14) }); }); return r.d.save().then(function (b) { return toPdf(b, "stamped.pdf"); }); }); } },
    "delete-pages": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "range", label: "Pages to delete", type: "text", def: "", hint: "e.g. 2, 4-5" }],
      run: function (f, o) { return loadPdf(f[0]).then(function (r) { var n = r.d.getPageCount(), idx = parseRange(o.range, n); if (idx.length === n) throw new Error("Cannot delete every page - a PDF must keep at least one page"); idx.sort(function (a, b) { return b - a; }).forEach(function (i) { r.d.removePage(i); }); return r.d.save().then(function (b) { return toPdf(b, "trimmed.pdf"); }); }); } },
    "extract-pages": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "range", label: "Pages to keep", type: "text", def: "1", hint: "e.g. 1-3, 5" }],
      run: function (f, o) { return loadPdf(f[0]).then(function (r) { var n = r.d.getPageCount(), idx = parseRange(o.range, n); if (!idx.length) throw new Error("No valid pages selected - enter page numbers from 1 to " + n); return r.L.PDFDocument.create().then(function (out) { return out.copyPages(r.d, idx).then(function (ps) { ps.forEach(function (p) { out.addPage(p); }); return out.save(); }).then(function (b) { return toPdf(b, "extracted.pdf"); }); }); }); } },
    "reorder-pages": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "order", label: "New order", type: "text", def: "", hint: "e.g. 3,1,2 (must list every page once; blank = reverse)" }],
      run: function (f, o) { return loadPdf(f[0]).then(function (r) { var n = r.d.getPageCount(), idx = (o.order && o.order.trim()) ? parseOrder(o.order, n) : Array.from({ length: n }, function (_, i) { return n - 1 - i; }); return r.L.PDFDocument.create().then(function (out) { return out.copyPages(r.d, idx).then(function (ps) { ps.forEach(function (p) { out.addPage(p); }); return out.save(); }).then(function (b) { return toPdf(b, "reordered.pdf"); }); }); }); } },
    "repair-pdf": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return pdfLib().then(function (L) { return bytes(f[0]).then(function (b) { return loadForRebuild(L, repairMalformedHeader(b), "PDF repair"); }).then(function (d) { return d.save({ useObjectStreams: false }).then(function (b) { return toPdf(b, "repaired.pdf"); }); }); }); } },
    "multi-page-layout": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "per", label: "Pages per sheet", type: "select", def: "2", choices: [["2", "2-up"], ["4", "4-up"], ["9", "9-up"]] }],
      run: function (f, o) { return pdfLib().then(function (L) { return bytes(f[0]).then(function (b) { return loadForRebuild(L, b, "This tool").then(function (src) { var n = src.getPageCount(); return L.PDFDocument.create().then(function (out) { return out.embedPdf(b, Array.from({ length: n }, function (_, i) { return i; })).then(function (emb) { var per = +o.per || 2, g = nUpGrid(per), W = 595.28, H = 841.89, m = 16, cw = (W - m * (g.cols + 1)) / g.cols, ch = (H - m * (g.rows + 1)) / g.rows; for (var s = 0; s < n; s += per) { var sheet = out.addPage([W, H]); for (var k = 0; k < per && (s + k) < n; k++) { var col = k % g.cols, rw = Math.floor(k / g.cols), e = emb[s + k], sc = Math.min(cw / e.width, ch / e.height), dw = e.width * sc, dh = e.height * sc, cx = m + col * (cw + m), cy = H - m - (rw + 1) * ch - rw * 0; sheet.drawPage(e, { x: cx + (cw - dw) / 2, y: cy + (ch - dh) / 2, width: dw, height: dh }); } } return out.save(); }).then(function (bb) { return toPdf(bb, "n-up.pdf"); }); }); }); }); }); } },
    "pdf-to-markdown": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return pdfJs().then(function (js) { return bytes(f[0]).then(function (b) { return js.getDocument({ data: b }).promise; }).then(function (doc) { var md = "", n = 1; function page() { if (n > doc.numPages) return Promise.resolve(); md += "\n\n## Page " + n + "\n\n"; return doc.getPage(n++).then(function (p) { return p.getTextContent(); }).then(function (tc) { md += tc.items.map(function (i) { return i.str; }).join(" ") + "\n"; return page(); }); } return page().then(function () { return [{ blob: new Blob([md.trim() + "\n"], { type: "text/markdown" }), name: "document.md" }]; }); }); }); } }
  });

  // Third wave: completes the Optimize family. crop is pure pdf-lib; the visual
  // tools render each page through pdf.js, filter the pixels, and re-embed as images.
  function invertPixels(d) { for (var i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } }
  function scannerPixels(d) {
    for (var i = 0; i < d.length; i += 4) {
      var g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      var v = g > 190 ? 255 : Math.max(0, Math.min(255, (g - 128) * 1.7 + 128));
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  }
  function renderPageFiltered(doc, n, filter, quality, out, maxW) {
    return doc.getPage(n).then(function (p) {
      var vp0 = p.getViewport({ scale: 1 });
      var sc = Math.min(1, (maxW || 1000) / Math.max(1, vp0.width));
      var vp = p.getViewport({ scale: sc });
      var c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(vp.width)); c.height = Math.max(1, Math.ceil(vp.height));
      var ctx = c.getContext("2d");
      return p.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
        if (filter) { var img = ctx.getImageData(0, 0, c.width, c.height); filter(img.data); ctx.putImageData(img, 0, 0); }
        return new Promise(function (rr) { c.toBlob(function (b) { rr(b); }, "image/jpeg", quality || 0.85); });
      }).then(function (blob) { return blob.arrayBuffer(); }).then(function (ab) {
        return out.embedJpg(new Uint8Array(ab)).then(function (e) { var pg = out.addPage([c.width, c.height]); pg.drawImage(e, { x: 0, y: 0, width: c.width, height: c.height }); });
      });
    });
  }
  function renderToImagePdf(f, filter, quality, outName, maxW) {
    return Promise.all([pdfJs(), pdfLib()]).then(function (r) {
      var js = r[0], L = r[1];
      return bytes(f[0]).then(function (b) { return js.getDocument({ data: b }).promise; }).then(function (doc) {
        return L.PDFDocument.create().then(function (out) {
          var seq = Promise.resolve();
          for (var n = 1; n <= doc.numPages; n++) (function (n) { seq = seq.then(function () { return renderPageFiltered(doc, n, filter, quality, out, maxW); }); })(n);
          return seq.then(function () { return out.save(); }).then(function (b) { return toPdf(b, outName); });
        });
      });
    });
  }
  Object.assign(TOOLS, {
    "crop-and-resize": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "margin", label: "Trim from each edge", type: "text", def: "36", hint: "points · 72 = 1 inch" }],
      run: function (f, o) { return loadPdf(f[0]).then(function (r) {
        var m = Math.max(0, parseInt(o.margin, 10) || 0);
        r.d.getPages().forEach(function (p) { var bx = p.getMediaBox(), w = bx.width - 2 * m, h = bx.height - 2 * m; if (w <= 0 || h <= 0) return; p.setMediaBox(bx.x + m, bx.y + m, w, h); p.setCropBox(bx.x + m, bx.y + m, w, h); });
        return r.d.save().then(function (b) { return toPdf(b, "cropped.pdf"); }); }); } },
    "invert-colors": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return renderToImagePdf(f, invertPixels, 0.9, "inverted.pdf", 1000); } },
    "scanner-paper-look": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return renderToImagePdf(f, scannerPixels, 0.92, "scanned.pdf", 1200); } },
    "remove-blank-pages": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return Promise.all([pdfJs(), pdfLib()]).then(function (r) {
        var js = r[0], L = r[1], buf, marks;
        return bytes(f[0]).then(function (b) { buf = b; return js.getDocument({ data: b.slice(0) }).promise; }).then(function (doc) {
          marks = new Array(doc.numPages); var seq = Promise.resolve();
          for (var n = 1; n <= doc.numPages; n++) (function (n) {
            seq = seq.then(function () { return doc.getPage(n).then(function (p) {
              var vp0 = p.getViewport({ scale: 1 }), sc = Math.min(1, 500 / Math.max(1, vp0.width)), vp = p.getViewport({ scale: sc });
              var c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(vp.width)); c.height = Math.max(1, Math.ceil(vp.height));
              var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
              return p.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
                var d = ctx.getImageData(0, 0, c.width, c.height).data, dark = 0;
                for (var i = 0; i < d.length; i += 4) { if (d[i] < 140 && d[i + 1] < 140 && d[i + 2] < 140 && ++dark > 6) break; }
                marks[n - 1] = dark > 6;
              });
            }); });
          })(n);
          return seq;
        }).then(function () { return loadForRebuild(L, buf, "Remove blank pages").then(function (src) {
          var keep = []; for (var i = 0; i < src.getPageCount(); i++) { if (marks[i] !== false) keep.push(i); } if (!keep.length) keep = [0];
          return L.PDFDocument.create().then(function (out) { return out.copyPages(src, keep).then(function (ps) { ps.forEach(function (p) { out.addPage(p); }); return out.save(); }).then(function (b) { return toPdf(b, "no-blanks.pdf"); }); });
        }); });
      }); } }
  });

  // Fourth wave: Security-family tools that run purely on pdf-lib / pdf.js.
  function saveDoc(L, d, name) {
    return d.save({ useObjectStreams: true }).catch(function () {
      var n = d.getPageCount();
      return L.PDFDocument.create().then(function (clean) {
        return clean.copyPages(d, Array.from({ length: n }, function (_, i) { return i; })).then(function (ps) { ps.forEach(function (p) { clean.addPage(p); }); return clean.save({ useObjectStreams: true }); });
      });
    }).then(function (b) { return toPdf(b, name); });
  }
  // pdf.js can decrypt a standard security handler; pdf-lib cannot, so a truly
  // password-locked file is rebuilt as page images (text becomes raster).
  function rasterizeUnlock(js, L, file, pw) {
    return bytes(file).then(function (b) { return js.getDocument(pw ? { data: b, password: pw } : { data: b }).promise; }).then(function (doc) {
      return L.PDFDocument.create().then(function (out) { var seq = Promise.resolve();
        for (var n = 1; n <= doc.numPages; n++) (function (n) { seq = seq.then(function () { return doc.getPage(n).then(function (p) {
          var ov = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: 2 }); var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height)); var ctx = c.getContext("2d");
          return p.render({ canvasContext: ctx, viewport: vp }).promise.then(function () { return new Promise(function (res) { c.toBlob(function (bl) { res(bl); }, "image/jpeg", 0.95); }); }).then(function (bl) { return bl.arrayBuffer(); }).then(function (ab) { return out.embedJpg(new Uint8Array(ab)).then(function (img) { var np = out.addPage([ov.width, ov.height]); np.drawImage(img, { x: 0, y: 0, width: ov.width, height: ov.height }); }); });
        }); }); })(n);
        return seq.then(function () { return out.save({ useObjectStreams: true }); }).then(function (b2) { return toPdf(b2, "unlocked.pdf"); });
      });
    });
  }
  Object.assign(TOOLS, {
    "flatten-pdf": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return loadPdf(f[0]).then(function (r) { var L = r.L, d = r.d, N = L.PDFName;
        // If pdf-lib cannot bake the appearances, nothing here may delete the widgets. An unsigned
        // /Sig field alone makes flatten() throw, and the old code swallowed that and stripped
        // /AcroForm and every /Widget anyway — filled values gone, file handed back as a success.
        // The app side shares a real appearance baker; this one refuses.
        try { d.getForm().flatten(); } catch (e) {
          throw new Error("This form has fields that cannot be baked into the page (often an unsigned signature field). Flattening it here would erase the filled values, so the file was left unchanged.");
        }
        try { if (d.catalog.has(N.of("AcroForm"))) d.catalog.delete(N.of("AcroForm")); } catch (e) {}
        d.getPages().forEach(function (page) { try {
          var ref = page.node.get(N.of("Annots")); if (!ref) return; var annots = d.context.lookup(ref);
          if (annots instanceof L.PDFArray) { var keep = []; for (var i = 0; i < annots.size(); i++) { var it = annots.get(i); var dict = d.context.lookup(it);
            if (dict instanceof L.PDFDict) { var st = dict.get(N.of("Subtype")); if (!(st && st.toString() === "/Widget")) keep.push(it); } else keep.push(it); }
            if (!keep.length) page.node.delete(N.of("Annots")); else if (keep.length !== annots.size()) page.node.set(N.of("Annots"), d.context.obj(keep));
          }
        } catch (e) {} });
        return saveDoc(L, d, "flattened.pdf"); }); } },
    "sanitize-pdf": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return loadPdf(f[0]).then(function (r) { var L = r.L, d = r.d, N = L.PDFName, cat = d.catalog;
        ["OpenAction", "AA", "JavaScript", "JS", "Launch", "URI", "EmbeddedFiles", "AF", "Metadata", "PieceInfo", "SpiderInfo"].forEach(function (k) { try { cat.delete(N.of(k)); } catch (e) {} });
        try { d.getForm().getFields().forEach(function (field) { try { field.acroField.dict.delete(N.of("AA")); field.acroField.dict.delete(N.of("A")); } catch (e) {} }); } catch (e) {}
        try { var nr = cat.get(N.of("Names")); if (nr) { var nd = d.context.lookup(nr); if (nd instanceof L.PDFDict) { nd.delete(N.of("JavaScript")); nd.delete(N.of("EmbeddedFiles")); } cat.delete(N.of("Names")); } } catch (e) {}
        try { d.setTitle(""); d.setAuthor(""); d.setSubject(""); d.setKeywords([]); d.setProducer(""); d.setCreator(""); } catch (e) {}
        d.getPages().forEach(function (page) { try {
          page.node.delete(N.of("AA")); page.node.delete(N.of("AF")); page.node.delete(N.of("Metadata")); page.node.delete(N.of("PieceInfo"));
          var ref = page.node.get(N.of("Annots")); if (!ref) return; var annots = d.context.lookup(ref);
          if (annots instanceof L.PDFArray) { var keep = []; for (var i = 0; i < annots.size(); i++) { var it = annots.get(i); var dict = d.context.lookup(it);
            if (dict instanceof L.PDFDict) { var st = dict.get(N.of("Subtype")), ar = dict.get(N.of("A")), ad = ar ? d.context.lookup(ar) : null, at = (ad instanceof L.PDFDict) && ad.get(N.of("S")) ? ad.get(N.of("S")).toString() : null;
              try { dict.delete(N.of("AA")); if (at === "/JavaScript" || at === "/Launch") dict.delete(N.of("A")); } catch (e) {}
              var isLink = (st && st.toString() === "/Link") || at === "/URI" || at === "/Launch" || at === "/GoToR"; if (isLink) continue;
              keep.push(it);
            } else keep.push(it); }
            if (!keep.length) page.node.delete(N.of("Annots")); else if (keep.length !== annots.size()) page.node.set(N.of("Annots"), d.context.obj(keep));
          }
        } catch (e) {} });
        return saveDoc(L, d, "sanitized.pdf"); }); } },
    "auto-rotate-pages": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return loadPdf(f[0]).then(function (r) { r.d.getPages().forEach(function (p) { var s = p.getSize(); if (s.width > s.height * 1.1) p.setRotation(r.L.degrees((p.getRotation().angle + 90) % 360)); }); return r.d.save().then(function (b) { return toPdf(b, "auto-rotated.pdf"); }); }); } },
    "unlock-pdf": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "password", label: "Password", type: "password", def: "", hint: "blank = open it but it won't let you edit" }],
      run: function (f, o) { var pw = o.password || "";
        return Promise.all([pdfJs(), pdfLib()]).then(function (rr) { var js = rr[0], L = rr[1];
          if (pw) return rasterizeUnlock(js, L, f[0], pw);
          return bytes(f[0]).then(function (b) { return L.PDFDocument.load(b).then(function (d) { return d.save().then(function (bb) { return toPdf(bb, "unlocked.pdf"); }); }); }).catch(function (err) {
            if (err && (/ncrypt/i.test(err.message || "") || /ncrypt/i.test(err.name || ""))) return rasterizeUnlock(js, L, f[0], "");
            throw err; });
        }); } }
  });

  // Fifth wave: extract the actual embedded raster images (not page snapshots).
  function rgbaFromImg(img) {
    var w = img.width, h = img.height, d = img.data;
    if (!d || !w || !h) return null;
    if (d.length === w * h * 4) return new ImageData(new Uint8ClampedArray(d), w, h);
    var out = new Uint8ClampedArray(w * h * 4);
    if (d.length === w * h * 3) { for (var i = 0, j = 0; i < w * h; i++) { out[j++] = d[i * 3]; out[j++] = d[i * 3 + 1]; out[j++] = d[i * 3 + 2]; out[j++] = 255; } return new ImageData(out, w, h); }
    if (d.length === w * h) { for (var i = 0, j = 0; i < w * h; i++) { var g = d[i]; out[j++] = g; out[j++] = g; out[j++] = g; out[j++] = 255; } return new ImageData(out, w, h); }
    return null;
  }
  function imageBlobFromObj(obj) {
    return new Promise(function (res) {
      var c = document.createElement("canvas");
      if (obj.bitmap) { c.width = obj.width; c.height = obj.height; c.getContext("2d").drawImage(obj.bitmap, 0, 0); return c.toBlob(function (b) { res(b); }, "image/png"); }
      var id = rgbaFromImg(obj); if (!id) return res(null);
      c.width = obj.width; c.height = obj.height; c.getContext("2d").putImageData(id, 0, 0); c.toBlob(function (b) { res(b); }, "image/png");
    });
  }
  function pageImageObject(page, name) {
    var objs = typeof name === "string" && name.indexOf("g_") === 0 ? page.commonObjs : page.objs;
    return new Promise(function (resolve, reject) {
      // pdf.js creates a pending callback for unknown objects and may never resolve it.
      var timer = setTimeout(function () {
        try { resolve(objs.has(name) ? objs.get(name) : null); } catch (err) { reject(err); }
      }, 5000);
      function done(obj) { clearTimeout(timer); resolve(obj); }
      try {
        if (objs.has(name)) return done(objs.get(name));
        objs.get(name, done);
      } catch (err) { clearTimeout(timer); reject(err); }
    });
  }
  Object.assign(TOOLS, {
    "extract-images": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return Promise.all([pdfJs(), jszip()]).then(function (r) { var js = r[0], Z = r[1], OPS = js.OPS;
        return bytes(f[0]).then(function (b) { return js.getDocument({ data: b }).promise; }).then(function (doc) {
          var zip = new Z(), count = 0, seq = Promise.resolve();
          for (var n = 1; n <= doc.numPages; n++) (function (n) { seq = seq.then(function () { return doc.getPage(n).then(function (page) {
            var vp = page.getViewport({ scale: 1 }); var c = document.createElement("canvas"); c.width = Math.max(1, vp.width | 0); c.height = Math.max(1, vp.height | 0);
            // Rendering first forces pdf.js to decode and cache the page's image objects.
            return page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise.then(function () { return page.getOperatorList(); }).then(function (ol) {
              var chain = Promise.resolve();
              for (var i = 0; i < ol.fnArray.length; i++) (function (fn, args) {
                if (fn === OPS.paintImageXObject && args && args[0] != null) { var name = args[0];
                  chain = chain.then(function () { return pageImageObject(page, name); })
                    .then(function (obj) { if (!obj) return; return imageBlobFromObj(obj).then(function (bl) { if (bl) zip.file("image-" + String(++count).padStart(3, "0") + ".png", bl); }); });
                }
              })(ol.fnArray[i], ol.argsArray[i]);
              return chain; });
          }); }); })(n);
          return seq.then(function () { return doc.destroy().catch(function () {}); }).then(function () { if (!count) throw new Error("No embedded images found in this PDF"); return zip.generateAsync({ type: "blob" }); }).then(function (z) { return [{ blob: z, name: "images.zip" }]; });
        }); }); } }
  });

  // Sixth wave: Word/Excel output and encryption, reusing the app's libraries.
  Object.assign(TOOLS, {
    "pdf-to-word": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return Promise.all([pdfJs(), docxLib()]).then(function (r) { var js = r[0], D = r[1];
        return bytes(f[0]).then(function (b) { return js.getDocument({ data: b }).promise; }).then(function (doc) {
          var children = [], n = 1;
          function page() { if (n > doc.numPages) return Promise.resolve(); var i = n++;
            return doc.getPage(i).then(function (p) { return p.getTextContent(); }).then(function (tc) {
              var items = tc.items, lines = [], cur = "", lastY = null;
              items.forEach(function (it) { if (!it || typeof it.str !== "string") return; var y = it.transform ? Math.round(it.transform[5]) : null;
                if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) { if (cur.trim()) lines.push(cur.trim()); cur = it.str; } else cur += (cur ? " " : "") + it.str;
                if (y !== null) lastY = y; if (it.hasEOL) { if (cur.trim()) lines.push(cur.trim()); cur = ""; lastY = null; } });
              if (cur.trim()) lines.push(cur.trim());
              if (doc.numPages > 1) children.push(new D.Paragraph({ text: "Page " + i, heading: D.HeadingLevel.HEADING_2, spacing: { before: 200, after: 100 } }));
              lines.forEach(function (line) { children.push(new D.Paragraph({ children: [new D.TextRun(line)], spacing: { after: 80 } })); });
              return page(); }); }
          return page().then(function () { if (!children.length) children.push(new D.Paragraph({ children: [new D.TextRun("")] }));
            return D.Packer.toBlob(new D.Document({ sections: [{ properties: {}, children: children }] })); }).then(function (blob) { return [{ blob: blob, name: "document.docx" }]; });
        }); }); } },
    "pdf-to-excel": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return financialTools().then(function (P) { return P.genericPdfToXlsx(f[0]).then(finOut); }); } },
    "protect-pdf": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "password", label: "Password", type: "password", def: "", hint: "used to open the file" }],
      run: function (f, o) { var pw = o.password || ""; if (!pw) throw new Error("Enter a password first");
        return Promise.all([pdfEncrypt(), loadPdf(f[0])]).then(function (r) { var encPDF = r[0], rr = r[1];
          return rr.d.save({ useObjectStreams: true }).then(function (bytes) { return encPDF(bytes, pw, pw); }).then(function (out) {
            var u8 = out instanceof Uint8Array ? out : new Uint8Array(out); return [{ blob: new Blob([u8], { type: "application/pdf" }), name: "protected.pdf" }]; }); }); } }
  });

  // Seventh wave: real redaction and the ledger checks, ported from
  // services/reconciliationService.ts + ledgerGuard.ts. Both are pure arithmetic;
  // no libraries beyond pdf.js/pdf-lib and no backend.
  function parseMoney(str) {
    if (typeof str === "number") return str;
    if (!str || typeof str !== "string") return 0;
    var clean = str.replace(/[R$£€\s,]/g, "").replace(/\*/g, "");
    if (clean.startsWith("(") && clean.endsWith(")")) clean = "-" + clean.substring(1, clean.length - 1);
    var neg = false, lower = clean.toLowerCase();
    if (lower.endsWith("dr")) { neg = true; clean = clean.slice(0, -2); }
    else if (lower.endsWith("cr")) { clean = clean.slice(0, -2); }
    else if (clean.startsWith("-")) { neg = true; clean = clean.slice(1); }
    else if (clean.endsWith("-")) { neg = true; clean = clean.slice(0, -1); }
    var num = parseFloat(clean); if (!Number.isFinite(num)) return 0;
    return neg ? -Math.abs(num) : Math.abs(num);
  }
  function normKey(k) { return String(k).toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, ""); }
  function findKey(keys, targets) { return keys.find(function (k) { return targets.indexOf(normKey(k)) >= 0; }) || ""; }
  function nearly(a, b) { return Math.abs(a - b) < 0.02; }
  function isOpeningRow(r) { var t = JSON.stringify(r).toLowerCase(); return t.indexOf("opening") >= 0 || t.indexOf("brought forward") >= 0; }
  function isClosingRow(r) { var t = JSON.stringify(r).toLowerCase(); return t.indexOf("closing") >= 0 || t.indexOf("carried forward") >= 0; }
  function isInfoRow(r) { var t = JSON.stringify(r).toLowerCase(); return t.indexOf("summary") >= 0 || t.indexOf("total charges") >= 0; }
  function reconcileBank(rows, openingStr) {
    var running = parseMoney(openingStr), keys = Object.keys(rows[0]);
    var debitKey = findKey(keys, ["debit", "debits", "debiet", "uit", "withdrawals", "withdrawal"]);
    var creditKey = findKey(keys, ["credit", "credits", "krediet", "deposit", "deposits"]);
    var feeKey = findKey(keys, ["fee", "fees", "charge", "charges"]);
    var amountKey = findKey(keys, ["amount", "geld", "bedrag"]);
    var balanceKey = findKey(keys, ["balance", "saldo"]) || "Balance";
    return rows.map(function (row) {
      var rec = Object.assign({}, row), stated = parseMoney(row[balanceKey] || "0");
      if (isOpeningRow(row) || isClosingRow(row) || isInfoRow(row)) { rec.Amount = 0; rec._math_reconciled = true; rec.Direction = ""; if (stated !== 0) running = stated; return rec; }
      var debit = parseMoney(row[debitKey] || "0"), credit = parseMoney(row[creditKey] || "0"), fee = parseMoney(row[feeKey] || "0"), net = null, ok = false;
      if (debitKey || creditKey) {
        var a1 = +(credit - debit - fee).toFixed(2); if (nearly(running + a1, stated)) { net = a1; ok = true; }
        if (!ok) { var a2 = +(credit - debit).toFixed(2); if (nearly(running + a2, stated)) { net = a2; ok = true; } }
        if (!ok && fee > 0 && debit === 0 && credit === 0) { var a3 = -Math.abs(fee); if (nearly(running + a3, stated)) { net = +a3.toFixed(2); ok = true; } }
      }
      if (!ok && amountKey) { var raw = row[amountKey], signed = /[-(]|\bdr\b|\bcr\b/i.test(String(raw)) || parseMoney(raw) < 0, abs = Math.abs(parseMoney(raw));
        if (signed) net = +(parseMoney(raw) - Math.abs(fee)).toFixed(2); else { var sp = running + abs - Math.abs(fee), sn = running - abs - Math.abs(fee); net = +(((Math.abs(sp - stated) <= Math.abs(sn - stated)) ? +1 : -1) * abs - Math.abs(fee)).toFixed(2); }
        if (net !== null && nearly(running + net, stated)) ok = true; }
      if (!ok || net === null) { net = +(stated - running).toFixed(2); ok = false;
        rec._math_error = "Amount not independently reconciled: derived " + net.toFixed(2) + " from the balance movement instead of matching a stated amount.";
        if (debit > 0 && credit === 0 && net > 0) rec._math_error = "Debit row but balance increased by " + net;
        if (credit > 0 && debit === 0 && net < 0) rec._math_error = "Credit row but balance decreased by " + net; }
      rec.Amount = +net.toFixed(2); rec._math_reconciled = ok; rec.Direction = net >= 0 ? "In" : "Out"; running = stated; return rec;
    });
  }
  function parseCSV(text) {
    text = text.replace(/\r\n?/g, "\n"); var rows = [], row = [], field = "", q = false;
    for (var i = 0; i < text.length; i++) { var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { row.push(field); field = ""; }
      else if (ch === "\n") { row.push(field); field = ""; if (row.some(function (x) { return x !== ""; })) rows.push(row); row = []; }
      else field += ch; }
    if (field !== "" || row.length) { row.push(field); if (row.some(function (x) { return x !== ""; })) rows.push(row); }
    if (!rows.length) return []; var hdr = rows[0].map(function (h) { return h.trim(); });
    return rows.slice(1).map(function (r) { var o = {}; hdr.forEach(function (h, idx) { o[h] = r[idx] !== undefined ? r[idx] : ""; }); return o; });
  }
  function toCSV(rows) { if (!rows.length) return ""; var keys = []; rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); }); }); var esc = function (v) { v = v == null ? "" : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; return keys.map(esc).join(",") + "\n" + rows.map(function (r) { return keys.map(function (k) { return esc(r[k]); }).join(","); }).join("\n"); }
  Object.assign(TOOLS, {
    "redact-pdf": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "terms", label: "Text to redact", type: "text", def: "", hint: "comma-separated words or phrases" }],
      run: function (f, o) { var terms = (o.terms || "").split(",").map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean);
        if (!terms.length) throw new Error("Enter at least one term to redact");
        return Promise.all([pdfJs(), pdfLib()]).then(function (r) { var js = r[0], L = r[1];
          return bytes(f[0]).then(function (b) { return js.getDocument({ data: b.slice(0) }).promise; }).then(function (doc) {
            return L.PDFDocument.create().then(function (out) { var seq = Promise.resolve(), hits = 0;
              for (var n = 1; n <= doc.numPages; n++) (function (n) { seq = seq.then(function () { return doc.getPage(n).then(function (p) {
                var vp = p.getViewport({ scale: 2 }); var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height)); var ctx = c.getContext("2d");
                return p.render({ canvasContext: ctx, viewport: vp }).promise.then(function () { return p.getTextContent(); }).then(function (tc) {
                  tc.items.forEach(function (it) { if (!it || typeof it.str !== "string") return; var s = it.str.toLowerCase();
                    if (!terms.some(function (t) { return s.indexOf(t) >= 0; })) return; hits++;
                    var tx = it.transform[4], ty = it.transform[5], w = it.width || 0, h = it.height || 12, rc = vp.convertToViewportRectangle([tx, ty, tx + w, ty + h]);
                    ctx.fillStyle = "#000"; ctx.fillRect(Math.min(rc[0], rc[2]) - 1, Math.min(rc[1], rc[3]) - 1, Math.abs(rc[2] - rc[0]) + 2, Math.abs(rc[3] - rc[1]) + 2); });
                }).then(function () { return new Promise(function (res) { c.toBlob(function (bl) { res(bl); }, "image/jpeg", 0.9); }); }).then(function (bl) { return bl.arrayBuffer(); }).then(function (ab) { return out.embedJpg(new Uint8Array(ab)).then(function (img) { var np = out.addPage([c.width, c.height]); np.drawImage(img, { x: 0, y: 0, width: c.width, height: c.height }); }); });
              }); }); })(n);
              return seq.then(function () { if (!hits) throw new Error("No matching text found in this PDF"); return out.save({ useObjectStreams: true }); }).then(function (b2) { return toPdf(b2, "redacted.pdf"); }); });
          }); }); } },
    "ledger-guard": { accept: ".csv,text/csv", multi: false, min: 1,
      opts: [{ key: "opening", label: "Opening balance", type: "text", def: "", hint: "leave blank to infer from the first row" }],
      run: function (f, o) { return f[0].text().then(function (txt) { var rows = parseCSV(txt); if (!rows.length) throw new Error("CSV is empty");
        var keys = Object.keys(rows[0]), balKey = findKey(keys, ["balance", "saldo"]) || "Balance";
        var supplied = (o.opening == null ? "" : String(o.opening)).trim(), opening, openingNote = "";
        if (supplied === "") {
          var dKey = findKey(keys, ["debit", "debits", "debiet", "uit", "withdrawals", "withdrawal"]), cKey = findKey(keys, ["credit", "credits", "krediet", "deposit", "deposits"]), fKey = findKey(keys, ["fee", "fees", "charge", "charges"]), aKey = findKey(keys, ["amount", "geld", "bedrag"]);
          var firstBal = parseMoney(rows[0][balKey] || "0"), move = null;
          if (dKey || cKey) move = +(parseMoney(rows[0][cKey] || "0") - parseMoney(rows[0][dKey] || "0") - parseMoney(rows[0][fKey] || "0")).toFixed(2);
          else if (aKey) move = +(parseMoney(rows[0][aKey] || "0") - Math.abs(parseMoney(rows[0][fKey] || "0"))).toFixed(2);
          if (move === null) opening = 0; else { opening = +(firstBal - move).toFixed(2); openingNote = " (inferred from the first row; enter it to verify independently)"; }
        } else opening = parseMoney(supplied);
        var rec = reconcileBank(rows, String(opening));
        var sum = 0; rec.forEach(function (r) { sum += parseMoney(r.Amount) || 0; });
        var last = rec[rec.length - 1], lastBal = last ? parseMoney(last[balKey]) : opening, expected = +(opening + sum).toFixed(2);
        var lineErrors = rec.filter(function (r) { return r._math_error; }).map(function (r) { return (r.Date ? r.Date + ": " : "") + (r.Description ? r.Description + " - " : "") + r._math_error; });
        var badRows = rec.filter(function (r) { return r._math_reconciled === false || r._math_error; }).length;
        var issues = lineErrors.slice();
        if (Math.abs(expected - lastBal) > 0.05) issues.push("Flow conservation: opening(" + opening.toFixed(2) + ") + sum(" + sum.toFixed(2) + ") = " + expected.toFixed(2) + " but reported closing is " + lastBal.toFixed(2) + ". Diff " + Math.abs(expected - lastBal).toFixed(2));
        // Same rule as services/ledgerGuard.ts: any failed balance identity blocks export, no ratio threshold.
        var hasFlowIssue = issues.some(function (i) { return i.indexOf("Flow conservation") === 0; });
        var status = "OK"; if (issues.length) status = (hasFlowIssue || badRows > 0) ? "BLOCKED" : "WARN";
        var report = "PRISM LEDGER GUARD\n===================\nStatus: " + status + "\nRows checked: " + rec.length + "\nOpening balance: " + opening.toFixed(2) + openingNote + "\nSum of movements: " + sum.toFixed(2) + "\nExpected closing: " + expected.toFixed(2) + "\nReported closing: " + lastBal.toFixed(2) + "\nBad rows: " + badRows + "\n\nIssues:\n" + (issues.length ? issues.map(function (i) { return "- " + i; }).join("\n") : "- none, the ledger balances from opening to closing") + "\n";
        // A BLOCKED ledger has unproven rows, so the annotated CSV would be a
        // spreadsheet of invented amounts. Only the report goes out; the rows stay where they are.
        var outs = [{ blob: new Blob([report], { type: "text/plain" }), name: "ledger-report.txt" }];
        if (status !== "BLOCKED") outs.push({ blob: new Blob([toCSV(rec)], { type: "text/csv" }), name: "ledger-annotated.csv" });
        return outs; }); } },
    "bank-statement-to-xlsx": { accept: ".pdf,application/pdf", multi: false, min: 1,
      opts: [{ key: "opening", label: "Opening balance (optional)", type: "text", def: "", hint: "only if the statement does not state it" },
        { key: "mode", label: "Export mode", type: "select", def: "validated", choices: [["validated", "Checked spreadsheet"], ["draft", "Draft (not checked)"]] }],
      run: function (f, o) { return financialTools().then(function (P) {
        return P.bankStatementToXlsx(f[0], { openingBalance: o.opening || undefined, mode: o.mode || "validated" }).then(finOut); }); } },
    "portfolio-statements": { accept: ".pdf,application/pdf", multi: false, min: 1,
      run: function (f) { return financialTools().then(function (P) { return P.portfolioStatementsToXlsx(f[0]).then(finOut); }); } }
  });

  var tessP = null;
  function tessLib() { if (!tessP) tessP = window.Tesseract ? Promise.resolve(window.Tesseract) : loadScript(B + "assets/vendor/tesseract.min.js").then(function () { return window.Tesseract; }); return tessP; }
  // Same-origin vendored OCR assets (scripts/vendor-ocr-assets.mjs) so OCR runs OFFLINE, not from
  // the jsdelivr CDN. A missing file 404s and surfaces loudly rather than silently fetching.
  var OCR_OPTS = { workerPath: B + "assets/vendor/tesseract/tesseract-worker.min.js", corePath: B + "assets/vendor/tesseract/core", langPath: B + "assets/vendor/tesseract/langdata" };
  function tessWords(data) {
    if (data && data.words && data.words.length) return data.words;
    var ws = [];
    try { (data && data.blocks || []).forEach(function (b) { (b.paragraphs || []).forEach(function (p) { (p.lines || []).forEach(function (l) { (l.words || []).forEach(function (w) { ws.push(w); }); }); }); }); } catch (e) {}
    return ws;
  }
  Object.assign(TOOLS, {
    "ocr-to-markdown": { accept: ".pdf,application/pdf,image/jpeg,image/png", multi: false, min: 1,
      run: function (f) { return Promise.all([pdfJs(), tessLib()]).then(function (r) { var js = r[0], T = r[1];
        return bytes(f[0]).then(function (b) { return js.getDocument({ data: b }).promise; }).then(function (doc) {
          return T.createWorker("eng", 1, OCR_OPTS).then(function (w) {
            var md = "", seq = Promise.resolve();
            for (var n = 1; n <= doc.numPages; n++) (function (n) { seq = seq.then(function () { return doc.getPage(n).then(function (p) {
              var vp = p.getViewport({ scale: 2 }); var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
              return p.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise.then(function () { return w.recognize(c); }).then(function (rec) { md += "\n\n## Page " + n + "\n\n" + ((rec.data.text || "").trim()) + "\n"; });
            }); }); })(n);
            return seq.then(function () { return w.terminate().catch(function () {}); }).then(function () { if (!md.trim()) throw new Error("OCR found no readable text on this page"); return [{ blob: new Blob([md.trim() + "\n"], { type: "text/markdown" }), name: "ocr.md" }]; });
          }); }); }); } },
    "ocr-to-searchable-pdf": { accept: ".pdf,application/pdf,image/jpeg,image/png", multi: false, min: 1,
      run: function (f) { return Promise.all([pdfJs(), pdfLib(), tessLib()]).then(function (rr) { var js = rr[0], L = rr[1], T = rr[2];
        return bytes(f[0]).then(function (b) { return js.getDocument({ data: b }).promise; }).then(function (doc) {
          return Promise.all([T.createWorker("eng", 1, OCR_OPTS), L.PDFDocument.create()]).then(function (p2) { var w = p2[0], out = p2[1];
            return out.embedFont(L.StandardFonts.Helvetica).then(function (HFONT) {
              var seq = Promise.resolve(), pagesSeen = 0;
              for (var n = 1; n <= doc.numPages; n++) (function (n) { seq = seq.then(function () { return doc.getPage(n).then(function (p) {
                var scale = 2, ov = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: scale });
                var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
                return p.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise
                  .then(function () { return w.recognize(c, {}, { blocks: true, text: true }); }).then(function (rec) { pagesSeen++; return { words: tessWords(rec.data) }; })
                  .then(function (res) { return new Promise(function (b2) { c.toBlob(function (bl) { b2(bl); }, "image/jpeg", 0.9); }).then(function (bl) { return bl.arrayBuffer(); }).then(function (ab) { return out.embedJpg(new Uint8Array(ab)).then(function (e) {
                    var np = out.addPage([ov.width, ov.height]); np.drawImage(e, { x: 0, y: 0, width: ov.width, height: ov.height });
                    res.words.forEach(function (wd) { if (!wd || !wd.bbox || !wd.text) return; np.drawText(wd.text, { x: wd.bbox.x0 / scale, y: ov.height - wd.bbox.y1 / scale, size: Math.max(1, (wd.bbox.y1 - wd.bbox.y0) / scale), font: HFONT, color: L.rgb(0, 0, 0), opacity: 0 }); });
                  }); }); });
              }); }); })(n);
              return seq.then(function () { return w.terminate().catch(function () {}); }).then(function () { if (!pagesSeen) throw new Error("OCR found no readable text on this page"); return out.save({ useObjectStreams: true }); }).then(function (b3) { return toPdf(b3, "searchable.pdf"); });
            }); });
        }); }); } }
  });


  function fallback(host, name) {
    host.innerHTML = "";
    var card = el("div", "tool-fallback");
    card.appendChild(el("p", "tool-fb-title", name + " is not ready yet"));
    card.appendChild(el("p", "tool-fb-body", "This tool has no working version right now."));
    host.appendChild(card);
  }

  function fileLabel(slug, cfg) {
    if (slug === "jpg-to-pdf") return "Select images";
    return cfg.multi ? "Select PDF files" : "Select PDF file";
  }

  function downloadLabel(name) {
    var n = String(name || "").toLowerCase();
    if (/\.xlsx?$/.test(n)) return "Download Excel file";
    if (/\.docx$/.test(n)) return "Download Word file";
    if (/\.csv$/.test(n)) return "Download CSV file";
    if (/\.zip$/.test(n)) return "Download ZIP file";
    if (/\.(jpe?g|png)$/.test(n)) return "Download image";
    if (/\.txt$/.test(n)) return "Download text file";
    if (/\.md$/.test(n)) return "Download Markdown file";
    return "Download PDF";
  }

  function pageCount(file) {
    // Page count needs the PDF itself; an image or a non-PDF shows nothing rather than a wrong number.
    if (!/\.pdf$/i.test(file.name)) return Promise.resolve(null);
    return pdfJs().then(function (p) {
      return file.arrayBuffer().then(function (buf) { return p.getDocument({ data: new Uint8Array(buf) }).promise; }).then(function (doc) {
        var n = doc.numPages; doc.destroy(); return n;
      });
    }).catch(function () { return null; });
  }

  function build(host, cfg, name, slug) {
    host.innerHTML = "";
    var action = host.getAttribute("data-action") || name;
    var wrap = el("div", "tool");

    // 1. Empty: one big button, the drop line, nothing else.
    var dz = el("div", "tool-empty");
    dz.setAttribute("role", "button"); dz.tabIndex = 0;
    var pick = el("button", "tool-pick", fileLabel(slug, cfg)); pick.type = "button";
    dz.appendChild(pick);
    dz.appendChild(el("p", "tool-drop-hint", "or drop files here"));
    var input = el("input"); input.type = "file"; input.accept = cfg.accept; if (cfg.multi) input.multiple = true; input.className = "hidden"; input.tabIndex = -1;
    dz.appendChild(input);
    wrap.appendChild(dz);

    // 2. File chosen: file cards, the tool's options, the run button.
    var chosen = el("div", "tool-chosen"); chosen.hidden = true;
    var list = el("div", "tool-files");
    var addMore = el("button", "tool-add-more", "+ Add more files"); addMore.type = "button"; addMore.hidden = !cfg.multi;
    chosen.appendChild(list);
    chosen.appendChild(addMore);
    var optWrap = el("div", "tool-opts");
    (cfg.opts || []).forEach(function (o) {
      var row = el("label", "tool-opt");
      row.appendChild(el("span", "tool-opt-l", o.label));
      var ctl;
      if (o.type === "select") {
        ctl = el("select", "tool-select");
        o.choices.forEach(function (c) {
          var op = el("option", null, c[1]);
          op.value = c[0]; if (c[0] === o.def) op.selected = true; ctl.appendChild(op);
        });
      } else {
        ctl = el("input", "tool-text");
        ctl.type = o.type === "password" ? "password" : "text";
        ctl.value = o.def || "";
      }
      ctl.id = "opt-" + o.key; row.appendChild(ctl);
      if (o.hint) row.appendChild(el("span", "tool-opt-h", o.hint));
      optWrap.appendChild(row);
    });
    if ((cfg.opts || []).length) chosen.appendChild(optWrap);
    if (slug === "bank-statement-to-xlsx") {
      chosen.appendChild(el("p", "tool-warning",
        'Some rows didn\'t add up, so we couldn\'t check this statement. Choose "Draft (not checked)" to download it anyway.'));
    }
    var run = el("button", "tool-run", action); run.type = "button"; run.disabled = true;
    chosen.appendChild(run);
    wrap.appendChild(chosen);

    // 3. Working: a progress bar replaces the button.
    var working = el("div", "tool-working"); working.hidden = true;
    working.appendChild(el("p", "tool-working-t", "Working on your file\u2026"));
    var bar = el("div", "tool-progress"); bar.appendChild(el("div", "tool-progress-fill"));
    working.appendChild(bar);
    wrap.appendChild(working);

    // 4. Done: one line, the download, a quiet start over and the coffee link.
    var done = el("div", "tool-done"); done.hidden = true;
    var outCol = el("div", "tool-out");
    done.appendChild(outCol);
    wrap.appendChild(done);

    host.appendChild(wrap);
    track("tool_open", { tool: slug });

    var files = [];
    function refresh() {
      run.disabled = files.length < (cfg.min || 1);
      list.innerHTML = "";
      files.forEach(function (f, i) {
        var r = el("div", "tool-file");
        r.setAttribute("draggable", cfg.multi ? "true" : "false");
        r.setAttribute("data-i", String(i));
        r.appendChild(el("span", "tool-file-n", f.name));
        var metaP = el("span", "tool-file-s");
        metaP.textContent = "\u00b7";
        r.appendChild(metaP);
        pageCount(f).then(function (n) {
          metaP.textContent = n ? n + (n === 1 ? " page" : " pages") : Math.max(1, Math.round(f.size / 1024)) + " KB";
        });
        var x = el("button", "tool-file-x", "\u00d7"); x.type = "button"; x.setAttribute("aria-label", "Remove file");
        x.addEventListener("click", function () { files.splice(i, 1); refresh(); });
        r.appendChild(x);
        if (cfg.multi) {
          r.addEventListener("dragstart", function (e) { e.dataTransfer.setData("text/plain", String(i)); });
          r.addEventListener("dragover", function (e) { e.preventDefault(); });
          r.addEventListener("drop", function (e) {
            e.preventDefault();
            var from = parseInt(e.dataTransfer.getData("text/plain"), 10);
            if (isNaN(from) || from === i) return;
            var moved = files.splice(from, 1)[0];
            files.splice(i, 0, moved);
            refresh();
          });
        }
        list.appendChild(r);
      });
    }
    function addFiles(fl) {
      var arr = Array.prototype.slice.call(fl || []);
      if (!arr.length) return;
      files = cfg.multi ? files.concat(arr).slice(0, 20) : [arr[0]];
      dz.hidden = true;
      chosen.hidden = false;
      working.hidden = true; done.hidden = true;
      refresh();
    }
    function reset() {
      files = [];
      dz.hidden = false; chosen.hidden = true; working.hidden = true; done.hidden = true;
      outCol.innerHTML = "";
    }

    pick.addEventListener("click", function () { input.click(); });
    addMore.addEventListener("click", function () { input.click(); });
    dz.addEventListener("click", function (e) { if (e.target === pick) return; input.click(); });
    dz.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
    input.addEventListener("change", function () { addFiles(input.files); input.value = ""; });
    // The whole visible page area accepts a drop, not just the empty state.
    document.addEventListener("dragover", function (e) { e.preventDefault(); });
    document.addEventListener("drop", function (e) {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
    });

    run.addEventListener("click", function () {
      chosen.hidden = true;
      working.hidden = false;
      outCol.innerHTML = "";
      var startedAt = window.performance && typeof window.performance.now === "function" ? window.performance.now() : Date.now();
      track("tool_run", { tool: slug });
      var opts = {};
      (cfg.opts || []).forEach(function (o) {
        var c = document.getElementById("opt-" + o.key);
        opts[o.key] = c && c.value;
      });
      Promise.resolve().then(function () { return cfg.run(files, opts); }).then(function (outs) {
        working.hidden = true;
        done.hidden = false;
        track("tool_success", { tool: slug, durationMs: elapsedMs(startedAt) });
        if (outs.some(function (o) { return o && o.note; })) track("tool_warning", { tool: slug, kind: "draft" });
        outCol.appendChild(el("p", "tool-done-t", "Your file is ready."));
        var first = outs.filter(function (o) { return !o.note; })[0];
        outs.forEach(function (o) {
          if (o.note) { outCol.appendChild(el("p", "tool-result-note", o.note)); return; }
          var a = el("a", "tool-result-dl", downloadLabel(o.name));
          a.href = URL.createObjectURL(o.blob); a.download = o.name;
          a.addEventListener("click", function () { track("download_click", { tool: slug }); });
          outCol.appendChild(a);
        });
        var again = el("button", "tool-start-over", "Start over"); again.type = "button";
        again.addEventListener("click", reset);
        outCol.appendChild(again);
        if (first) {
          var tip = el("p", "tool-coffee");
          tip.appendChild(document.createTextNode("Found this useful? "));
          var a2 = el("a", "tool-coffee-a", "Buy us a coffee");
          a2.href = "/donate";
          tip.appendChild(a2);
          outCol.appendChild(tip);
        }
      }).catch(function (err) {
        working.hidden = true;
        done.hidden = false;
        track("tool_error", { tool: slug, kind: errorKind(err), durationMs: elapsedMs(startedAt) });
        var reasons = err && Array.isArray(err.reasons) ? err.reasons : null;
        if (!reasons) {
          outCol.appendChild(el("p", "tool-error", (err && err.message) || "This file could not be processed. Try another file."));
          outCol.appendChild(el("p", "tool-error-hint", "Try another file"));
        } else {
          var e3 = el("div", "tool-error");
          e3.appendChild(el("p", "tool-error-t", 'Some rows didn\'t add up, so we couldn\'t check this statement. Choose "Draft (not checked)" to download it anyway.'));
          outCol.appendChild(e3);
        }
        var again = el("button", "tool-start-over", "Try another file"); again.type = "button";
        again.addEventListener("click", reset);
        outCol.appendChild(again);
      });
    });
  }

  function mount() {
    var host = document.getElementById("tool-mount");
    if (!host) return;
    var slug = host.getAttribute("data-tool");
    var name = host.getAttribute("data-name") || "this tool";
    var cfg = TOOLS[slug];
    if (cfg) build(host, cfg, name, slug); else fallback(host, name);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
