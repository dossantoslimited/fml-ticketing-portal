// Reads the machine-readable lines from a document photo, inside the staff member's own browser.
// The image never leaves the computer for this step. Load this file with import() so the
// reading engine downloads only when someone actually uploads a document.
import { createWorker, PSM, type Worker } from "tesseract.js";

// The engine files are served by this site (see scripts/copy-ocr-assets.mjs), never a public CDN.
const ENGINE = { workerPath: "/ocr/worker.min.js", corePath: "/ocr/core", langPath: "/ocr/lang", workerBlobURL: false } as const;

let workerPromise: Promise<Worker> | null = null;
// Who to tell about reading progress (the screen currently waiting).
let progressListener: ((share: number) => void) | undefined;

// One reading engine per page, started on first use and kept for the next document.
function engine(): Promise<Worker> {
  workerPromise ??= (async () => {
    const worker = await createWorker("eng", 1, {
      ...ENGINE,
      logger: (m: { status: string; progress: number }) => {
        if (m.status === "recognizing text") progressListener?.(m.progress);
      },
    });
    // Only the characters that appear in the machine-readable lines.
    await worker.setParameters({
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<",
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    });
    return worker;
  })();
  workerPromise.catch(() => {
    workerPromise = null;
  });
  return workerPromise;
}

// Draws part of the image (from `top`, a share of its height, to the bottom) on a grey canvas,
// enlarged so the small code characters are big enough to read. With `sharpen`, the picture is
// turned into pure black and white, which helps with faint or blurred photos.
function crop(image: ImageBitmap, top: number, sharpen: boolean): HTMLCanvasElement {
  const sy = Math.round(image.height * top);
  const sh = image.height - sy;
  const scale = Math.min(3, Math.max(1, 1800 / image.width));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas unavailable");
  ctx.filter = "grayscale(1) contrast(1.4)";
  ctx.drawImage(image, 0, sy, image.width, sh, 0, 0, canvas.width, canvas.height);
  if (sharpen) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = pixels.data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i];
    const threshold = (sum / (d.length / 4)) * 0.8;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = d[i] < threshold ? 0 : 255;
    ctx.putImageData(pixels, 0, 0);
  }
  return canvas;
}

// The tries, in order: the bottom of the page, then the same in black and white, then more of the page.
const TRIES = [
  { top: 0.55, sharpen: false },
  { top: 0.55, sharpen: true },
  { top: 0.35, sharpen: false },
  { top: 0, sharpen: false },
  { top: 0, sharpen: true },
];

// True for PDF files, by type or by name.
const isPdf = (file: File) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

/**
 * Reads the code from the photo, trying several crops and clean-ups, and returns the text of the
 * best try. `score` rates a try's text; reading stops early once a try reaches `best`.
 * A PDF is turned into pictures of its pages (up to 3), and each page is tried in turn, so the
 * code is found whichever page it is on.
 */
export async function readDocumentText(file: File, score: (text: string) => number, best: number, onProgress?: (share: number) => void): Promise<string> {
  const images = isPdf(file) ? await (await import("./pdf-page")).pageImages(file) : [await createImageBitmap(file)];
  try {
    const worker = await engine();
    const total = images.length * TRIES.length;
    let done = 0;
    let bestText = "";
    let bestScore = -Infinity;
    for (const image of images) {
      for (const attempt of TRIES) {
        const step = done;
        progressListener = (share) => onProgress?.((step + share) / total);
        const { data } = await worker.recognize(crop(image, attempt.top, attempt.sharpen));
        done += 1;
        const points = score(data.text);
        if (points > bestScore) {
          bestScore = points;
          bestText = data.text;
        }
        if (points >= best) return bestText;
      }
    }
    return bestText;
  } finally {
    progressListener = undefined;
    for (const image of images) image.close();
  }
}
