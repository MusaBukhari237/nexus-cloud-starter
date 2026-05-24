import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  try {
    const docs = await prisma.document.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { chunks: true } } },
    });
    return NextResponse.json({
      documents: docs.map((d) => ({
        id: d.id,
        filename: d.filename,
        sourceType: d.sourceType,
        ocrUsed: d.ocrUsed,
        charCount: d.charCount,
        chunkCount: d._count.chunks,
        createdAt: d.createdAt,
      })),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to list documents." }, { status: 500 });
  }
}
