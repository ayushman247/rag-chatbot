import { NextRequest, NextResponse } from "next/server";
import { retrieveChunks } from "@/lib/store";
import { llm } from "@/lib/llm";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const { question } = await request.json();

  if (typeof question !== "string" || question.trim().length === 0) {
    return NextResponse.json({ error: "Missing question" }, { status: 400 });
  }

  const sources = await retrieveChunks(question, 5);

  const context = sources
    .map((s, i) => `[${i + 1}] (${s.documentName} p.${s.page}) ${s.text}`)
    .join("\n\n");

  const prompt = `Answer the question using ONLY the context below. Cite sources inline like [1].
If the answer isn't in the context, say you don't know.

Context:
${context}

Question: ${question}`;

  const response = await llm.invoke(prompt);

  return NextResponse.json({
    answer: response.content,
    sources,
  });
}
