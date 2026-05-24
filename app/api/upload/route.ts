import { NextRequest, NextResponse } from "next/server";

import {
  ingestOneUploadedFile,
  parallelIngestFiles,
} from "@/lib/ingest-document";

export const runtime = "nodejs";
export const maxDuration = 60;

function collectFiles(formData: FormData): File[] {
  const fromFiles = formData.getAll("files").filter((e): e is File => e instanceof File);
  if (fromFiles.length > 0) return fromFiles;
  const lone = formData.get("file");
  if (lone instanceof File) return [lone];
  return [];
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const collected = collectFiles(formData);

    if (collected.length === 0) {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }

    /** Bound parallel ingestion; raise cautiously due to Gemini rate limits. */
    const concurrencyRaw = Number(process.env.UPLOAD_PARALLEL_CONCURRENCY || "4");
    const concurrency = Number.isFinite(concurrencyRaw)
      ? Math.min(16, Math.max(1, Math.floor(concurrencyRaw)))
      : 4;

    if (collected.length === 1) {
      const one = await ingestOneUploadedFile(collected[0]);
      return respondOne(one);
    }

    const batch = await parallelIngestFiles(collected, concurrency);
    const successes = batch.filter((b): b is Extract<typeof b, { success: true }> => b.success);
    const failures = batch.filter((b): b is Extract<typeof b, { success: false }> => !b.success);
    let status = 200;
    if (failures.length === batch.length) {
      status = failures[0].status ?? 500;
    } else if (failures.length > 0) {
      status = 207;
    }
    return NextResponse.json(
      {
        batch: true,
        summary: {
          total: batch.length,
          succeeded: successes.length,
          failed: failures.length,
        },
        results: successes,
        errors: failures.map((f) => ({
          filename: f.filename,
          error: f.error,
          status: f.status,
        })),
      },
      { status }
    );
  } catch (err: any) {
    console.error("[upload] failed:", err);
    return NextResponse.json(
      {
        error: err?.message || "Upload failed.",
        hint:
          "Check GOOGLE_AI_API_KEY, DATABASE_URL reachability, and that /api/init-db ran once.",
      },
      { status: 500 }
    );
  }
}

function respondOne(one: Awaited<ReturnType<typeof ingestOneUploadedFile>>) {
  if (!one.success) {
    return NextResponse.json(
      {
        batch: false,
        error: one.error,
      },
      { status: one.status ?? 422 }
    );
  }
  return NextResponse.json({ batch: false, ...one }, { status: 200 });
}
