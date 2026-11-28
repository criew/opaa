// pdf.js comes from its legacy build throughout - main module, viewer and worker: the modern build
// calls Map.getOrInsertComputed and Math.sumPrecise without a fallback, which Chromium before 145
// lacks; the legacy build ships them as polyfills.
import type { PDFDocumentLoadingTask } from 'pdfjs-dist/legacy/build/pdf.mjs'

/** Absolute URL of pdf.js's runtime files on the app's own origin (vite.config.ts, pdfjsAssets). */
function pdfjsAssetUrl(path: string): string {
  return new URL(`${import.meta.env.BASE_URL}${__PDFJS_ASSET_DIR__}/${path}`, document.baseURI).href
}

/**
 * The options every PDF opens with. No original runs JavaScript: pdf.js 6 has no eval font path
 * and the scripting manager is never loaded. XFA and WebAssembly stay off (CSP has no
 * `wasm-unsafe-eval`); scan codecs decode with the JS fallbacks under `wasmUrl`.
 */
export function pdfLoadOptions() {
  return { enableXfa: false, useWasm: false, wasmUrl: pdfjsAssetUrl('wasm/') } as const
}

/**
 * Loads pdf.js on first use - it stays out of the main bundle - with its worker served from the
 * app's own origin, and starts opening `data` as a PDF. The caller awaits the task's `promise` and
 * ends it with `destroy()`, which also stops the worker.
 */
export async function loadPdf(data: ArrayBuffer): Promise<PDFDocumentLoadingTask> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const workerSrc = pdfjsAssetUrl('pdf.worker.min.js')
  if (pdfjs.GlobalWorkerOptions.workerSrc !== workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerSrc
  }
  // pdf.js transfers the buffer to its worker, so it gets a copy.
  return pdfjs.getDocument({ ...pdfLoadOptions(), data: new Uint8Array(data.slice(0)) })
}

/**
 * pdf.js together with its viewer components. The viewer module reads pdf.js from
 * `globalThis.pdfjsLib`, so that is set before it loads.
 */
export async function loadPdfViewer() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  ;(globalThis as { pdfjsLib?: unknown }).pdfjsLib = pdfjs
  const viewer = await import('pdfjs-dist/legacy/web/pdf_viewer.mjs')
  return { pdfjs, viewer }
}
