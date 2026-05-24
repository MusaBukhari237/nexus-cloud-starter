/**
 * Canonical RAG assistant payload shared by REST chat, MCP tools, and the Query UI (v1).
 */
export const NEXUS_CHAT_VERSION = "nexus.chat.v1" as const;

export type NexusChatSource = {
  /** Postgres Chunk.id */
  id: string;
  /** 1-based index aligned with prompt [Source N] and inline [[SN]] markers */
  index: number;
  label: string;
  chunkIndex: number;
  documentId: string;
  filename: string;
  excerpt: string;
  similarity: number;
};

export type NexusChatPayloadV1 = {
  version: typeof NEXUS_CHAT_VERSION;
  text: string;
  /** GitHub-flavored markdown with optional [[S1]],[[S2]], ... inline cite markers matching source index */
  markdown: string;
  sources: NexusChatSource[];
  hallucination_flag: boolean;
  retrieved: number;
};

export function emptyPayload(
  hallucination_flag: boolean,
  retrieved: number,
  fallbackText: string
): NexusChatPayloadV1 {
  return {
    version: NEXUS_CHAT_VERSION,
    text: fallbackText,
    markdown: fallbackText ? `> ${fallbackText.replace(/\n/g, "\n> ")}` : "",
    sources: [],
    hallucination_flag,
    retrieved,
  };
}
