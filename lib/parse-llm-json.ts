/**
 * Best-effort parse for models that drift from strict JSON-only output.
 */
export function parseLikelyJSONObject(raw: string): Record<string, unknown> | null {
  let t = raw.trim();
  t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");

  const first = t.indexOf("{");
  if (first < 0) return null;

  let depth = 0;
  let end = -1;
  for (let i = first; i < t.length; i++) {
    const c = t[i];
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return null;

  const slice = t.slice(first, end + 1);
  try {
    return JSON.parse(slice) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function coerceRagLmOutput(obj: Record<string, unknown> | null, fallbackMarkdown: string) {
  const text = typeof obj?.text === "string" ? obj.text.trim() : "";
  const markdown = typeof obj?.markdown === "string" ? obj.markdown.trim() : "";
  if (!text && !markdown) {
    const plain = fallbackMarkdown.trim();
    return { text: plain, markdown: plain };
  }
  if (!markdown) {
    return { text, markdown: text };
  }
  if (!text) {
    return {
      text: markdown.replace(/\[\[S\d+\]\]/g, "").replace(/\$/g, "").replace(/#{1,6}\s+/g, "").slice(0, 8000),
      markdown,
    };
  }
  return { text, markdown };
}
