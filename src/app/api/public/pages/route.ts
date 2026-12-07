import { NextResponse } from "next/server";
import {
  loadPublicPageByKey,
  loadPublicPageSummaries,
} from "@/lib/server/publicPages";

export const runtime = "nodejs";
export const revalidate = 60;

const PUBLIC_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
} as const;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  const slug = searchParams.get("slug")?.trim();
  const mode = searchParams.get("mode")?.trim() || "summaries";

  if (id || slug || mode === "content") {
    if (!id && !slug) {
      return NextResponse.json(
        { error: "Parameter id atau slug wajib diisi." },
        { status: 400, headers: PUBLIC_CACHE_HEADERS }
      );
    }

    const page = await loadPublicPageByKey({ id, slug });
    if (!page) {
      return NextResponse.json(
        { error: "Halaman publik tidak ditemukan." },
        { status: 404, headers: PUBLIC_CACHE_HEADERS }
      );
    }

    return NextResponse.json({ page }, { headers: PUBLIC_CACHE_HEADERS });
  }

  const pages = await loadPublicPageSummaries();
  return NextResponse.json({ pages }, { headers: PUBLIC_CACHE_HEADERS });
}
