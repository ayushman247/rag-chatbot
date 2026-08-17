import { Document } from "@langchain/core/documents";
import { PineconeStore } from "@langchain/pinecone";
import { ensureIndex } from "@/lib/pinecone";
import { embeddings } from "@/lib/embeddings";
import type { Chunk } from "@/lib/ingest";

export async function storeChunks(chunks: Chunk[]) {
  const pineconeIndex = await ensureIndex();
  const vectorStore = await PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
  });

  const documents = chunks.map(
    (chunk) =>
      new Document({
        pageContent: chunk.text,
        metadata: {
          documentName: chunk.documentName,
          chunkIndex: chunk.chunkIndex,
          page: chunk.page ?? null,
        },
      })
  );
  const ids = chunks.map((chunk) => `${chunk.documentName}::${chunk.chunkIndex}`);

  await vectorStore.addDocuments(documents, { ids });
}

export interface RetrievedChunk {
  documentName: string;
  chunkIndex: number;
  page: number | null;
  text: string;
  score: number;
}

export async function retrieveChunks(
  question: string,
  k = 5
): Promise<RetrievedChunk[]> {
  const pineconeIndex = await ensureIndex();
  const vectorStore = await PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
  });

  const results = await vectorStore.similaritySearchWithScore(question, k);

  return results.map(([doc, score]) => ({
    documentName: doc.metadata.documentName,
    chunkIndex: doc.metadata.chunkIndex,
    page: doc.metadata.page,
    text: doc.pageContent,
    score,
  }));
}
