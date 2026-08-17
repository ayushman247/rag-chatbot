import { Pinecone } from "@pinecone-database/pinecone";
import { EMBEDDING_DIMENSION } from "@/lib/embeddings";

const INDEX_NAME = process.env.PINECONE_INDEX ?? "rag-chatbot";

let client: Pinecone | null = null;

function getClient(): Pinecone {
  if (!client) {
    client = new Pinecone({ apiKey: process.env.PINECONE_API_KEY! });
  }
  return client;
}

export async function ensureIndex() {
  const pc = getClient();
  const { indexes } = await pc.listIndexes();
  const exists = indexes?.some((index) => index.name === INDEX_NAME);

  if (!exists) {
    await pc.createIndex({
      name: INDEX_NAME,
      dimension: EMBEDDING_DIMENSION,
      metric: "cosine",
      spec: { serverless: { cloud: "aws", region: "us-east-1" } },
      waitUntilReady: true,
      suppressConflicts: true,
    });
  }

  return pc.index(INDEX_NAME);
}
