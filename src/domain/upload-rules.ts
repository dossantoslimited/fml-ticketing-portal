/** Rules for document files, shared by the upload screen and the server. */

/** Largest file accepted: 10 MB. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export type FileKind = "jpg" | "png" | "pdf";

/** Content type stored with each kind of file. */
export const CONTENT_TYPE: Record<FileKind, string> = { jpg: "image/jpeg", png: "image/png", pdf: "application/pdf" };

/** The kind of file a name says it is, from its extension. */
export function kindFromName(name: string): FileKind | null {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "jpg";
  if (ext === "png" || ext === "pdf") return ext;
  return null;
}

/**
 * The kind of file the first bytes show it really is. A renamed file (for example a program
 * saved as .jpg) is refused, whatever its name says.
 */
export function kindFromBytes(head: Uint8Array): FileKind | null {
  const starts = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return "jpg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "pdf";
  return null;
}

/** A problem with a chosen file, in plain words, or null when it is fine. Checks name and size only. */
export function fileProblem(name: string, size: number): string | null {
  if (!kindFromName(name)) return "This file type is not supported. Use JPG, PNG or PDF. iPhone photos can be exported as JPG.";
  if (size > MAX_FILE_BYTES) return "The file is over 10 MB. Ask for a smaller file, or save it as a compressed PDF.";
  if (size === 0) return "The file is empty. Choose it again.";
  return null;
}
