import { ChatOllama } from "@langchain/ollama";

export const llm = new ChatOllama({
  model: "llama3.2:3b",
  baseUrl: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434",
  temperature: 0,
});
