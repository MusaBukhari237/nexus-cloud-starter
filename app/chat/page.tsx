"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Layers, Loader2 } from "lucide-react";

import { RichAnswerBody } from "@/components/rich-answer";
import { Button } from "@/components/ui/button";
import type { NexusChatSource } from "@/lib/nexus-chat-payload";
import { cn } from "@/lib/utils";

type AssistantMessage = {
  role: "assistant";
  text: string;
  markdown: string;
  sources: NexusChatSource[];
  hallucination_flag?: boolean;
};

type Message = AssistantMessage | { role: "user"; content: string };

type DocSummary = {
  id: string;
  filename: string;
  chunkCount: number;
};

/** Normalize heterogeneous API payloads (legacy citations vs Nexus sources). */
function mergeSourcesFromApi(data: {
  sources?: NexusChatSource[];
  citations?: Array<Partial<NexusChatSource> & Record<string, unknown>>;
}): NexusChatSource[] {
  const list = Array.isArray(data.sources)
    ? data.sources
    : Array.isArray(data.citations)
      ? (data.citations as NexusChatSource[])
      : [];
  return list.map((s, i): NexusChatSource => ({
    id: typeof s?.id === "string" ? s.id : `row-${i}`,
    index: typeof s?.index === "number" ? s.index : i + 1,
    label: typeof s?.label === "string" ? s.label : `Source ${i + 1}`,
    chunkIndex: typeof s?.chunkIndex === "number" ? s.chunkIndex : 0,
    documentId: typeof s?.documentId === "string" ? s.documentId : "",
    filename: typeof s?.filename === "string" ? s.filename : "(unknown)",
    excerpt: typeof s?.excerpt === "string" ? s.excerpt : "",
    similarity: typeof s?.similarity === "number" ? s.similarity : 0,
  }));
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [corpLoadError, setCorpLoadError] = useState<string>("");
  const [scopeDocId, setScopeDocId] = useState<string>("");
  const [viewModes, setViewModes] = useState<Record<number, "rich" | "plain">>({});
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/documents", { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (cancelled) return;
        if (!r.ok) {
          setDocs([]);
          setCorpLoadError(
            typeof (data as { error?: string }).error === "string"
              ? (data as { error: string }).error
              : "Could not load corpus from the server."
          );
          return;
        }
        setCorpLoadError("");
        setDocs(Array.isArray(data.documents) ? data.documents : []);
      })
      .catch(() => {
        if (!cancelled) {
          setDocs([]);
          setCorpLoadError("Network error loading corpus.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const question = input.trim();
    setInput("");
    setMessages((p) => [...p, { role: "user", content: question }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, documentId: scopeDocId || undefined }),
      });
      const data = await res.json();

      if (!res.ok) {
        const errTxt = typeof data?.error === "string" ? data.error : "RAG pipeline failed.";
        setMessages((p) => [
          ...p,
          {
            role: "assistant",
            text: `Error: ${errTxt}`,
            markdown: `**Error**\n\n${errTxt}`,
            sources: [],
            hallucination_flag: false,
          },
        ]);
        return;
      }

      const src = mergeSourcesFromApi(data);
      const plain =
        (typeof data.text === "string" && data.text.trim()) ||
        String(data.answer || "").trim();
      let md =
        (typeof data.markdown === "string" && data.markdown.trim()) ||
        String(data.answer || data.text || "").trim();
      if (!md && plain) md = plain;

      setMessages((p) => [
        ...p,
        {
          role: "assistant",
          text: plain,
          markdown: md,
          sources: src,
          hallucination_flag: Boolean(data.hallucination_flag),
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((p) => [
        ...p,
        {
          role: "assistant",
          text: `Network error: ${msg}`,
          markdown: "```text\nNetwork error\n" + msg + "\n```",
          sources: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const suggested = [
    "Summarize the key concepts",
    "What are the main learning objectives?",
    "Draft one practice question from this corpus",
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-background">
      <div
        className={cn(
          "mx-auto flex min-h-[calc(100vh-3.5rem)] w-full max-w-5xl flex-col px-4 sm:px-6",
          "lg:flex-row lg:divide-x lg:divide-border/70"
        )}
      >
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="border-b border-border bg-card px-0 py-3">
            <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-sm font-semibold text-foreground">Query workspace</h1>
              <p className="text-xs text-muted-foreground">
                API returns structured JSON (<code className="text-[11px]">text</code>,{" "}
                <code className="text-[11px]">markdown</code>,{" "}
                <code className="text-[11px]">sources</code>) plus MCP-compatible strings
              </p>
              {corpLoadError && (
                <p className="mt-2 text-xs font-medium text-destructive">{corpLoadError}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={scopeDocId}
                onChange={(e) => setScopeDocId(e.target.value)}
                title="Restrict retrieval to one document"
                className={cn(
                  "rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground shadow-sm",
                  "focus:outline-none focus:ring-2 focus:ring-ring"
                )}
              >
                <option value="">All corpus ({docs.length})</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.filename} ({d.chunkCount})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto py-8">
          <div className="mx-auto w-full max-w-3xl space-y-6">
            {messages.length === 0 && (
              <div className="py-12 text-center lg:text-left">
                <p className="text-sm font-medium text-foreground">
                  Grounded answers with rich Markdown rendering
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Inline citation chips map to <strong>sources[]</strong> from the backend. Hover a
                  numbered chip for the excerpt tooltip. Toggle plain text versus rendered Markdown plus
                  math (KaTeX) and tables where the model emits them.
                </p>
                {docs.length === 0 ? (
                  <div className="mx-auto mt-8 inline-block rounded-lg border border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground lg:mx-0">
                    No corpus yet.{" "}
                    <Link href="/upload" className="font-medium text-foreground underline underline-offset-2">
                      Ingest documents
                    </Link>
                    .
                  </div>
                ) : (
                  <div className="mt-8 flex flex-wrap justify-center gap-2 lg:justify-start">
                    {suggested.map((q) => (
                      <Button
                        key={q}
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-auto rounded-full px-4 py-2 font-normal normal-case shadow-none"
                        onClick={() => setInput(q)}
                      >
                        {q}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}>
                <div className={msg.role === "user" ? "max-w-xl" : "w-full"}>
                  {msg.role === "user" ? (
                    <div className="rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-sm text-primary-foreground shadow-sm">
                      {msg.content}
                    </div>
                  ) : (
                    <AssistantBubble
                      msg={msg}
                      bubbleIndex={i}
                      expanded={expanded}
                      setExpanded={setExpanded}
                      viewMode={viewModes[i] ?? "rich"}
                      onViewToggle={() =>
                        setViewModes((prev) => ({
                          ...prev,
                          [i]: prev[i] === "plain" ? "rich" : "plain",
                        }))
                      }
                    />
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground shadow-sm">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                  Searching vectors and drafting structured JSON reply…
                </div>
              </div>
            )}
          </div>
        </div>

        <footer className="border-t border-border bg-background/80 px-0 py-4 backdrop-blur-md">
          <div className="mx-auto w-full max-w-3xl space-y-2">
            <div className="flex gap-3">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                placeholder={
                  docs.length === 0 ? "Ingest documents first" : "Ask about your corpus…"
                }
                disabled={docs.length === 0}
                className={cn(
                  "min-h-[48px] flex-1 rounded-lg border border-input bg-background px-4 py-3 text-sm shadow-sm",
                  "placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  "disabled:cursor-not-allowed disabled:opacity-50"
                )}
              />
              <Button onClick={sendMessage} disabled={loading || !input.trim() || docs.length === 0}>
                Send
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>Payload version nexus.chat.v1 · MCP mirrors the same object</span>
              <Link href="/about" className="font-medium underline-offset-2 hover:underline">
                Stack · models
              </Link>
            </div>
          </div>
        </footer>
      </section>

      <aside className="hidden w-full shrink-0 bg-muted/15 p-4 text-xs lg:block lg:w-[min(280px,_32%)] xl:w-[300px]">
        <div className="sticky top-[4rem] space-y-3 lg:pt-2">
          <p className="flex items-center gap-2 font-semibold text-foreground">
            <Layers className="h-4 w-4" aria-hidden /> Response envelope
          </p>
          <ul className="list-inside list-disc space-y-1 text-muted-foreground">
            <li>
              <code className="rounded bg-muted px-1 text-[11px]">text</code> Plain string for previews
              and logs.
            </li>
            <li>
              <code className="rounded bg-muted px-1 text-[11px]">markdown</code> Rich answer (GFM,
              KaTeX, tables) with optional <code>[[S1]]</code> cite markers.
            </li>
            <li>
              <code className="rounded bg-muted px-1 text-[11px]">sources[]</code> Postgres chunk ids
              plus excerpts for hover and MCP consumers.
            </li>
          </ul>
          <Link href="/about" className="block font-medium underline-offset-2 hover:underline">
            Read defaults on About
          </Link>
        </div>
      </aside>
    </div>
    </div>
  );
}

function AssistantBubble({
  msg,
  bubbleIndex,
  expanded,
  setExpanded,
  viewMode,
  onViewToggle,
}: {
  msg: AssistantMessage;
  bubbleIndex: number;
  expanded: string | null;
  setExpanded: (k: string | null) => void;
  viewMode: "rich" | "plain";
  onViewToggle: () => void;
}) {
  const hasRich = Boolean(msg.markdown?.trim());
  const effectiveMode: "rich" | "plain" = hasRich ? viewMode : "plain";

  return (
    <div className="space-y-3">
      {msg.hallucination_flag && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span className="shrink-0 font-semibold">!</span>
          <span className="leading-relaxed">
            Nothing retrieved above the similarity gate. Responses are confined to admitting that
            lack of grounding.
          </span>
        </div>
      )}

      <div className="rounded-2xl rounded-tl-sm border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Assistant · JSON fields
          </div>
          <div className="flex flex-wrap gap-1">
            {hasRich && (
              <Button
                type="button"
                size="sm"
                variant={viewMode === "rich" ? "secondary" : "ghost"}
                className="h-8 px-3 text-[11px]"
                onClick={onViewToggle}
              >
                {viewMode === "rich" ? "Rich Markdown" : "Plain text"}
              </Button>
            )}
            <span className="inline-flex h-8 items-center rounded-md border border-border bg-muted/40 px-2 text-[11px] font-medium text-muted-foreground">
              {msg.sources.length} sources
            </span>
          </div>
        </div>
        <div className="px-4 py-3">
          {effectiveMode === "rich" ? (
            <RichAnswerBody markdown={msg.markdown} sources={msg.sources} />
          ) : (
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-card-foreground">
              {msg.text || msg.markdown}
            </div>
          )}
        </div>
      </div>

      {msg.sources.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Source rails (parity with sources[])
          </p>
          <div className="space-y-2">
            {msg.sources.map((c, ci) => {
              const key = `${bubbleIndex}-${ci}`;
              const open = expanded === key;
              return (
                <div key={ci} className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/60"
                    onClick={() => setExpanded(open ? null : key)}
                    title={`${c.filename} · chunk ${c.chunkIndex}`}
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px]">
                        {c.label}
                      </span>
                      <span className="truncate">{c.filename}</span>
                      <span className="text-muted-foreground">chunk {c.chunkIndex}</span>
                    </div>
                    <span className="font-mono text-emerald-700">{c.similarity}%</span>
                  </button>
                  {open && (
                    <div className="border-t border-border bg-muted/30 px-3 py-2 font-mono text-[11px] text-muted-foreground">
                      id <code className="rounded bg-background px-1">{c.id}</code>
                      <p className="mt-2 whitespace-pre-wrap leading-relaxed">{c.excerpt}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
