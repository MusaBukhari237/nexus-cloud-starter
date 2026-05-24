# Using Nexus as a base or seed for your own RAG

This codebase is trimmed on purpose fewer moving parts means easier reading and rewriting. Expect to grow it into production rather than cloning it verbatim at scale.

Below is how to steer it deliberately.

## What you get out of the box

| Layer | Where it lives | Change frequency when forking |
| --- | --- | --- |
| Ingest pipeline | [`app/api/upload`](../app/api/upload/route.ts), [`lib/extract.ts`](../lib/extract.ts), [`lib/chunker.ts`](../lib/chunker.ts) | High if formats or chunk policy differ |
| Embeddings | [`lib/ai.ts`](../lib/ai.ts) REST `embedContent` | Swap provider here first |
| Vector storage | Postgres + `/api/init-db` | Tune index or dimension here |
| Retrieval + generation | [`app/api/chat/route.ts`](../app/api/chat/route.ts) | High for prompts, thresholds, citations |
| Optional tools | [`app/api/mcp/route.ts`](../app/api/mcp/route.ts) | Keep or strip |
| UI | [`app/`](../app/) | Swap for your product shell |

Minimal RAG skeleton is essentially **three files** mentally:

```text
lib/ai.ts        -> embeddings + LLM adapters
lib/chunker.ts   -> textual units you retrieve
app/api/chat/    -> search + grounding + citations
```

## Smallest forks

### Fork A UI only, reuse APIs

Rip `app/*/page.tsx` and replace routes with Next.js/React you already own wire your UI to `/api/upload` and `/api/chat` payloads.

### Fork B provider swap embeddings

Rewrite `embedText()` in [`lib/ai.ts`](../lib/ai.ts) to call OpenAI, Cohere, Voyage, or self-hosted ONNX.

Checklist:

- Match **vector dimensionality** (`EMBEDDING_DIMENSIONALITY` and Prisma-compatible raw SQL migrations).
- Recompute **all embeddings** stored in Postgres after dimensional or model changes mixed spaces give nonsense similarity.
- If your provider distinguishes **document vs query** embeddings, replicate the `intent: "document" | "query"` split used now.

### Fork C retrieval upgrade

Tune or replace cosine SQL in [`app/api/chat/route.ts`](../app/api/chat/route.ts):

- Raise or lower **`SIMILARITY_THRESHOLD`** (`0..1` cosine-derived score here).
- Change **`TOP_K`** for context window budgeting.
- Add SQL `WHERE` metadata filters ACLs, workspaces, TTL.
- Optionally add **prefilter** lexical search hybrid before vector stage.

### Fork D ditch pgvector migrate out

Persist chunk tables in Postgres metadata only move vectors elsewhere.

You still owe the codebase a **`vectorLiteral` analogue** feeding your external retrieval client and a rewrite of retrieval SQL glue.

## MCP tools

`/api/mcp` is a pragmatic JSON-RPC shape for scripted tests and agent demos. Strip it if MCP does not belong in your OSS surface export the same payloads from CLI scripts instead.

## Testing strategy as you grow

| Stage | Sanity signal |
| --- | --- |
| Local ingest | Successful chunk rows and non-null embeddings |
| Local query | Returned citations resemble expected passages |
| Staging recall | Held-out QA pairs recall at acceptable rate |
| Abuse | Prompt injection hardening layered above retrieval |

Production hardening routinely adds authenticated routes, quotas, tenancy, auditing, retries, backoff, caching, rerankers Nexus does none of those by default keep that explicit when you advertise your fork.

## Philosophy

Prefer **straight-line code** (`embed -> store -> cosine -> augment prompt`) until metrics prove complexity. Complexity includes microservices caches feature flags prematurely.

Iterate when latency, quality, multi-tenant isolation, or cost force the next layer rather than preemptively duplicating infra from enterprise reference architectures.
