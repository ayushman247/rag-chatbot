import { NextRequest } from "next/server";
import { retrieveChunks } from "@/lib/store";
import { llm } from "@/lib/llm";
import { sseEvent, sseHeaders } from "@/lib/sse";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const { question } = await request.json();

  if (typeof question !== "string" || question.trim().length === 0) {
    return new Response(JSON.stringify({ error: "Missing question" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const sources = await retrieveChunks(question, 5);
        controller.enqueue(encoder.encode(sseEvent("sources", sources)));

        const context = sources
          .map((s, i) => `[${i + 1}] (${s.documentName} p.${s.page}) ${s.text}`)
          .join("\n\n");

        const prompt = `Answer the question using ONLY the context below. Cite sources inline like [1].
If the answer isn't in the context, say you don't know.

Context:
${context}

Question: ${question}`;

        const tokenStream = await llm.stream(prompt);
        for await (const chunk of tokenStream) {
          const text = typeof chunk.content === "string" ? chunk.content : "";
          if (text) controller.enqueue(encoder.encode(sseEvent("token", text)));
        }

        controller.enqueue(encoder.encode(sseEvent("done", {})));
      } catch (err) {
        controller.enqueue(
          encoder.encode(sseEvent("error", { message: String(err) }))
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: sseHeaders });
}
