"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { UploadCloud, CheckCircle2, Loader2, FileStack } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

type SingleSuccess = {
  batch: false;
  success: true;
  documentId: string;
  filename: string;
  sourceType: string;
  ocrUsed: boolean;
  charCount: number;
  chunksProcessed: number;
};

type BatchResponse = {
  batch: true;
  summary: { total: number; succeeded: number; failed: number };
  results: Omit<SingleSuccess, "batch">[];
  errors: { filename: string; error: string; status?: number }[];
};

const PIPELINE_STEPS = [
  "Upload",
  "Extract / OCR",
  "Chunk 500 / 50",
  "Embed 768-D",
  "pgvector",
];

/** Keep one multipart POST under common reverse-proxy limits (nginx default, dev proxies, etc.). */
const MAX_BATCH_BODY_BYTES = 10 * 1024 * 1024;

type ParsedUploadResponse =
  | { ok: true; data: unknown }
  | { ok: false; message: string; status: number };

function parseUploadResponse(text: string, status: number): ParsedUploadResponse {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      ok: false,
      status,
      message:
        status === 413
          ? "Payload too large (empty 413 response). Try fewer or smaller files per run, or raise your proxy body limit (e.g. nginx client_max_body_size)."
          : `Upload failed (HTTP ${status}).`,
    };
  }
  try {
    return { ok: true, data: JSON.parse(trimmed) as unknown };
  } catch {
    const hint =
      status === 413 || /entity too large|payload too large/i.test(trimmed)
        ? " The request body was rejected (often a ~4–10MB proxy cap or a combined batch that is too large). Upload in smaller batches or increase the server upload limit."
        : "";
    const snippet = trimmed.length > 200 ? `${trimmed.slice(0, 200)}…` : trimmed;
    return { ok: false, status, message: `${snippet}${hint}` };
  }
}

