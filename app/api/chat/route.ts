import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { embedText, generateStructuredRagAnswer } from "@/lib/ai";
import { toVectorLiteral } from "@/lib/vector";
import type { NexusChatPayloadV1 } from "@/lib/nexus-chat-payload";
import { emptyPayload } from "@/lib/nexus-chat-payload";

export const runtime = "nodejs";
export const maxDuration = 60;

const SIMILARITY_THRESHOLD = 0.55;
const TOP_K = 5;
/** Oversample so duplicates (e.g. same file ingested twice) do not steal TOP_K slots. */
const VECTOR_FETCH_LIMIT = TOP_K * 8;

type Row = {
  id: string;
  content: string;
  documentId: string;
  chunkIndex: number;
  filename: string;
  similarity: number;
};

/**
 * Nearest-neighbor ORDER BY similarity can return identical logical chunks twice when the same file
 * was uploaded more than once (separate Document rows, same chunkIndex and filename). Keep the
 * first-ranked row per (filename + chunkIndex) and per (documentId + chunkIndex) for DB hygiene.
 */
function dedupeSimilarityRows(rows: Row[]): Row[] {
  const seenDocChunk = new Set<string>();
  const seenLogical = new Set<string>();
  const out: Row[] = [];
  for (const r of rows) {
    const docKey = `${r.documentId}\u0001${r.chunkIndex}`;
    const logicalKey = `${r.filename.trim().toLowerCase()}\u0001${r.chunkIndex}`;
    if (seenDocChunk.has(docKey) || seenLogical.has(logicalKey)) continue;
    seenDocChunk.add(docKey);
    seenLogical.add(logicalKey);
    out.push(r);
  }
  return out;
}

function buildLmPrompt(question: string, context: string): string {
  return `You are Nexus, a research assistant constrained to CONTEXT only.

Respond with VALID JSON ONLY. No prose outside JSON. Exactly these keys:
- "text": plain prose string suitable for previews and logs (minimal markdown, cite with [Source N] if needed).
- "markdown": full GitHub-Flavored Markdown answer for rendering in a web UI.
  • Headings ## / ###, numbered or bullet lists, fenced code (\`\`\`lang ) blocks when appropriate, **bold**.
  • Use Markdown tables whenever comparison helps.
  • LaTeX: inline examples like $x^2$, display math as double-dollar blocks $$E = mc^2$$ alone on lines.
  • After EACH factual sentence or bullet that cites retrieved material, append [[S1]] or [[S2]] ... matching CONTEXT [Source N] numbering (compact, no spaces inside brackets).
  • Do NOT invent citation indexes larger than CONTEXT source count.
- If CONTEXT truly does NOT answer the question, both "text" and "markdown" must say so plainly (still valid JSON).

CONTEXT (numbered sources you may cite):

${context}

USER QUESTION: ${question}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const question: string = (body?.question || "").trim();
    const documentId: string | undefined = body?.documentId || undefined;

    if (!question) {
      return NextResponse.json({ error: "Question is required." }, { status: 400 });
    }

    const queryEmbedding = await embedText(question, "query");
    const vectorLiteral = toVectorLiteral(queryEmbedding);

    const rows = await (documentId
      ? prisma.$queryRawUnsafe<Row[]>(
          `
            SELECT c.id, c.content, c."documentId", c."chunkIndex", d.filename,
                   1 - (c.embedding <=> $1::vector) AS similarity
            FROM "Chunk" c
            JOIN "Document" d ON d.id = c."documentId"
            WHERE c."documentId" = $2 AND c.embedding IS NOT NULL
            ORDER BY c.embedding <=> $1::vector
            LIMIT ${VECTOR_FETCH_LIMIT}
          `,
          vectorLiteral,
          documentId
        )
      : prisma.$queryRawUnsafe<Row[]>(
          `
            SELECT c.id, c.content, c."documentId", c."chunkIndex", d.filename,
                   1 - (c.embedding <=> $1::vector) AS similarity
            FROM "Chunk" c
            JOIN "Document" d ON d.id = c."documentId"
            WHERE c.embedding IS NOT NULL
            ORDER BY c.embedding <=> $1::vector
            LIMIT ${VECTOR_FETCH_LIMIT}
          `,
          vectorLiteral
        ));

    const uniqueRows = dedupeSimilarityRows(rows);
    let relevant = uniqueRows.filter((r) => Number(r.similarity) >= SIMILARITY_THRESHOLD);
    relevant = relevant.slice(0, TOP_K);

    if (relevant.length === 0) {
      const message =
        "I could not find relevant information in your corpus to answer that question in a grounded way. " +
        "Try rephrasing, upload additional material that covers this topic, or confirm the content lives in indexed documents.";
      const payload: NexusChatPayloadV1 = emptyPayload(true, uniqueRows.length, message);

      await safeLog(question, payload.text, payload.sources, true);

      return NextResponse.json(
        augmentLegacyCompat(payload),
        // keep 200 OK so UI can inspect payload.sources
      );
    }

    const context = relevant
      .map(
        (c, i) =>
          `[Source ${i + 1}: "${c.filename}", chunk #${c.chunkIndex}, similarity ${(
            Number(c.similarity) * 100
          ).toFixed(0)}%]\n${c.content}`
      )
      .join("\n\n---\n\n");

    const sources = relevant.map((c, i): NexusChatPayloadV1["sources"][number] => ({
      id: c.id,
      index: i + 1,
      label: `Source ${i + 1}`,
      chunkIndex: c.chunkIndex,
      documentId: c.documentId,
      filename: c.filename,
      excerpt: c.content.length > 320 ? c.content.slice(0, 320) + "…" : c.content,
      similarity: Math.round(Number(c.similarity) * 100),
    }));

    const llmPrompt = buildLmPrompt(question, context);
    const { text: answerText, markdown: answerMarkdown } = await generateStructuredRagAnswer(llmPrompt);

    const payload: NexusChatPayloadV1 = {
      version: "nexus.chat.v1",
      text: answerText.trim(),
      markdown: answerMarkdown.trim(),
      sources,
      hallucination_flag: false,
      retrieved: relevant.length,
    };

    await safeLog(question, payload.text, payload.sources, false);

    return NextResponse.json(augmentLegacyCompat(payload));
  } catch (err: any) {
    console.error("[chat] failed:", err);
    return NextResponse.json(
      { error: err?.message || "Chat failed.", hint: "Run /api/init-db once and verify env vars." },
      { status: 500 }
    );
  }
}

function augmentLegacyCompat(payload: NexusChatPayloadV1): NexusChatPayloadV1 & {
  answer: string;
  citations: typeof payload.sources;
} {
  return {
    ...payload,
    answer: payload.text,
    citations: payload.sources,
  };
}

async function safeLog(question: string, answer: string, citations: unknown, hallFlag: boolean) {
  try {
    await prisma.interactionLog.create({
      data: { question, answer, citations: citations as any, hallFlag },
    });
  } catch {
    // logging is best-effort
  }
}
