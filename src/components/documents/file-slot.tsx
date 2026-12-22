"use client";

import { Chip } from "@/components/ui/primitives";
import { fileProblem } from "@/domain/upload-rules";
import { cn } from "@/lib/format";

// "1.8 MB" or "86 KB".
const sizeText = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** One file box: a drop area when empty, the file's name and status once chosen. */
export function FileSlot({ label, hint, file, onFile }: { label: string; hint: string; file?: File; onFile: (file?: File) => void }) {
  const problem = file ? fileProblem(file.name, file.size) : null;
  const ext = file?.name.split(".").pop()?.toUpperCase() ?? "";

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold text-ink">{label}</span>
      {!file ? (
        <label
          className="flex cursor-pointer flex-col items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-field bg-page px-4 py-7 text-center hover:border-action focus-within:border-action"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onFile(e.dataTransfer.files[0]);
          }}
        >
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1F4FD1" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
          </svg>
          <span className="text-[13px] text-muted">{hint}</span>
          <span className="inline-flex min-h-9 items-center rounded-lg border border-field bg-white px-3 text-[13px] font-semibold">Choose file</span>
          <input type="file" accept=".jpg,.jpeg,.png,.pdf" className="sr-only" aria-label={label} onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      ) : (
        <div className={cn("flex flex-col gap-2.5 rounded-[10px] border p-3.5", problem ? "border-bad-line" : "border-line")}>
          <div className="flex items-center gap-3">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5A6577" strokeWidth={1.8} strokeLinecap="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6" />
            </svg>
            <span className="flex min-w-0 flex-1 flex-col">
              <strong className="truncate text-sm">{file.name}</strong>
              <span className="text-xs text-muted">
                {ext}, {sizeText(file.size)}
              </span>
            </span>
            <Chip tone={problem ? "bad" : "ok"}>{problem ? "Not accepted" : "Ready"}</Chip>
          </div>
          {problem ? (
            <p role="alert" className="text-[13px] text-bad-ink">
              {problem}
            </p>
          ) : null}
          <button type="button" onClick={() => onFile(undefined)} className="cursor-pointer self-start text-[13px] font-semibold text-action underline">
            Replace file
          </button>
        </div>
      )}
    </div>
  );
}
