/**
 * Serialise a JS number[] into a pgvector literal: "[0.1,0.2,...]"
 * Trimmed/clamped to keep the SQL short.
 */
export function toVectorLiteral(vec: number[]): string {
  return "[" + vec.map((v) => Number(v).toFixed(6)).join(",") + "]";
}
