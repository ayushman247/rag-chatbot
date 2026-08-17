import { NextRequest } from "next/server";
import { chunkPdf } from "@/lib/ingest";
import { storeChunks } from "@/lib/store";
import { sseEvent, sseHeaders } from "@/lib/sse";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return new Response(
      JSON.stringify({ error: "No file uploaded" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return new Response(
      JSON.stringify({ error: "Only PDF files are supported right now" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode(sseEvent("parsing", {})));
        const chunks = await chunkPdf(file, file.name);

        controller.enqueue(
          encoder.encode(sseEvent("chunked", { chunkCount: chunks.length }))
        );

        controller.enqueue(encoder.encode(sseEvent("embedding", {})));
        await storeChunks(chunks);

        controller.enqueue(
          encoder.encode(
            sseEvent("done", {
              documentName: file.name,
              chunkCount: chunks.length,
              chunks,
            })
          )
        );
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