export default function UploadPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<"idle" | "uploading" | "done" | "error">("idle");
  const [single, setSingle] = useState<SingleSuccess | null>(null);
  const [batch, setBatch] = useState<BatchResponse | null>(null);
  const [error, setError] = useState<string>("");
  const [dragOver, setDragOver] = useState(false);

  const addFiles = (list: FileList | File[]) => {
    const arr = Array.from(list);
    setFiles((prev) => {
      const names = new Set(prev.map((p) => `${p.name}:${p.size}`));
      const next = [...prev];
      for (const f of arr) {
        const k = `${f.name}:${f.size}`;
        if (!names.has(k)) {
          names.add(k);
          next.push(f);
        }
      }
      return next;
    });
  };

  const handleUpload = async () => {
    if (files.length === 0) return;
    setStatus("uploading");
    setError("");
    setSingle(null);
    setBatch(null);

    const totalBytes = files.reduce((a, f) => a + f.size, 0);
    const shouldSplitBatch =
      files.length > 1 &&
      (totalBytes > MAX_BATCH_BODY_BYTES || files.some((f) => f.size > MAX_BATCH_BODY_BYTES));

    try {
      if (!shouldSplitBatch) {
        const formData = new FormData();
        for (const f of files) formData.append("files", f);
        const res = await fetch("/api/upload", { method: "POST", body: formData });
        const raw = await res.text();
        const parsed = parseUploadResponse(raw, res.status);
        if (!parsed.ok) {
          setError(parsed.message);
          setStatus("error");
          return;
        }
        const data = parsed.data as Record<string, unknown>;
        if (!res.ok) {
          const msg =
            (Array.isArray(data?.errors) && (data.errors as { error?: string }[])[0]?.error) ||
            (typeof data?.error === "string" ? data.error : null) ||
            "Upload failed.";
          setError(String(msg));
          setStatus("error");
          return;
        }

        if (data.batch === true) {
          const br = data as unknown as BatchResponse;
          setBatch(br);
          if (br.summary?.failed === br.summary?.total) {
            setStatus("error");
            setError(br.errors?.[0]?.error || "All files failed ingest.");
          } else {
            setStatus("done");
          }
          return;
        }

        if (data.batch === false && data.success) {
          setSingle(data as unknown as SingleSuccess);
          setStatus("done");
          return;
        }

        if (data.batch === false && typeof data.error === "string") {
          setError(data.error);
          setStatus("error");
          return;
        }

        setError("Unexpected upload response.");
        setStatus("error");
        return;
      }

      const results: Omit<SingleSuccess, "batch">[] = [];
      const errors: BatchResponse["errors"] = [];

      for (const f of files) {
        const fd = new FormData();
        fd.append("files", f);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const raw = await res.text();
        const parsed = parseUploadResponse(raw, res.status);
        if (!parsed.ok) {
          errors.push({ filename: f.name, error: parsed.message, status: res.status });
          continue;
        }
        const data = parsed.data as Record<string, unknown>;
        if (!res.ok) {
          const msg =
            (typeof data.error === "string" && data.error) ||
            `HTTP ${res.status}`;
          errors.push({ filename: f.name, error: msg, status: res.status });
          continue;
        }
        if (data.batch === false && data.success) {
          const row = data as unknown as SingleSuccess;
          results.push({
            success: true,
            documentId: row.documentId,
            filename: row.filename,
            sourceType: row.sourceType,
            ocrUsed: row.ocrUsed,
            charCount: row.charCount,
            chunksProcessed: row.chunksProcessed,
          });
        } else if (data.batch === false && typeof data.error === "string") {
          errors.push({ filename: f.name, error: data.error, status: res.status });
        } else {
          errors.push({ filename: f.name, error: "Unexpected response for this file.", status: res.status });
        }
      }

      const batchSummary: BatchResponse = {
        batch: true,
        summary: {
          total: files.length,
          succeeded: results.length,
          failed: errors.length,
        },
        results,
        errors,
      };
      setBatch(batchSummary);
      if (errors.length === files.length) {
        setStatus("error");
        setError(errors[0]?.error || "All files failed ingest.");
      } else {
        setStatus("done");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Network error.");
      setStatus("error");
    }
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-background px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Nexus · Ingest pipeline
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
            Add knowledge artifacts
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Upload one or many PDFs, images (OCR), Markdown, or plaintext files. Nexus processes them
            in parallel batches (bounded by <code className="rounded bg-muted px-1">UPLOAD_PARALLEL_CONCURRENCY</code>),
            chunks with overlap, embeds, and stores vectors in Postgres.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {PIPELINE_STEPS.map((step, i) => (
              <span key={step} className="flex items-center gap-2">
                <span className="rounded-md border border-border bg-card px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground shadow-sm">
                  {step}
                </span>
                {i < PIPELINE_STEPS.length - 1 && (
                  <span className="text-xs text-muted-foreground/60">·</span>
                )}
              </span>
            ))}
          </div>
        </div>

        <Card
          className={cn(
            "relative overflow-hidden border-2 shadow-sm transition-colors",
            dragOver ? "border-primary bg-primary/5" : "border-dashed border-border hover:border-muted-foreground/40"
          )}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
          }}
        >
          <CardHeader className="items-center pb-4 text-center">
            <UploadCloud className="mx-auto h-10 w-10 text-muted-foreground" strokeWidth={1.5} />
            <CardTitle className="sr-only">File drop zone</CardTitle>
            <CardDescription className="text-center">
              Drag files here or browse. Multi-select supported.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pb-10">
            <input
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,application/pdf,image/*,text/*"
              onChange={(e) => e.target.files?.length && addFiles(e.target.files)}
              className="hidden"
              id="file-input"
            />
            <label
              htmlFor="file-input"
              className="mx-auto flex cursor-pointer flex-col items-center gap-2 text-center text-sm font-medium text-foreground"
            >
              <span className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-xs font-semibold shadow-sm">
                <FileStack className="h-4 w-4" aria-hidden />
                Choose files
              </span>
              <span className="max-w-sm text-xs font-normal text-muted-foreground">
                {files.length === 0
                  ? "PDF, images, Markdown, TXT · multiple files ingested in parallel on the server."
                  : `${files.length} file(s) queued · ${(files.reduce((a, f) => a + f.size, 0) / 1024).toFixed(0)} KB total`}
              </span>
            </label>
            {files.length > 0 && (
              <ul className="mx-auto max-h-40 max-w-md space-y-1 overflow-y-auto rounded-lg border border-border bg-muted/40 p-3 text-left text-[12px]">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex justify-between gap-2">
                    <span className="truncate font-medium">{f.name}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {(f.size / 1024).toFixed(0)} KB
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {files.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mx-auto block text-xs text-muted-foreground"
                onClick={() => setFiles([])}
              >
                Clear queue
              </Button>
            )}
          </CardContent>
        </Card>

        <Button
          onClick={handleUpload}
          disabled={files.length === 0 || status === "uploading"}
          className="h-11 w-full rounded-lg text-base shadow-sm"
        >
          {status === "uploading" ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Ingesting {files.length || ""} file(s)…
            </span>
          ) : (
            "Run ingestion"
          )}
        </Button>

        {status === "uploading" && (
          <p className="text-center text-[11px] text-muted-foreground">
            Large scans may hit vision OCR latency. Partial results return per file in batch mode.
          </p>
        )}

        {status === "done" && single && (
          <DoneCard
            title="Ingestion complete"
            subtitle={
              single.ocrUsed
                ? "Vision OCR enriched this asset."
                : "Native extraction path succeeded."
            }
            ocrUsed={single.ocrUsed}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <StatCard label="Document ID" mono value={single.documentId} />
              <StatCard label="Source type" value={single.sourceType} />
              <StatCard label="Characters" value={single.charCount.toLocaleString()} />
              <StatCard label="Stored chunks" value={String(single.chunksProcessed)} large />
            </div>
            <Actions afterClear={() => setFiles([])} reset={() => setSingle(null)} onResetFlow={() => setStatus("idle")} />
          </DoneCard>
        )}

        {status === "done" && batch && (
          <Card className="border-border shadow-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Batch ingest summary</CardTitle>
              <CardDescription>
                {batch.summary.succeeded} succeeded · {batch.summary.failed} failed ·{" "}
                {batch.summary.total} total
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {batch.results.length > 0 && (
                <ul className="space-y-2 text-sm">
                  {batch.results.map((r) => (
                    <li key={r.documentId} className="flex items-start gap-2 rounded-lg border border-emerald-100 bg-emerald-50/40 p-3">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <div>
                        <p className="font-medium text-foreground">{r.filename}</p>
                        <p className="text-xs text-muted-foreground">
                          {r.chunksProcessed} chunks · {r.charCount.toLocaleString()} chars
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {batch.errors.length > 0 && (
                <ul className="space-y-2 text-sm">
                  {batch.errors.map((er, i) => (
                    <li key={`${er.filename}-${i}`} className="rounded-lg border border-red-200 bg-red-50/60 p-3 text-red-950">
                      <p className="font-medium">{er.filename}</p>
                      <p className="text-xs">{er.error}</p>
                    </li>
                  ))}
                </ul>
              )}
              <Actions afterClear={() => setFiles([])} reset={() => setBatch(null)} onResetFlow={() => setStatus("idle")} />
            </CardContent>
          </Card>
        )}

        {status === "error" && (
          <Card className="border-destructive/30 bg-destructive/5 shadow-sm">
            <CardHeader className="space-y-1">
              <CardTitle className="text-base text-destructive">Ingest issue</CardTitle>
              <CardDescription className="text-destructive">{error}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Check <code className="rounded bg-muted px-1">GOOGLE_AI_API_KEY</code> and{" "}
                <code className="rounded bg-muted px-1">DATABASE_URL</code>. Run{" "}
                <Link href="/api/init-db" className="underline underline-offset-2">
                  init-db
                </Link>{" "}
                once on new databases.
              </p>
              <Button variant="outline" onClick={() => setStatus("idle")}>
                Retry
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function DoneCard({
  title,
  subtitle,
  ocrUsed,
  children,
}: {
  title: string;
  subtitle: string;
  ocrUsed: boolean;
  children: ReactNode;
}) {
  return (
    <Card className="border-emerald-100 bg-emerald-50/50 shadow-md">
      <CardHeader className="flex-row flex-wrap gap-4 space-y-0 pb-6">
        <CheckCircle2 className="h-7 w-7 text-emerald-700" aria-hidden />
        <div className="min-w-0 flex-1">
          <CardTitle className="text-lg text-emerald-950">{title}</CardTitle>
          <CardDescription className="text-emerald-900/80">{subtitle}</CardDescription>
        </div>
        {ocrUsed && (
          <span className="rounded-md border border-violet-200 bg-white px-2 py-1 text-[11px] font-semibold text-violet-900">
            OCR
          </span>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {children}
        <p className="rounded-lg border border-border bg-background px-3 py-2 font-mono text-[11px] leading-relaxed text-muted-foreground">
          Chunks approximate 500 words with 50-word overlap · embeddings default to 768 dims in pgvector
          cosine space.
        </p>
      </CardContent>
    </Card>
  );
}

function Actions({
  afterClear,
  reset,
  onResetFlow,
}: {
  afterClear: () => void;
  reset: () => void;
  onResetFlow: () => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Button asChild variant="outline" className="h-11 rounded-lg bg-background shadow-sm">
        <Link href="/chat">Jump to Query</Link>
      </Button>
      <Button
        variant="secondary"
        className="h-11 rounded-lg"
        onClick={() => {
          afterClear();
          reset();
          onResetFlow();
        }}
      >
        Ingest more
      </Button>
    </div>
  );
}

function StatCard({
  label,
  value,
  mono,
  large,
}: {
  label: string;
  value: string;
  mono?: boolean;
  large?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-inner">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <div
        className={cn(
          "mt-1 break-all text-sm text-foreground",
          large && "text-3xl font-semibold tracking-tight",
          mono && "font-mono text-xs leading-relaxed text-primary"
        )}
      >
        {value}
      </div>
    </div>
  );
}
