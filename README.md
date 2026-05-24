# Nexus

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Nexus** (Neural Knowledge Retrieval & Adaptive Learning Platform) is a **small open-source starter** for Retrieval-Augmented Generation (RAG) built with **Next.js**, **Prisma**, **Postgres**, and **pgvector**. Google AI Studio (Gemini family) powers chat, OCR, and embeddings. Optional **MCP-shaped JSON-RPC** helps you wire agents or CI without adopting the web UI.

The goal is **readable, linear code**, not enterprise framework sprawl useful when you want a base you can comprehend in an afternoon before customising ingest, retrieval, or UI.

Related docs:

- [Why Postgres pgvector here, limits, and scale tradeoffs](docs/pgvector-and-design-choices.md)
- [How to use this repo as a RAG seed or fork](docs/using-this-as-a-rag-seed.md)

---

## Highlights

| Area | What you get |
| --- | --- |
| **Ingest** | Upload PDF / image / text. PDF text via `pdf-parse`, scanned docs and images via Gemini Vision OCR. |
| **Chunking** | ~500-word segments with ~50-word overlap (`lib/chunker.ts`). |
| **Vectors** | `gemini-embedding-001` by default via REST `embedContent`, asymmetric task types (`RETRIEVAL_DOCUMENT` vs `QUESTION_ANSWERING`), default **768** dimensions aligned with Postgres `vector(768)`. |
| **Retrieval** | Cosine distance in Postgres, top-`k` retrieval, similarity threshold (“hallucination guard” style gate when nothing matches). |
| **Answers** | Cited completions from Gemini chat (`lib/ai.ts` + `/api/chat`). |
| **UI** | Lightweight pages: home, ingest, query, corpus. |
| **MCP-style API** | `GET` / `POST` [`/api/mcp`](app/api/mcp/route.ts) (JSON-RPC 2.0 for tools/list and tools/call). |

---

## Why Postgres pgvector (short version)

vectors live **next to** your relational data (documents, chunks, logs) in **one database**: fewer moving parts than running a standalone vector SaaS alongside Postgres early on. Postgres is not infinite scale for brute-force embeddings, but pgvector remains a pragmatic default until your metrics justify a specialised store.

See the **[longer rationale and pgvector limits](docs/pgvector-and-design-choices.md)** (approximate IVF recall, IVF vs HNSW, dimension churn, pooled connections).

---

## Quick start

