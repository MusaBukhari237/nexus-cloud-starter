
import { GoogleGenerativeAI } from "@google/generative-ai";

import { coerceRagLmOutput, parseLikelyJSONObject } from "@/lib/parse-llm-json";

if (!process.env.GOOGLE_AI_API_KEY) {
  console.warn(
    "[nexus] GOOGLE_AI_API_KEY is not set. AI calls fail until credentials are configured."
  );
}

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY || "missing-key");

/**
 * Gemini model IDs must support `generateContent` on AI Studio (`generativelanguage.googleapis.com`).
 * Gemma checkpoints (for example gemma-*-27b-it) often 404 here; prefer gemini-*-*.
 * List yours: GET https://generativelanguage.googleapis.com/v1beta/models?key=API_KEY
 */
export const CHAT_MODEL = process.env.CHAT_MODEL || "gemini-2.5-flash";

/** Multimodal (OCR) path; Flash handles PDF/image inline payloads well. */
export const VISION_MODEL = process.env.VISION_MODEL || "gemini-2.0-flash";
/** Google AI Studio: legacy text-embedding-004 is discontinued; gemini-embedding-001 supports MRL dims + task types. */
export const EMBEDDING_MODEL =
  process.env.EMBEDDING_MODEL?.trim() || "gemini-embedding-001";
export const EMBEDDING_DIMENSIONALITY = Number(
  process.env.EMBEDDING_DIMENSIONALITY || "768"
);

if (/text-embedding-00/i.test(EMBEDDING_MODEL)) {
  console.warn(
    `[nexus] EMBEDDING_MODEL=${EMBEDDING_MODEL} is no longer served on Gemini API Google AI Studio. ` +
      "Use gemini-embedding-001 (default) or set EMBEDDING_MODEL to a current embed model."
  );
}

if (/^gemma-/i.test(process.env.CHAT_MODEL?.trim() || "")) {
  console.warn(
    `[nexus] CHAT_MODEL=${process.env.CHAT_MODEL} often does not support generateContent on Google AI Studio. ` +
      "Use a gemini-* model from ListModels or the default gemini-2.5-flash."
  );
}

function l2Normalize(values: number[]): number[] {
  let sumSq = 0;
  for (const v of values) {
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm === 0) {
    return values;
  }
  return values.map((v) => v / norm);
}

function isGeminiEmbedding2(model: string): boolean {
  return /gemini-embedding-2/i.test(model);
}

/** Document chunks vs user questions must use asymmetric task types on gemini-embedding-001 for best retrieval. */
export async function embedText(
  text: string,
  intent: "document" | "query" = "document"
): Promise<number[]> {
  const apiKey = process.env.GOOGLE_AI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GOOGLE_AI_API_KEY is not configured. Embedding requests cannot be authenticated."
    );
  }

  const model = EMBEDDING_MODEL;
  const dimensionality = Number.isFinite(EMBEDDING_DIMENSIONALITY)
    ? EMBEDDING_DIMENSIONALITY
    : 768;

  const taskType =
    intent === "query" ? "QUESTION_ANSWERING" : "RETRIEVAL_DOCUMENT";

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}` +
    ":embedContent";

  const body: Record<string, unknown> = {
    content: {
      parts: [{ text }],
    },
    output_dimensionality: dimensionality,
  };

  // gemini-embedding-002+ uses instruct-style prompts instead of API taskType fields.
  if (!isGeminiEmbedding2(model)) {
    body.taskType = taskType;
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(body),
  });

  let data: any = {};
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }

  if (!res.ok) {
    const msg =
      typeof data?.error?.message === "string"
        ? data.error.message
        : JSON.stringify(data) || res.statusText;
    throw new Error(`Gemini embedContent (${res.status}): ${msg}`);
  }

  const emb = data.embedding ?? data.embeddings?.[0];
  const values: number[] | undefined = emb?.values;
  if (!values?.length) {
    throw new Error(
      `Gemini embedContent returned no vector (model=${model}). Response keys: ${Object.keys(data || {}).join(", ") || "(empty)"}`
    );
  }

  if (dimensionality !== 3072) {
    if (dimensionality !== values.length) {
      console.warn(
        `[nexus] Expected ${dimensionality}-dim embeddings but API returned ${values.length}. Verify EMBEDDING_DIMENSIONALITY and pgvector schema.`
      );
    }
    // Matryoshka truncation on gemini-embedding-001: Google recommends manual L2 renormalize for dims < 3072.
    return l2Normalize(values);
  }

  return values;
}

export async function embedTexts(
  texts: string[],
  intent: "document" | "query" = "document"
): Promise<number[][]> {
  const out: number[][] = [];
  for (const t of texts) {
    out.push(await embedText(t, intent));
  }
  return out;
}

export const chatModel = genAI.getGenerativeModel({ model: CHAT_MODEL });
export const visionModel = genAI.getGenerativeModel({ model: VISION_MODEL });

/**
 * OCR an image (PNG/JPG/WebP) using Gemini Vision.
 * Returns extracted text preserving layout where possible.
 */
export async function ocrImage(base64Data: string, mimeType: string): Promise<string> {
  const result = await visionModel.generateContent([
    {
      inlineData: { data: base64Data, mimeType },
    },
    {
      text:
        "Extract ALL text from this image exactly as it appears. " +
        "Preserve paragraph structure, headings, and lists. " +
        "If the image contains diagrams or figures, briefly describe them in [brackets]. " +
        "Do not add any commentary; return only the extracted content.",
    },
  ]);
  return result.response.text();
}

/**
 * OCR a PDF directly using Gemini Vision (for scanned PDFs where pdf-parse returns no text).
 * Accepts base64-encoded PDF bytes.
 */
export async function ocrPdf(base64Pdf: string): Promise<string> {
  const result = await visionModel.generateContent([
    {
      inlineData: { data: base64Pdf, mimeType: "application/pdf" },
    },
    {
      text:
        "Extract ALL text content from this PDF document exactly as it appears. " +
        "Preserve paragraph structure, headings, and lists. Process every page. " +
        "If pages contain diagrams or figures, briefly describe them in [brackets]. " +
        "Do not add commentary; return only the extracted content.",
    },
  ]);
  return result.response.text();
}

export async function generateAnswer(prompt: string): Promise<string> {
  const result = await chatModel.generateContent(prompt);
  return result.response.text();
}

/**
 * Gemini JSON mode reply for Nexus chat (plain `text` + rich `markdown` with cite markers [[S1]], ...).
 */
export async function generateStructuredRagAnswer(prompt: string): Promise<{
  text: string;
  markdown: string;
  raw?: string;
}> {
  const result = await chatModel.generateContent({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.35,
      // @google/generative-ai supports JSON payloads on recent Gemini endpoints
      responseMimeType: "application/json",
    },
  });
  const raw = result.response.text();
  try {
    let obj: Record<string, unknown> | null = null;
    try {
      obj = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      obj = parseLikelyJSONObject(raw);
    }
    if (
      !obj ||
      (typeof obj.text !== "string" && typeof obj.markdown !== "string")
    ) {
      obj = parseLikelyJSONObject(raw);
    }
    if (!obj) {
      throw new SyntaxError("not json");
    }
    const pair = coerceRagLmOutput(obj, raw);
    return { ...pair, raw };
  } catch {
    return { text: raw.trim(), markdown: "```text\n" + raw.trim() + "\n```", raw };
  }
}
