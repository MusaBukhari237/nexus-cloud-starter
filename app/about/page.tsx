import type { Metadata } from "next";
import Link from "next/link";

import {
  CHAT_MODEL,
  EMBEDDING_DIMENSIONALITY,
  EMBEDDING_MODEL,
  VISION_MODEL,
} from "@/lib/ai";
import { NEXUS_CHAT_VERSION } from "@/lib/nexus-chat-payload";

export const metadata: Metadata = {
  title: "About · Nexus",
  description: "Stack overview, Gemini models, and API envelope for Nexus RAG.",
};

export default function AboutPage() {
  const chat =
    typeof process.env.CHAT_MODEL === "string" && process.env.CHAT_MODEL.trim()
      ? process.env.CHAT_MODEL.trim()
      : CHAT_MODEL;
  const vision =
    typeof process.env.VISION_MODEL === "string" && process.env.VISION_MODEL.trim()
      ? process.env.VISION_MODEL.trim()
      : VISION_MODEL;
  const embed =
    typeof process.env.EMBEDDING_MODEL === "string" && process.env.EMBEDDING_MODEL.trim()
      ? process.env.EMBEDDING_MODEL.trim()
      : EMBEDDING_MODEL;
  const dim = Number(process.env.EMBEDDING_DIMENSIONALITY || EMBEDDING_DIMENSIONALITY);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-background px-4 py-10 sm:px-6">
      <article className="mx-auto max-w-2xl space-y-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Nexus platform
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">About</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Open-stack reference RAG skeleton: ingestion, Gemini embeddings stored in Postgres with
            pgvector, cosine retrieval, and citation-aware answers returned as structured JSON usable
            from the REST API and MCP.
          </p>
        </div>

        <section className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-foreground">Runtime models (env overrides)</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
              <dt className="text-muted-foreground">Chat / JSON generation</dt>
              <dd>
                <code className="rounded bg-muted px-2 py-0.5 text-xs">{chat}</code>
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
              <dt className="text-muted-foreground">Vision OCR (PDF / image)</dt>
              <dd>
                <code className="rounded bg-muted px-2 py-0.5 text-xs">{vision}</code>
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
              <dt className="text-muted-foreground">Embeddings</dt>
              <dd>
                <code className="rounded bg-muted px-2 py-0.5 text-xs">{embed}</code> ·{" "}
                <span className="text-muted-foreground">{dim}-dim vector column</span>
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-muted-foreground">
            Values shown reflect your environment at request time. Defaults live in{" "}
            <code className="rounded bg-muted px-1">lib/ai.ts</code> when env vars are unset.
          </p>
        </section>

        <section className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-foreground">Chat response envelope</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Version <code className="rounded bg-muted px-1 text-xs">{NEXUS_CHAT_VERSION}</code> objects
            include:
          </p>
          <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-muted-foreground">
            <li>
              <code className="text-xs">text</code> plain language string
            </li>
            <li>
              <code className="text-xs">markdown</code> rich Markdown (GFM, KaTeX) with optional{" "}
              <code className="text-xs">[[S1]]</code> cite markers
            </li>
            <li>
              <code className="text-xs">sources[]</code> chunk ids, filenames, similarity, excerpts
            </li>
            <li>
              <code className="text-xs">hallucination_flag</code> when retrieval gate fails
            </li>
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            Legacy fields <code className="rounded bg-muted px-1">answer</code> and{" "}
            <code className="rounded bg-muted px-1">citations</code> mirror <code>text</code> and{" "}
            <code>sources</code> for older clients.
          </p>
        </section>

        <section className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-foreground">Application stack</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>Next.js 14 App Router, TypeScript, Tailwind CSS</li>
            <li>Prisma ORM on PostgreSQL with pgvector (IVFFlat cosine index via init route)</li>
            <li>Google AI Studio: Gemini JSON chat, multimodal OCR, REST embedContent</li>
            <li>Client rendering: react-markdown, remark-gfm, remark-math, rehype-katex</li>
            <li>Optional MCP JSON-RPC surface at <code className="rounded bg-muted px-1">/api/mcp</code></li>
          </ul>
        </section>

        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/chat" className="font-medium underline-offset-2 hover:underline">
            Open Query
          </Link>
          <Link href="/upload" className="font-medium underline-offset-2 hover:underline">
            Open Ingest
          </Link>
          <Link href="/" className="font-medium underline-offset-2 hover:underline">
            Home
          </Link>
        </div>
      </article>
    </div>
  );
}
