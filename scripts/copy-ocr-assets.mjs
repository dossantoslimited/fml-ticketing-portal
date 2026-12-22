// Copies the document-reading engine (Tesseract) and the PDF opener (PDF.js) into public/ocr, so staff browsers load it
// from this site and passport images never touch an outside server.
// Runs automatically before `npm run dev` and `npm run build`. The copies are not kept in git.
import { copyFileSync, cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const modules = join(root, "node_modules");
const out = join(root, "public", "ocr");

const files = [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  // The engine itself, in three builds; the browser picks the fastest one it supports.
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "core/tesseract-core-lstm.wasm.js"],
  ["tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "core/tesseract-core-simd-lstm.wasm.js"],
  ["tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js", "core/tesseract-core-relaxedsimd-lstm.wasm.js"],
  // English character data, compact version (about 3 MB).
  ["@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "lang/eng.traineddata.gz"],
  // PDF.js background worker: turns a PDF page into a picture for the reader.
  ["pdfjs-dist/build/pdf.worker.min.mjs", "pdf.worker.min.mjs"],
];

for (const [from, to] of files) {
  const source = join(modules, from);
  if (!existsSync(source)) throw new Error(`copy-ocr-assets: missing ${from}. Run npm install first.`);
  mkdirSync(dirname(join(out, to)), { recursive: true });
  copyFileSync(source, join(out, to));
}
// PDF.js decoders for scanned images (JPEG 2000, JBIG2 black-and-white scans, colour profiles)
// and the standard fonts some PDFs rely on. The embedded-script engine (quickjs) is left out on purpose.
const folders = [
  ["pdfjs-dist/wasm", "pdf-wasm", (name) => !name.includes("quickjs")],
  ["pdfjs-dist/standard_fonts", "pdf-fonts", () => true],
];
for (const [from, to, keep] of folders) {
  const source = join(modules, from);
  if (!existsSync(source)) throw new Error(`copy-ocr-assets: missing ${from}. Run npm install first.`);
  cpSync(source, join(out, to), { recursive: true, filter: (path) => keep(path.split(/[\\/]/).pop() ?? "") });
}
console.log(`copy-ocr-assets: ${files.length} files and ${folders.length} folders copied to public/ocr`);
