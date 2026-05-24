# Postgres + pgvector: why this stack and what breaks first

This document explains why Nexus uses **PostgreSQL with the pgvector extension** instead of a dedicated vector database, and what limits matter when you fork the project into a heavier product.

## Why Postgres pgvector here

pgvector lands vectors **in the same database** as relational metadata (`Document`, `Chunk`, audit rows). Benefits for a starter RAG build:

| Benefit | Practical effect |
| --- | --- |
| One system of record | You already need Postgres for Prisma entities. Vectors piggy-back without syncing two stores. |
| Transactions | Ingest pipelines can attach rows and embeddings with normal SQL semantics rollback is straightforward. |
| Ops simplicity | No extra hosted service to procure, credential, monitor, or back up if you live in Postgres already. |
| Good enough throughput at prototype scale | For modest corpora tens of thousands to low hundreds of thousands of chunks tuning often matters more than the brand of vector backend. |

For many teams shipping an MVP RAG internally, Postgres is the shortest path **before** committing to Pinecone, Weaviate, Qdrant, Milvus, and similar specialty systems.

## What pgvector is not pretending to do

Dedicated vector databases often ship rich index maintenance, clustering, quantization, reranking hooks, multi-tenant sharding primitives, or managed ingestion pipelines Postgres can approximate these, but **you assemble** them yourself.

Treat this starter as **educationally complete** yet **production-incomplete** depending on SLA, corpus size, latency SLOs, and compliance overhead.

## Concrete limits you will hit sooner or later

### 1) Index type and approximate search

This repository creates an **IVFFlat cosine index** in [`/api/init-db`](../app/api/init-db/route.ts). IVF indexes are approximate: recall can drop versus brute-force compare all rows if `lists`, probes (`ivfflat.probes`), or corpus growth are mismatched.

- **Small data** may still run acceptably fast with sequential scans depending on planner choices.
- **Large data** demands index tuning experiments and possibly migrating to **HNSW** (where available in your Postgres or pgvector build) plus monitoring.

Symptoms of bad IVF settings: noticeably worse retrieval recall, flaky answers, chunks that ought to rank highly never appearing in `TOP_K`.

### 2) Scale and brute-force cliffs

Eventually cost grows with corpus size and embedding dimension:

- Larger tables mean heavier index builds, more RAM, longer vacuum and autovacuum work.
- Extremely large embeddings (for example pushing thousands of dimensions) multiply storage IO and heap pressure.

Pgvector scales for many workloads, but global internet scale search clusters are unlikely to mirror a single-node hobby Postgres without horizontal design.

### 3) Dimensionality coupling

Chunks are persisted as **`vector(dim)`**. If you swap embedding providers or dimensionalities, numeric vectors are **not compatible** mixed in one index you must **rebuild or re-ingest**.

This repo intentionally defaults **768** for Google `gemini-embedding-001` Matryoshka truncation to match simplicity and Neon bill size.

### 4) Hosted Postgres connection patterns

Platforms like Neon pair well with serverless frameworks, yet **connections are finite**:

- Prefer **pooler URLs** (`-pooler` style host paths in Neon parlance).
- Avoid opening a naive connection storm per invocation in hot paths migrate long-lived pooling if you refactor.

Cold starts combined with pooled connections routinely surprise first deployments.

### 5) Ranking quality beyond cosine

Cosine similarity is one signal. Missing pieces you may add downstream:

| Piece | Gap it closes |
| --- | --- |
| Hybrid search | lexical match + vector |
| Metadata filters | user, tenancy, freshness, confidentiality |
| Reranking | cross encoder or lightweight reranker over top `K'` |
| Query rewrite | conversational follow-ups condensed into retrieval queries |

Nothing here is Postgres-specific; Postgres just stores the embeddings you still design the retrieval ladder.

### 6) Full-text ingestion limits

Upstream limits come from Gemini vision PDF inline sizes, OCR costs, timeouts, chunk word counts (`lib/chunker.ts`), upload byte caps (`app/api/upload/route.ts`). These constrain **coverage**, not Postgres itself.

---

**Bottom line:** pgvector shines when you want **simple, honest RAG scaffolding** rooted in Postgres. Migrate to specialty vector infra when benchmarks, SLA, multi-region, or corpus scale demand it rather than prematurely.
