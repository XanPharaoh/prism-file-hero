/**
 * Plan A / Task A3 — bundle the browser-facing financial adapters into one self-contained script.
 *
 * The output (`site/assets/generated/financial-tools.js`, git-ignored build output) is loaded as a
 * classic script by `site/assets/tool.js` and exposes `window.PrismFinancial`. Nothing in it may
 * resolve a worker, WASM core or language model to a CDN: pdf.js and Tesseract have to use the
 * same-origin files under `site/assets/vendor/`, so the bundle replaces pdf.js's worker imports with
 * stubs and reads its asset root from the `<script>` URL at runtime (see
 * `site/tools/financial-entry.ts`).
 *
 * Run with `npm run build:financial`.
 */
import { build } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..', '..');
const WORKER_STUB = '\0prism-pdf-worker-stub';
const PDF_WORKER_REQUEST = /^pdfjs-dist\/build\/pdf\.worker(\.min)?\.mjs(\?url)?$/;

class PrismVendoredPdfWorker {
  name = 'prism-vendored-pdf-worker';

  // pdf.js's worker is vendored at `assets/vendor/pdf/pdf.worker.min.mjs`, so neither its URL import
  // nor its side-effect import may enter the bundle: the first would emit a second, hashed copy that
  // the release does not deploy, and the second would inline the whole worker.
  resolveId(id) {
    return PDF_WORKER_REQUEST.test(id) ? WORKER_STUB : null;
  }

  load(id) {
    return id === WORKER_STUB ? 'export default "";' : null;
  }
}

const result = await build({
  root: ROOT,
  configFile: false,
  // `public/` is not this bundle's output: without this Vite copies the whole directory next to it.
  publicDir: false,
  logLevel: 'warn',
  plugins: [new PrismVendoredPdfWorker()],
  resolve: {
    // Same mapping `vite.config.ts` and tsconfig.json use for the services graph.
    alias: { '@': ROOT },
  },
  define: {
    'process.env.NODE_ENV': '"production"',
    global: 'globalThis',
  },
  build: {
    target: 'es2022',
    outDir: 'site/assets/generated',
    emptyOutDir: true,
    lib: {
      entry: 'site/tools/financial-entry.ts',
      formats: ['iife'],
      name: 'PrismFinancial',
      fileName: () => 'financial-tools.js',
    },
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
});

const chunks = Array.isArray(result) ? result.flatMap((r) => r.output) : (result?.output ?? []);
const emitted = chunks.filter((c) => c.type === 'chunk').map((c) => c.fileName);
const assets = chunks.filter((c) => c.type === 'asset').map((c) => c.fileName);
if (!emitted.includes('financial-tools.js')) {
  console.error('build(tools): financial-tools.js was not emitted. Chunks:', emitted);
  process.exit(1);
}
if (assets.length) {
  console.error('build(tools): the bundle emitted asset files, so it is not self-contained:', assets);
  process.exit(1);
}
console.log(`built site/assets/generated/${emitted.join(', ')} (chunks: ${emitted.length}, assets: ${assets.length})`);