**Prerequisites:** Node.js 18+, Postgres with **`pgvector` enabled** ([Neon](https://neon.tech) works well), Google AI Studio [API key](https://aistudio.google.com/app/apikey).

1. **Clone** and install:

   ```powershell
   git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git
   cd YOUR_REPO
   pnpm install
   ```

2. **Environment:** copy [.env.example](.env.example) to `.env.local` and fill in values (PowerShell):

   ```powershell
   Copy-Item .env.example .env.local
   ```

3. **Schema:**

   ```powershell
   pnpm run db:push
   ```

4. **Vector column + index (idempotent):** after the app serves once, visit **`GET /api/init-db`** (see `INIT_DB_TOKEN` below). Steps: extension, `embedding vector(768)`, IVFFlat cosine index (`lists = 10` in code today).

5. **Run:**

   ```powershell
   pnpm run dev
   ```

Open [http://localhost:3000](http://localhost:3000): ingest (`/upload`), query (`/chat`), corpus (`/documents`), About (`/about`).

---

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Postgres connection string; use pooled URL on serverless (for example Neon pooler host). Append `?sslmode=require` as your provider recommends. |
| `GOOGLE_AI_API_KEY` | Yes | Gemini REST access from Google AI Studio. |
| `INIT_DB_TOKEN` | Prod recommended | Optional secret. When set in production-like env, **`/api/init-db` requires `?token=`** query match. Dev without this token usually skips strict checks (see route). |
| `CHAT_MODEL` | No | Defaults to `gemini-2.5-flash`. Must expose `generateContent` for your key ( **`gemma-*`** ids often **404** on this API ). |
| `VISION_MODEL` | No | Defaults to `gemini-2.0-flash` for OCR-oriented multimodal calls. |
| `EMBEDDING_MODEL` | No | Defaults to `gemini-embedding-001` ( **`text-embedding-004`-style IDs are discontinued** on this API ). |
| `EMBEDDING_DIMENSIONALITY` | No | Default `768`. **Must match** the `vector(N)` dimension in Postgres. Today `init-db` hardcodes **`768`**; if you change N, edit [`app/api/init-db/route.ts`](app/api/init-db/route.ts) accordingly. |

Secrets never belong in Git. `.env*` files are [.gitignored](.gitignore).

---

## Project layout

```text
app/
  api/           # ingest, chat, documents, MCP, init-db (vector bootstrap)
  components/    # shared UI primitives and header
lib/
  ai.ts          # Gemini chat, OCR, embeddings (REST embedContent + L2 truncate norm)
  chunker.ts     # word-window chunk overlap
  extract.ts     # PDF / image / text extraction orchestration
  vector.ts      # JS vector -> pgvector literal
  db.ts          # Prisma singleton
prisma/
  schema.prisma  # relational models (embedding raw column added via init-db)
docs/
  *.md           # design notes for OSS readers
```

**Tuning knobs (retrieval)** live in [`app/api/chat/route.ts`](app/api/chat/route.ts):

- **`TOP_K`** (default `5`)
- **`SIMILARITY_THRESHOLD`** (default `0.55` cosine-style score after `1 - distance`)

Ingest limits (for example **`20 MB`** max upload) live in [`app/api/upload/route.ts`](app/api/upload/route.ts).

---

## Data flow

```mermaid
flowchart LR
  subgraph ingest
    Files[PDF image text]
    Ext[extract]
    Ch[chunkText]
    Emb[embedText document]
    DB[(Postgres Chunk.embedding)]
    Files --> Ext --> Ch --> Emb --> DB
  end
  subgraph query
    Q[user question]
    Eq[embedText query]
    Rag[ORDER BY cosine]
    LlM[generateAnswer]
    Q --> Eq --> Rag --> LlM
    DB --> Rag
  end
```

---

## MCP and automation

**`GET /api/mcp`** returns server metadata and tool names. **`POST /api/mcp`** speaks JSON-RPC 2.0 and forwards some tools toward existing HTTP endpoints (inspect [`app/api/mcp/route.ts`](app/api/mcp/route.ts)). Delete or rewrite if you prefer OpenAPI-only.

---

## Contributing, security, license

- [CONTRIBUTING.md](CONTRIBUTING.md)
- [SECURITY.md](SECURITY.md) (private advisory path for credible issues)
- [LICENSE](LICENSE) (MIT)

---

## Using this before you go public on GitHub

1. Replace **placeholder clone URL** above with your real repository.
2. Set **`repository`** (and optionally **`homepage`**, **`bugs`**) in [package.json](package.json).
3. Keep **`private": true`** in `package.json` if you never intend to **`npm publish`** (recommended for apps). Visibility on GitHub is controlled by repo settings, not this flag.
4. Fill in **SECURITY** contacts if you publish a maintenance email outside GitHub Advisories.

---

## FAQ

### Chat returns GoogleGenerativeAI 404 for the model

Use a **`gemini-*`** id that your key supports for `generateContent`. List models with `GET https://generativelanguage.googleapis.com/v1beta/models?key=YOUR_KEY` or pick one in AI Studio. Remove **`CHAT_MODEL=gemma-...`** from `.env.local`; those checkpoints usually **404** here. If **`gemini-2.5-flash`** fails, try **`CHAT_MODEL=gemini-2.0-flash`**.

### I changed embedding model or dimensions and search looks random

**Embeddings are tied to geometry.** Re-ingest chunks (or regenerate embeddings only if you script it). Never mix embeddings from incompatible models inside one index.

### Can I rip the UI but keep APIs?

Yes. Minimal surface is **`/api/upload`** and **`POST /api/chat`**. Steps in [Using this as a RAG seed](docs/using-this-as-a-rag-seed.md).

### Is this production-ready?

It is production-**possible** once you harden authentication, quotas, tenancy, retries, backups, telemetry, reranking, hybrid search and anything your compliance checklist demands treat this explicitly as **a seed**, not shrink-wrapped compliance software.
