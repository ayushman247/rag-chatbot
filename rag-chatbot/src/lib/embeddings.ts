import { OllamaEmbeddings } from "@langchain/ollama";

export const EMBEDDING_DIMENSION = 768;

export const embeddings = new OllamaEmbeddings({
  model: "nomic-embed-text",
  baseUrl: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434",
});
