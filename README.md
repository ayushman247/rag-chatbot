# RAG Doc Chatbot

Upload a PDF, then ask questions about it. The app chunks the document, embeds it, stores the vectors in Pinecone, and answers questions by retrieving the most relevant chunks and streaming a cited response from a local LLM.

## How it works

1. **Upload** — a PDF is parsed and split into ~800-character chunks (120-character overlap) via LangChain's `PDFLoader` and `RecursiveCharacterTextSplitter`.
2. **Embed & store** — each chunk is embedded with Ollama's `nomic-embed-text` model and upserted into a Pinecone index (created automatically if it doesn't exist).
3. **Ask** — a question is embedded and matched against the index (top-5 by cosine similarity). The matched chunks are passed as context to a local `llama3.2:3b` model via Ollama, which streams back an answer with inline citations like `[1]`.

Both upload and ask are streamed to the browser over Server-Sent Events, so the UI can show live progress (parsing → embedding, searching → generating) and stream tokens as they're produced.

## Stack

- [Next.js](https://nextjs.org) (App Router) + React 19 + Tailwind CSS
- [LangChain](https://js.langchain.com/) for PDF loading, text splitting, and vector store orchestration
- [Ollama](https://ollama.com/) for local embeddings (`nomic-embed-text`) and chat completion (`llama3.2:3b`)
- [Pinecone](https://www.pinecone.io/) as the vector database

## Prerequisites

- Node.js 20+
- [Ollama](https://ollama.com/) installed and running locally, with the required models pulled:
  ```bash
  ollama pull nomic-embed-text
  ollama pull llama3.2:3b
  ```
- A [Pinecone](https://www.pinecone.io/) account and API key

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a `.env.local` file in the project root:
   ```bash
   PINECONE_API_KEY=your-pinecone-api-key
   PINECONE_INDEX=rag-chatbot
   OLLAMA_BASE_URL=http://localhost:11434
   ```
3. Make sure Ollama is running (`ollama serve` if it's not already running as a service).
4. Start the dev server:
   ```bash
   npm run dev
   ```
5. Open [http://localhost:3000](http://localhost:3000), upload a PDF, and ask a question about it.

## Project structure

```
src/
  app/
    page.tsx           # Upload + ask UI
    api/upload/route.ts # PDF -> chunks -> embeddings -> Pinecone (SSE)
    api/chat/route.ts   # Retrieve chunks -> stream LLM answer (SSE)
    api/ask/route.ts    # Non-streaming variant of /chat
  lib/
    ingest.ts           # PDF loading + chunking
    embeddings.ts       # Ollama embeddings config
    llm.ts              # Ollama chat model config
    pinecone.ts         # Pinecone client + index bootstrap
    store.ts            # Vector store add/retrieve helpers
    sse.ts / sseClient.ts # SSE encode/decode helpers
```


## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm run start` | Run the production build |
| `npm run lint` | Run ESLint |
