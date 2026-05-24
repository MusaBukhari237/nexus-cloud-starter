import { prisma } from "@/lib/db";
import { embedText } from "@/lib/ai";
import { chunkText } from "@/lib/chunker";
import { extractTextFromFile } from "@/lib/extract";
import { toVectorLiteral } from "@/lib/vector";

const MAX_BYTES = 20 * 1024 * 1024;

export type IngestSuccessBody = {
  success: true;
  documentId: string;
  filename: string;
  sourceType: string;
  ocrUsed: boolean;
  charCount: number;
  chunksProcessed: number;
};

export type IngestFailureBody = {
  success: false;
  filename: string;
  error: string;
  status?: number;
};

export async function ingestOneUploadedFile(
  file: File
): Promise<IngestSuccessBody | IngestFailureBody> {
  let filename = "unknown";
  try {
    filename = file.name;
    if (file.size > MAX_BYTES) {
      return {
        success: false,
        filename,
        error: `File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Max 20 MB.`,
        status: 413,
      };
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const extracted = await extractTextFromFile(buffer, file.type, file.name);

    if (!extracted.text.trim()) {
      return {
        success: false,
        filename,
        error: "No text could be extracted from this file.",
        status: 422,
      };
    }

    const doc = await prisma.document.create({
      data: {
        filename: file.name,
        mimeType: file.type || "application/octet-stream",
        sourceType: extracted.sourceType,
        charCount: extracted.text.length,
        ocrUsed: extracted.ocrUsed,
      },
    });

    const chunks = chunkText(extracted.text);

    if (chunks.length === 0) {
      await prisma.document.delete({ where: { id: doc.id } }).catch(() => {});
      return {
        success: false,
        filename,
        error: "Document produced zero chunks (too short).",
        status: 422,
      };
    }

    let processed = 0;
    for (const c of chunks) {
      const embedding = await embedText(c.content, "document");

      const inserted = await prisma.chunk.create({
        data: {
          documentId: doc.id,
          content: c.content,
          chunkIndex: c.index,
          charStart: c.charStart,
          charEnd: c.charEnd,
        },
      });

      const literal = toVectorLiteral(embedding);
      await prisma.$executeRawUnsafe(
        `UPDATE "Chunk" SET embedding = $1::vector WHERE id = $2`,
        literal,
        inserted.id
      );
      processed++;
    }

    return {
      success: true,
      documentId: doc.id,
      filename: doc.filename,
      sourceType: extracted.sourceType,
      ocrUsed: extracted.ocrUsed,
      charCount: extracted.text.length,
      chunksProcessed: processed,
    };
  } catch (err: any) {
    return {
      success: false,
      filename,
      error: err?.message || "Ingest failed.",
      status: 500,
    };
  }
}

/** Run ingestion for many files concurrently in bounded batches (balance throughput vs rate limits). */
export async function parallelIngestFiles(
  files: File[],
  concurrency = 4
): Promise<Array<IngestSuccessBody | IngestFailureBody>> {
  const results: Array<IngestSuccessBody | IngestFailureBody> = [];
  const limit = Math.max(1, concurrency);

  for (let i = 0; i < files.length; i += limit) {
    const slice = files.slice(i, i + limit);
    const partial = await Promise.all(slice.map((f) => ingestOneUploadedFile(f)));
    partial.forEach((r) => results.push(r));
  }

  return results;
}
