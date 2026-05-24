import Link from "next/link";
import { Plug, Layers, MessageSquare, Library, Info } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const MODULES = [
  {
    href: "/upload",
    icon: Layers,
    title: "Knowledge ingest",
    body: "Bring PDFs, images, or text through extraction with OCR fallback, chunking with overlap, embedding, and vector storage.",
    cta: "Open ingest",
    variant: "default" as const,
  },
  {
    href: "/chat",
    icon: MessageSquare,
    title: "Grounded query",
    body: "Ask questions constrained to what is in your corpus. Answers include expandable citations with similarity scoring.",
    cta: "Open query",
    variant: "default" as const,
  },
  {
    href: "/documents",
    icon: Library,
    title: "Corpus management",
    body: "Review ingested assets, inspect chunk density, or remove obsolete material and its vectors in one step.",
    cta: "View corpus",
    variant: "default" as const,
  },
  {
    href: "/about",
    icon: Info,
    title: "Stack & envelope",
    body: "Runtime model defaults (overridable by env), the nexus.chat.v1 payload shape with text/markdown/sources, and how MCP mirrors the same JSON.",
    cta: "Open About",
    variant: "secondary" as const,
  },
  {
    href: "/api/mcp",
    external: true,
    icon: Plug,
    title: "MCP interface",
    body: "JSON-RPC 2.0 surface for tooling: structured search and answer flows without locking you to any single frontend.",
    cta: "Inspect MCP",
    variant: "outline" as const,
  },
];

export default function Home() {
  return (
    <div className="relative min-h-[calc(100vh-3.5rem)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,hsl(var(--accent)/0.55),transparent)]"
      />

      <div className="mx-auto max-w-5xl px-4 pb-24 pt-12 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Nexus platform
          </p>
          <h1 className="mt-3 text-balance text-[1.65rem] font-semibold leading-snug tracking-tight text-foreground sm:text-[2.125rem]">
            Nexus, Neural Knowledge Retrieval & Adaptive Learning Platform
          </h1>
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground sm:text-[17px]">
            Structured ingest, cosine retrieval from Postgres, citations on every substantive answer,
            and JSON-RPC MCP endpoints so product teams can bolt on alternative experiences.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" className="rounded-lg px-6 shadow-sm">
              <Link href="/upload">Begin ingest</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-lg bg-background">
              <Link href="/chat">Run a query</Link>
            </Button>
          </div>
        </div>

        <div className="mt-16 grid gap-4 sm:grid-cols-2">
          {MODULES.map(
            ({
              href,
              icon: Icon,
              title,
              body,
              cta,
              variant,
              external,
            }: (typeof MODULES)[number]) => (
              <Card
                key={href}
                className="group border-border/90 transition-shadow hover:shadow-md"
              >
                <CardHeader>
                  <div className="mb-3 flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-secondary-foreground ring-1 ring-border">
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    </span>
                    <CardTitle className="text-base font-semibold">{title}</CardTitle>
                  </div>
                  <CardDescription className="text-sm leading-relaxed">{body}</CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <Button asChild variant={variant} size="sm" className="rounded-md">
                    {external ? (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {cta}
                      </a>
                    ) : (
                      <Link href={href}>{cta}</Link>
                    )}
                  </Button>
                </CardContent>
              </Card>
            )
          )}
        </div>

        <div className="mt-12 rounded-xl border border-dashed border-border bg-card/80 p-6 text-center shadow-sm backdrop-blur-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Stack footprint
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Next.js 14 · Prisma · Neon Postgres · pgvector · Google AI Studio (Gemini family for OCR,
            chat, embeddings). Self-hosted Postgres or alternate model hosts work by swapping
            environment targets only.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 border-t border-border pt-6 text-xs text-muted-foreground">
            New deployment? Configure <code className="rounded bg-muted px-1.5 py-0.5">DATABASE_URL</code>{" "}
            and <code className="rounded bg-muted px-1.5 py-0.5">GOOGLE_AI_API_KEY</code>, then call{" "}
            <a href="/api/init-db" className="font-medium text-foreground underline underline-offset-2">
              /api/init-db
            </a>{" "}
            once to prepare vector storage.
          </div>
        </div>
      </div>
    </div>
  );
}
