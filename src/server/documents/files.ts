import "server-only";
import { MAX_FILE_BYTES, kindFromBytes, kindFromName } from "@/domain/upload-rules";
import { createAdminClient } from "@/lib/supabase/admin";

// Checking and removing document files, shared by travel documents, visas and permits.

/** The private storage bucket for every document file. */
export const BUCKET = "travel-documents";

/** Reads and checks one uploaded file: size, and that its content really is a JPG, PNG or PDF. */
export async function checkedFile(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || value.size === 0) return { problem: "Choose the file again." } as const;
  if (value.size > MAX_FILE_BYTES) return { problem: "The file is over 10 MB." } as const;
  const bytes = new Uint8Array(await value.arrayBuffer());
  const kind = kindFromBytes(bytes.subarray(0, 8));
  if (!kind || kindFromName(value.name) === null) return { problem: "This file is not a JPG, PNG or PDF." } as const;
  return { kind, bytes, name: value.name.slice(0, 120) } as const;
}

/** Removes files stored by a save that then failed. A failure is logged, not shown. */
export async function removeFiles(paths: string[]) {
  if (!paths.length) return;
  const { error } = await createAdminClient().storage.from(BUCKET).remove(paths);
  if (error) console.error("document file cleanup failed", { count: paths.length });
}

/** Removes every file in the given folders, after their records were deleted. */
export async function removeFolders(folders: string[]) {
  const bucket = createAdminClient().storage.from(BUCKET);
  for (const folder of folders) {
    const { data } = await bucket.list(folder);
    const paths = (data ?? []).map((f) => `${folder}/${f.name}`);
    if (!paths.length) continue;
    const { error } = await bucket.remove(paths);
    if (error) console.error("document file removal failed", { count: paths.length });
  }
}
