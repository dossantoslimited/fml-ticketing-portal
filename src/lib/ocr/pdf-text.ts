// Reads the text inside a PDF (not a scan), in the staff member's browser. Nothing is uploaded.
// Load with import(): PDF.js downloads only when a PDF is chosen.
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";

GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";

/** The most pages read from one itinerary. */
const MAX_PAGES = 12;

/** Every piece of text in the PDF, in reading order. Empty for a scanned PDF. */
export async function pdfTextItems(file: File): Promise<string[]> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: "/ocr/pdf-wasm/", standardFontDataUrl: "/ocr/pdf-fonts/" });
  try {
    const pdf = await task.promise;
    const items: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      for (const item of content.items) if ("str" in item && item.str.trim()) items.push(item.str);
    }
    return items;
  } finally {
    await task.destroy();
  }
}
