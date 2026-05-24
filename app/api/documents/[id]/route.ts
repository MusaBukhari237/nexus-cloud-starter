import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

export async function DELETE(_req: NextRequest, ctx: { params: { id: string } }) {
  try {
    await prisma.document.delete({ where: { id: ctx.params.id } });
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Delete failed." }, { status: 500 });
  }
}

export async function GET(_req: NextRequest, ctx: { params: { id: string } }) {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: ctx.params.id },
      include: { chunks: { orderBy: { chunkIndex: "asc" } } },
    });
    if (!doc) return NextResponse.json({ error: "Not found." }, { status: 404 });
    return NextResponse.json({ document: doc });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Fetch failed." }, { status: 500 });
  }
}
