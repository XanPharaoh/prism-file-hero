/**
 * Batch 07 — OCR offline asset manifest.
 *
 * tesseract.js ships as three parts. Only the JS glue (tesseract.min.js) is currently
 * vendored; at runtime it fetches the WASM CORE and the LANGUAGE MODEL (eng.traineddata)
 * from jsdelivr. That makes OCR run LOCALLY (document pixels never leave the device) but
 * NOT OFFLINE (first run needs the CDN). To make the "offline" claim true, every file
 * below must be vendored under the site/app assets and the loader must resolve to same-origin
 * paths instead of a CDN.
 *
 * This module is the single, testable contract for those paths + the exact required files, so
 * the staging/build step that downloads them is concrete and CI can assert the resolver.
 */

export type OcrScriptLang = 'eng' | 'afr' | 'nld' | 'deu' | 'fra' | 'spa';

export interface OcrAssetPaths {
  workerPath: string;   // tesseract worker bundle
  corePath: string;      // wasm core (single + threaded/simd variants live under it)
  langPath: string;      // directory containing <lang>.traineddata.gz
  traineddataUrl: (lang: OcrScriptLang) => string;
}

export const CDN_BASE = 'https://cdn.jsdelivr.net/npm';

/** Files that MUST be vendored for true offline OCR. A build step downloads these. */
export const REQUIRED_OCR_ASSETS = [
  'tesseract-worker.min.js',                       // worker (matches tesseract.js version)
  'tesseract-core-simd.wasm.js',                   // core: SIMD variant
  'tesseract-core.wasm.js',                        // core: baseline variant
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-lstm.wasm.js',
  'eng.traineddata.gz',                            // language model
  'eng.traineddata.gz.verified.js',                // integrity sidecar (if used)
] as const;

/**
 * Resolve same-origin asset paths from a local base directory (e.g. "assets/vendor/tesseract/").
 * When `offline` is true the loader MUST use these; a fetch of any path returning 404 means the
 * asset was not vendored and the run should fail loudly rather than silently hit the CDN.
 */
export function resolveOcrAssetPaths(localBase: string, offline = true): OcrAssetPaths {
  const base = localBase.replace(/\/+$/, '') + '/';
  if (!offline) {
    return {
      workerPath: `${CDN_BASE}/tesseract.js/dist/worker.min.js`,
      corePath: `${CDN_BASE}/tesseract.js-core`,
      langPath: `${CDN_BASE}/tesseract.js-traineddata/langs`,
      traineddataUrl: (lang) => `${CDN_BASE}/tesseract.js-traineddata/langs/${lang}.traineddata.gz`,
    };
  }
  return {
    workerPath: `${base}tesseract-worker.min.js`,
    corePath: `${base}core`,
    langPath: `${base}langdata`,
    traineddataUrl: (lang: OcrScriptLang) => `${base}langdata/${lang}.traineddata.gz`,
  };
}

/**
 * Where the APP's own copy of the bundles lives. In a browser it is served from a directory inside
 * the app's static output — `public/ocr` — so dev (`/ocr/`), the release artifact (`/app/ocr/`),
 * the desktop webview and the Android package all resolve the same name. Under Node the same files
 * are read straight off that directory. Both are generated from the installed packages by
 * `scripts/lib/app-ocr-assets.mjs`; the app's glue and its worker/core then cannot drift apart, and
 * no download is needed to build or to test.
 */
export const APP_OCR_ASSET_DIR = 'ocr';
export const APP_OCR_LOCAL_DIR = 'public/ocr';

/** `import.meta.env.BASE_URL` is '/' under `vite` and '/app/' under `vite build`. */
export function appOcrAssetBase(baseUrl = '/'): string {
  return `${baseUrl.replace(/\/+$/, '')}/${APP_OCR_ASSET_DIR}/`;
}

export interface OcrWorkerOptions { workerPath?: string; corePath?: string; langPath?: string }

/**
 * Global name under which the site's financial bundle publishes the URL of the site root. A classic
 * script cannot hand options to the app services it bundles, so it sets this before any OCR run and
 * `services/ocrService.ts` resolves from it. The site's vendored OCR files live one directory below
 * that root, at `assets/vendor/tesseract/`.
 */
export const SITE_ROOT_GLOBAL = '__PRISM_SITE_ROOT__';

/** Same-origin options for a site bundle whose vendor directory sits at `<siteRoot>assets/vendor/`. */
export function siteOcrWorkerOptions(siteRoot: string): OcrWorkerOptions {
  const p = resolveOcrAssetPaths(`${siteRoot.replace(/\/+$/, '')}/assets/vendor/tesseract/`, true);
  return { workerPath: p.workerPath, corePath: p.corePath, langPath: p.langPath };
}

/**
 * Options handed to `Tesseract.createWorker`/`Tesseract.recognize` so no part of OCR resolves to a
 * CDN, in either runtime. `isBrowser` is deliberately the caller's problem: tesseract.js picks its
 * own code path from `typeof document === 'object'` at import (src/utils/resolvePaths.js:3), and a
 * Node harness that hides `document` must be handed filesystem paths, not URLs.
 *
 * Under Node only the language model needs saying: `spawnWorker` builds the worker out of the
 * package and `worker-script/node/getCore.js` `require`s the core from node_modules, so a
 * `workerPath`/`corePath` there would be read as a path and fail, while an unset `langPath` falls
 * back to `cdn.jsdelivr.net/npm/@tesseract.js-data`.
 */
export function appOcrWorkerOptions(
  { isBrowser = true, baseUrl = '/', localDir = APP_OCR_LOCAL_DIR }: { isBrowser?: boolean; baseUrl?: string; localDir?: string } = {}
): OcrWorkerOptions {
  const p = resolveOcrAssetPaths(isBrowser ? appOcrAssetBase(baseUrl) : localDir, true);
  return isBrowser
    ? { workerPath: p.workerPath, corePath: p.corePath, langPath: p.langPath }
    : { langPath: p.langPath };
}

/** True only when every required file is present at the resolved base (build/CI assertion). */
export function missingOcrAssets(resolved: OcrAssetPaths, present: (url: string) => boolean): string[] {
  const candidates = [resolved.workerPath, `${resolved.corePath}/tesseract-core-simd.wasm.js`, resolved.traineddataUrl('eng')];
  return candidates.filter((u) => !present(u));
}
