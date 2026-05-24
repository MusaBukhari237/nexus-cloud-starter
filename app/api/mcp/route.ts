import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const TOOLS = [
  {
    name: "search_knowledge_base",
    description: "Semantic search over uploaded knowledge documents (pgvector cosine).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query or analyst question" },
        documentId: { type: "string", description: "Optional: scope to a specific document" },
        topK: { type: "number", description: "Number of chunks to return (default 5)" },
      },
      required: ["query"],
    },
  },
  {
    name: "answer_question",
    description:
      "RAG Q&A: cosine retrieval plus JSON answer { text, markdown, sources[], version nexus.chat.v1 } (aliased as answer/citations).",
    inputSchema: {
      type: "object",
      properties: {
        question: { type: "string" },
        documentId: { type: "string" },
      },
      required: ["question"],
    },
  },
  {
    name: "generate_quiz",
    description: "Generate quiz-style questions from a document topic (adaptive-learning preview tool).",
    inputSchema: {
      type: "object",
      properties: {
        topic: { type: "string" },
        documentId: { type: "string" },
        numQuestions: { type: "number" },
      },
      required: ["topic"],
    },
  },
];

function jsonRpcOk(id: any, result: any) {
  return NextResponse.json({ jsonrpc: "2.0", id, result });
}
function jsonRpcErr(id: any, code: number, message: string) {
  return NextResponse.json({ jsonrpc: "2.0", id, error: { code, message } });
}

export async function GET() {
  return NextResponse.json({
    name: "Nexus MCP Server",
    version: "0.1.0",
    protocol: "JSON-RPC 2.0",
    endpoint: "POST /api/mcp",
    tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
    chat_response_envelope: {
      description:
        "POST /api/chat and tools that call it return nexus.chat.v1 JSON: { version, text, markdown, sources[], hallucination_flag, retrieved } plus legacy answer/citations aliases.",
      example_shape: {
        version: "nexus.chat.v1",
        text: "Plain summary string",
        markdown:
          "## Heading\nUse **GFM**, tables, $x^2$ math, and inline [[S1]] markers that map to sources[0].",
        sources: [
          {
            id: "chunk_cuid",
            index: 1,
            label: "Source 1",
            chunkIndex: 0,
            documentId: "doc_cuid",
            filename: "example.pdf",
            excerpt: "...",
            similarity: 82,
          },
        ],
        hallucination_flag: false,
        retrieved: 5,
      },
    },
    example_request: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "answer_question",
        arguments: { question: "What are the main concepts?" },
      },
    },
  });
}

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonRpcErr(null, -32700, "Parse error");
  }

  const { jsonrpc, method, params, id } = body || {};
  if (jsonrpc !== "2.0") return jsonRpcErr(id ?? null, -32600, "Invalid Request: jsonrpc must be 2.0");

  switch (method) {
    case "initialize":
      return jsonRpcOk(id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "nexus-mcp", version: "0.1.0" },
      });

    case "tools/list":
      return jsonRpcOk(id, { tools: TOOLS });

    case "tools/call": {
      const name = params?.name;
      const args = params?.arguments || {};
      const baseUrl = req.nextUrl.origin;

      if (name === "answer_question" || name === "search_knowledge_base") {
        const question = args.query || args.question;
        if (!question) return jsonRpcErr(id, -32602, "Missing 'question' / 'query' argument");

        const res = await fetch(`${baseUrl}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question, documentId: args.documentId }),
        });
        const data = await res.json();
        return jsonRpcOk(id, {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          isError: !res.ok,
        });
      }

      if (name === "generate_quiz") {
        // Stub: in the full build this will use the adaptive layer (A3).
        return jsonRpcOk(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  topic: args.topic,
                  questions: [
                    {
                      q: `Explain the main concept of "${args.topic}" in your own words.`,
                      type: "short_answer",
                      source: "adaptive_layer_stub",
                    },
                    {
                      q: `Which of the following is most closely related to "${args.topic}"?`,
                      type: "multiple_choice",
                      choices: ["Option A", "Option B", "Option C", "Option D"],
                      source: "adaptive_layer_stub",
                    },
                  ],
                  note: "Full quiz generation implemented in A3 phase",
                },
                null,
                2
              ),
            },
          ],
          isError: false,
        });
      }

      return jsonRpcErr(id, -32601, `Tool '${name}' not found`);
    }

    default:
      return jsonRpcErr(id ?? null, -32601, `Method '${method}' not found`);
  }
}
