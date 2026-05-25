"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FileText, ImageIcon, Trash2, FileType } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Doc = {
  id: string;
  filename: string;
  sourceType: string;
  ocrUsed: boolean;
  charCount: number;
  chunkCount: number;
  createdAt: string;
};

export default function DocumentsPage() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/documents", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Failed to load.");
        return;
      }
      setDocs(data.documents || []);
    } catch (err: any) {
      setError(err?.message || "Network error.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const onDelete = async (id: string) => {
    if (!confirm("Delete this document and all its chunks?")) return;
    await fetch(`/api/documents/${id}`, { method: "DELETE" });
    setDocs((p) => p.filter((d) => d.id !== id));
  };

  function SourceGlyph({ sourceType }: { sourceType: string }) {
    if (sourceType === "image") {
      return <ImageIcon className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />;
    }
    if (sourceType === "text") {
      return <FileType className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />;
    }
    return <FileText className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />;
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-background px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <Card className="mb-10 border-border/90 shadow-sm">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0 pb-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Nexus · Corpus
              </p>
              <CardTitle className="mt-2 text-2xl font-semibold">Document corpus</CardTitle>
              <CardDescription className="mt-2">
                Inspect ingested files, chunk cardinality, and metadata for each artifact.
              </CardDescription>
            </div>
            <Button asChild className="shrink-0 rounded-lg shadow-sm">
              <Link href="/upload">New ingest</Link>
            </Button>
          </CardHeader>
        </Card>

        {loading && (
          <p className="text-sm text-muted-foreground">Loading documents…</p>
        )}

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {!loading && !error && docs.length === 0 && (
          <Card className="border-dashed border-border/90 py-14 text-center shadow-none">
            <CardContent className="pt-0">
              <p className="text-sm text-muted-foreground">No documents indexed yet.</p>
              <Button asChild variant="outline" className="mt-6 rounded-lg bg-background shadow-sm">
                <Link href="/upload">Upload your first artifact</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {docs.length > 0 && (
          <ul className="space-y-3">
            {docs.map((d) => (
              <li key={d.id}>
                <Card className="border-border/90 transition-colors hover:bg-muted/20">
                  <CardContent className="flex gap-4 p-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-secondary ring-1 ring-border">
                      <SourceGlyph sourceType={d.sourceType} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium text-foreground">{d.filename}</span>
                        <span className="rounded-md border border-border bg-muted/70 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          {d.sourceType}
                        </span>
                        {d.ocrUsed && (
                          <span className="rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-950">
                            OCR
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {d.chunkCount} chunks · {d.charCount.toLocaleString()} characters ·{" "}
                        {new Date(d.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Remove document"
                      aria-label={`Delete ${d.filename}`}
                      className={cn(
                        "h-10 w-10 shrink-0 text-muted-foreground hover:text-destructive"
                      )}
                      onClick={() => onDelete(d.id)}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </Button>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
