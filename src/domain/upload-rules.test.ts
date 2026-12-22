import { describe, expect, it } from "vitest";
import { fileProblem, kindFromBytes, kindFromName } from "./upload-rules";

describe("document files", () => {
  it("accepts JPG, PNG and PDF by name", () => {
    expect(kindFromName("passport.JPEG")).toBe("jpg");
    expect(kindFromName("card.png")).toBe("png");
    expect(kindFromName("scan.pdf")).toBe("pdf");
    expect(kindFromName("photo.heic")).toBeNull();
  });

  it("checks what the file really is, not just its name", () => {
    expect(kindFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(kindFromBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(kindFromBytes(new TextEncoder().encode("%PDF-1.7"))).toBe("pdf");
    // A program renamed to .jpg starts with "MZ".
    expect(kindFromBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
  });

  it("explains files that cannot be used", () => {
    expect(fileProblem("photo.heic", 1000)).toMatch(/not supported/);
    expect(fileProblem("scan.pdf", 11 * 1024 * 1024)).toMatch(/over 10 MB/);
    expect(fileProblem("scan.pdf", 0)).toMatch(/empty/);
    expect(fileProblem("scan.pdf", 2_000_000)).toBeNull();
  });
});
