// Turns the pages of a PDF into pictures, inside the staff member's browser, so the
// reader can read it like a photo. Load with import(): PDF.js downloads only when a PDF is uploaded.
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";

// PDF.js does its work in a background worker, served by this site (scripts/copy-ocr-assets.mjs).
GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";

// Width of the picture made from the page: big enough for the small code characters.
const TARGET_WIDTH = 2200;

/** The most pages read from one PDF: a cover page, the front, and the back. */
export const MAX_PAGES = 3;

/** Draws each page of the PDF (up to MAX_PAGES) on a canvas and returns them as pictures. */
export async function pageImages(file: File): Promise<ImageBitmap[]> {
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    // Image decoders and fonts come from this site, never a public CDN.
    wasmUrl: "/ocr/pdf-wasm/",
    standardFontDataUrl: "/ocr/pdf-fonts/",
  });
  try {
    const pdf = await task.promise;
    const images: ImageBitmap[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(6, TARGET_WIDTH / base.width) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
      images.push(await createImageBitmap(canvas));
    }
    return images;
  } finally {
    await task.destroy();
  }
}
