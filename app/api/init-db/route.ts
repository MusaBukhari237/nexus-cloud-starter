import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * One-click setup for the prototype.
 *
 * 1. Enables the pgvector extension
 * 2. Adds the `embedding vector(768)` column on "Chunk"
 * 3. Creates an IVFFlat cosine index
 *
 * Run by visiting:  https://YOUR_APP/api/init-db?token=YOUR_TOKEN
 * (token check is skipped in development; required when INIT_DB_TOKEN is set)
 *
 * Safe to call multiple times because every step is idempotent.
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  const requiredToken = process.env.INIT_DB_TOKEN;
  if (requiredToken && token !== requiredToken) {
    return NextResponse.json({ error: "Invalid or missing token." }, { status: 401 });
  }

  const log: string[] = [];

  try {
    await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector;`);
    log.push("pgvector extension ready");

    // Ensure tables exist (in case the user hasn't run `prisma db push` yet)
    // We deliberately use Prisma's schema for table creation; this route only handles vector bits.

    // Add embedding column if missing
    await prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'Chunk' AND column_name = 'embedding'
        ) THEN
          ALTER TABLE "Chunk" ADD COLUMN embedding vector(768);
        END IF;
      END $$;
    `);
    log.push("embedding column ready");

    // Create cosine index if missing (IVFFlat is fine for prototype scale)
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS chunk_embedding_cosine_idx
      ON "Chunk" USING ivfflat (embedding vector_cosine_ops)
      WITH (lists = 10);
    `);
    log.push("vector cosine index ready");

    return NextResponse.json({
      ok: true,
      steps: log,
      message:
        "Database initialised. You can now upload documents at /upload and chat at /chat.",
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        ok: false,
        steps: log,
        error: err?.message || String(err),
        hint:
          "Make sure DATABASE_URL is set correctly and that you ran `npx prisma db push` (or `npm run db:push`) before calling init-db.",
      },
      { status: 500 }
    );
  }
}
