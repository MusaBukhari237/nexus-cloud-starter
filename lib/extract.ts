import { ocrImage, ocrPdf } from "./ai";

// Lazy import keeps pdf-parse out of the edge bundle until needed
async function parsePdfBuffer(buf: Buffer): Promise<{ text: string; pages: number }> {
  // pdf-parse has a side-effect in index.js that tries to read a test file;
  // import the lib module directly to avoid that.
  // @ts-expect-error: pdf-parse submodule typing is absent upstream
  const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;
  const parsed = await pdfParse(buf);
  return { text: parsed.text || "", pages: parsed.numpages || 0 };
}

export type ExtractResult = {
  text: string;
  sourceType: "pdf" | "image" | "text";
  ocrUsed: boolean;
  pages?: number;
};

/**
 * Extracts text from an uploaded file.
 * - PDF: tries pdf-parse first, falls back to Gemini Vision OCR if text is sparse.
 * - Image (png/jpg/webp): always uses Gemini Vision OCR.
 * - Plain text / markdown: returned as-is.
 */
export async function extractTextFromFile(
  buffer: Buffer,
  mimeType: string,
  filename: string
): Promise<ExtractResult> {
  const lowerName = filename.toLowerCase();

  // --- Plain text / markdown ---
  if (
    mimeType.startsWith("text/") ||
    lowerName.endsWith(".txt") ||
    lowerName.endsWith(".md")
  ) {
    return {
      text: buffer.toString("utf-8"),
      sourceType: "text",
      ocrUsed: false,
    };
  }

  // --- Images: OCR via Gemini Vision ---
  if (mimeType.startsWith("image/")) {
    const base64 = buffer.toString("base64");
    const text = await ocrImage(base64, mimeType);
    return {
      text,
      sourceType: "image",
      ocrUsed: true,
    };
  }

  // --- PDF: try pdf-parse, fall back to vision OCR for scanned PDFs ---
  if (mimeType === "application/pdf" || lowerName.endsWith(".pdf")) {
    let text = "";
    let pages = 0;
    let parseError: unknown = null;
    try {
      const parsed = await parsePdfBuffer(buffer);
      text = parsed.text;
      pages = parsed.pages;
    } catch (err) {
      parseError = err;
    }

    // Heuristic: scanned PDFs usually return ~0 chars per page from pdf-parse.
    const avgCharsPerPage = pages > 0 ? text.length / pages : text.length;
    const looksScanned = text.trim().length < 100 || avgCharsPerPage < 40;

    if (looksScanned) {
      // Vercel/Gemini PDF inline limit is ~20MB. Guard against huge files.
      if (buffer.byteLength > 18 * 1024 * 1024) {
        if (parseError) throw parseError;
        // Return whatever pdf-parse got; better than nothing.
        return { text, sourceType: "pdf", ocrUsed: false, pages };
      }
      const base64 = buffer.toString("base64");
      const ocrText = await ocrPdf(base64);
      return {
        text: ocrText,
        sourceType: "pdf",
        ocrUsed: true,
        pages,
      };
    }

    return { text, sourceType: "pdf", ocrUsed: false, pages };
  }

  throw new Error(
    `Unsupported file type: ${mimeType || filename}. Use PDF, PNG/JPG/WebP, TXT, or MD.`
  );
}
