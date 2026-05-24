export type Chunk = {
  content: string;
  index: number;
  charStart: number;
  charEnd: number;
};

/**
 * Splits text into ~500-word chunks with 50-word overlap.
 * Tracks original character offsets for citation purposes.
 */
export function chunkText(text: string, chunkSize = 500, overlap = 50): Chunk[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  // Walk by words while tracking offsets in the cleaned text
  const wordRegex = /\S+/g;
  const matches: { word: string; start: number; end: number }[] = [];
  let m;
  while ((m = wordRegex.exec(cleaned)) !== null) {
    matches.push({ word: m[0], start: m.index, end: m.index + m[0].length });
  }

  const chunks: Chunk[] = [];
  let i = 0;
  let idx = 0;
  while (i < matches.length) {
    const slice = matches.slice(i, i + chunkSize);
    if (slice.length === 0) break;
    const content = slice.map((w) => w.word).join(" ");
    chunks.push({
      content,
      index: idx++,
      charStart: slice[0].start,
      charEnd: slice[slice.length - 1].end,
    });
    if (i + chunkSize >= matches.length) break;
    i += chunkSize - overlap;
  }
  return chunks;
}
