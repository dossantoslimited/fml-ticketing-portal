// Safety check, run automatically after every build (npm "postbuild").
// Scans the JavaScript that is sent to browsers and fails the build if anything secret is in it.

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

// Folder holding everything the browser downloads.
const BROWSER_DIR = join(process.cwd(), ".next", "static");

// Things that must never appear in browser code.
const FORBIDDEN = [
  { label: "the name SUPABASE_SECRET_KEY", text: "SUPABASE_SECRET_KEY" },
  { label: "a Supabase secret key (sb_secret_…)", text: "sb_secret_" },
  { label: "a legacy service_role key", text: '"role":"service_role"' },
];

// The real secret value, if it is set on this machine, is checked too.
if (process.env.SUPABASE_SECRET_KEY) FORBIDDEN.push({ label: "the actual secret key value", text: process.env.SUPABASE_SECRET_KEY });

// Lists every file under a folder, including sub-folders.
async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => (entry.isDirectory() ? listFiles(join(dir, entry.name)) : [join(dir, entry.name)])));
  return nested.flat();
}

// Stop with a clear message if there is no build to check.
let files;
try {
  files = (await listFiles(BROWSER_DIR)).filter((file) => file.endsWith(".js"));
} catch {
  console.error("check-browser-bundle: no build found. Run `npm run build` first.");
  process.exit(1);
}

// Look through each file for each forbidden string.
const problems = [];
for (const file of files) {
  const content = await readFile(file, "utf8");
  for (const item of FORBIDDEN) {
    if (content.includes(item.text)) problems.push(`${item.label} found in ${file}`);
  }
}

// Report and fail, or confirm all clear. The secret value itself is never printed.
if (problems.length) {
  console.error("Secret found in browser code. Do not deploy this build:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`check-browser-bundle: ${files.length} browser files checked, no secrets found.`);
