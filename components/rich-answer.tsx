"use client";

import ReactMarkdown from "react-markdown";
import "katex/dist/katex.min.css";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

import type { NexusChatSource } from "@/lib/nexus-chat-payload";
import { cn } from "@/lib/utils";

type Props = {
  markdown: string;
  sources: NexusChatSource[];
  className?: string;
};

/** Split Markdown so [[S1]] markers render as hoverable cite chips beside surrounding rich text */
export function RichAnswerBody({ markdown, sources, className }: Props) {
  const fragments = markdown.split(/(\[\[S\d+\]\])/g).filter(Boolean);

  return (
    <div className={cn("nexus-md text-sm leading-relaxed text-foreground", className)}>
      {fragments.map((frag, idx) =>
        frag.match(/^\[\[S\d+\]\]$/) ? (
          <CitationChip key={`c-${idx}`} token={frag} sources={sources} />
        ) : (
          <ReactMarkdown
            key={`md-${idx}`}
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeKatex]}
            components={{
              a: ({ children, ...rest }) => (
                <a {...rest} className="font-medium underline underline-offset-2" target="_blank" rel="noreferrer">
                  {children}
                </a>
              ),
              table: ({ children }) => (
                <div className="my-3 w-full overflow-x-auto rounded-lg border border-border">
                  <table className="w-full border-collapse text-left text-[13px]">{children}</table>
                </div>
              ),
              th: ({ children }) => (
                <th className="border border-border bg-muted px-3 py-2 font-semibold">{children}</th>
              ),
              td: ({ children }) => (
                <td className="border border-border px-3 py-2 align-top">{children}</td>
              ),
            }}
          >
            {frag}
          </ReactMarkdown>
        )
      )}
    </div>
  );
}

function CitationChip({ token, sources }: { token: string; sources: NexusChatSource[] }) {
  const m = token.match(/^\[\[S(\d+)\]\]$/);
  const n = m ? Number(m[1]) : NaN;
  const src = sources.find((s) => s.index === n);
  if (!src) {
    return (
      <span className="mx-px inline-block align-baseline text-[11px] text-muted-foreground" title={token}>
        [{n || "?"}]
      </span>
    );
  }
  const tooltip = [
    `${src.label} · ${src.similarity}% match`,
    src.filename,
    `chunk ${src.chunkIndex}`,
    "",
    src.excerpt,
  ].join("\n");

  return (
    <button
      type="button"
      title={tooltip}
      className="mx-px inline-flex h-[1.35em] min-w-[1.35em] cursor-help items-center justify-center rounded-full border border-border bg-secondary px-1 align-baseline text-[10px] font-semibold text-secondary-foreground transition-colors hover:border-primary hover:bg-accent"
      aria-label={`${src.label} from ${src.filename}`}
    >
      {n}
    </button>
  );
}
