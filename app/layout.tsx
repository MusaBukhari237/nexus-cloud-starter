import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { AppHeader } from "@/components/app-header";

import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "Nexus: Neural Knowledge Retrieval & Adaptive Learning Platform",
  description:
    "Nexus is a retrieval and learning workspace covering ingestion, pgvector-backed search, citations, and MCP-style JSON-RPC tooling.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen font-sans antialiased`}>
        <AppHeader />
        <main>{children}</main>
      </body>
    </html>
  );
}
