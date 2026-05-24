"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cpu, ExternalLink } from "lucide-react";

import { cn } from "@/lib/utils";

const NAV = [
  { href: "/upload", label: "Ingest" },
  { href: "/chat", label: "Query" },
  { href: "/documents", label: "Corpus" },
  { href: "/about", label: "About" },
] as const;

export function AppHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/75 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-2.5 rounded-md outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-sm ring-1 ring-black/5">
            <Cpu className="h-4 w-4" strokeWidth={2} aria-hidden />
          </span>
          <div className="flex flex-col leading-tight">
            <span className="text-[15px] font-semibold tracking-tight text-foreground">Nexus</span>
            <span className="hidden text-[10px] font-medium uppercase tracking-wider text-muted-foreground sm:block">
              Knowledge platform
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-0.5 sm:gap-1" aria-label="Primary">
          {NAV.map(({ href, label }) => {
            const active =
              pathname === href || Boolean(pathname?.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {label}
              </Link>
            );
          })}
          <a
            href="/api/mcp"
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "ml-1 inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors sm:ml-2",
              "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            MCP
            <ExternalLink className="h-3.5 w-3.5 opacity-60" aria-hidden />
          </a>
        </nav>
      </div>
    </header>
  );
}
