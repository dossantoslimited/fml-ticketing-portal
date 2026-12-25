import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";

// Opens a stored document file. Files are private: this checks the role, then sends the browser
// to a link that works for 60 seconds only. ?part=2 opens the second file of an older two-file upload.
export async function GET(request: NextRequest, { params }: RouteContext<"/documents/[id]/file">) {
  await requireStaff("documents");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new NextResponse("Not found", { status: 404 });
  const part = Math.max(1, Number.parseInt(request.nextUrl.searchParams.get("part") ?? "1", 10) || 1);

  const supabase = await createUserClient();
  const { data: doc } = await supabase.from("travel_documents").select("storage_path").eq("id", id).maybeSingle();
  // Not a passport or Ghana Card: it may be a visa or permit.
  const { data: entry } = doc ? { data: null } : await supabase.from("entry_documents").select("storage_path").eq("id", id).maybeSingle();
  const path = doc?.storage_path ?? entry?.storage_path;
  const folder = typeof path === "string" ? path : "";
  if (!folder) return new NextResponse("No file is stored for this document.", { status: 404 });

  const bucket = supabase.storage.from("travel-documents");
  const { data: files } = await bucket.list(folder, { sortBy: { column: "name", order: "asc" } });
  // "file" (one-file uploads) or "back"/"front" (older uploads): show the front first.
  const order = ["file", "front", "back"];
  const names = (files ?? []).map((f) => f.name).sort((a, b) => order.indexOf(a.split(".")[0]) - order.indexOf(b.split(".")[0]));
  const name = names[part - 1];
  if (!name) return new NextResponse("The file could not be found.", { status: 404 });

  const { data: signed, error } = await bucket.createSignedUrl(`${folder}/${name}`, 60);
  if (error || !signed) return new NextResponse("The file could not be opened. Try again.", { status: 502 });
  return NextResponse.redirect(signed.signedUrl);
}
