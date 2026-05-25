import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
/** Corpus changes after every ingest — never serve a cached empty list from an earlier build/request. */
export const dynamic = "force-dynamic";
export const revalidate = 0;

const noStoreHeaders = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
};

export async function GET() {
  try {
    const docs = await prisma.document.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { chunks: true } } },
    });
    return NextResponse.json(
      {
        documents: docs.map((d) => ({
          id: d.id,
          filename: d.filename,
          sourceType: d.sourceType,
          ocrUsed: d.ocrUsed,
          charCount: d.charCount,
          chunkCount: d._count.chunks,
          createdAt: d.createdAt,
        })),
      },
      { headers: noStoreHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to list documents." },
      { status: 500, headers: noStoreHeaders }
    );
  }
}
