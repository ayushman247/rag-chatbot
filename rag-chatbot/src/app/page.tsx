"use client";

import { useRef, useState } from "react";
import { readSSE } from "@/lib/sseClient";
import type { Chunk } from "@/lib/ingest";

interface UploadResult {
  documentName: string;
  chunkCount: number;
  chunks: Chunk[];
}

interface Source {
  documentName: string;
  chunkIndex: number;
  page: number | null;
  text: string;
  score: number;
}

interface AskResult {
  answer: string;
  sources: Source[];
}

type UploadPhase = "idle" | "parsing" | "embedding" | "error";
type AskPhase = "idle" | "searching" | "generating" | "error";

function Spinner() {
  return (
    <svg
      className="h-4 w-4 animate-spin text-current"
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const UPLOAD_PHASE_TEXT: Record<UploadPhase, string> = {
  idle: "",
  parsing: "Parsing PDF and splitting into chunks…",
  embedding: "Generating embeddings and storing in Pinecone…",
  error: "",
};

const ASK_PHASE_TEXT: Record<AskPhase, string> = {
  idle: "",
  searching: "Searching your documents…",
  generating: "Generating answer…",
  error: "",
};

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploadPhase, setUploadPhase] = useState<UploadPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [question, setQuestion] = useState("");
  const [askPhase, setAskPhase] = useState<AskPhase>("idle");
  const [askError, setAskError] = useState<string | null>(null);
  const [askResult, setAskResult] = useState<AskResult | null>(null);

  function pickFile(f: File | null) {
    if (f && !f.type.includes("pdf") && !f.name.toLowerCase().endsWith(".pdf")) {
      setError("Only PDF files are supported right now");
      return;
    }
    setError(null);
    setResult(null);
    setFile(f);
  }

  async function handleUpload() {
    if (!file) return;
    setUploadPhase("parsing");
    setError(null);
    setResult(null);

    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/upload", { method: "POST", body: formData });

    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Upload failed");
      setUploadPhase("error");
      return;
    }

    await readSSE(res, (event, data) => {
      if (event === "parsing") setUploadPhase("parsing");
      else if (event === "embedding") setUploadPhase("embedding");
      else if (event === "done") {
        setResult(data as UploadResult);
        setUploadPhase("idle");
      } else if (event === "error") {
        setError((data as { message: string }).message);
        setUploadPhase("error");
      }
    });
  }

  function resetUpload() {
    setFile(null);
    setResult(null);
    setError(null);
    setUploadPhase("idle");
  }

  async function handleAsk() {
    if (!question.trim()) return;
    setAskPhase("searching");
    setAskError(null);
    setAskResult({ answer: "", sources: [] });

    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });

    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      setAskError(data.error ?? "Ask failed");
      setAskPhase("error");
      return;
    }

    let answer = "";
    await readSSE(res, (event, data) => {
      if (event === "sources") {
        setAskPhase("generating");
        setAskResult({ answer: "", sources: data as Source[] });
      } else if (event === "token") {
        answer += data as string;
        const currentAnswer = answer;
        setAskResult((prev) => ({
          sources: prev?.sources ?? [],
          answer: currentAnswer,
        }));
      } else if (event === "error") {
        setAskError((data as { message: string }).message);
        setAskPhase("error");
      }
    });

    setAskPhase("idle");
  }

  const uploading = uploadPhase === "parsing" || uploadPhase === "embedding";
  const asking = askPhase === "searching" || askPhase === "generating";
  const showAskLoader = asking && !askResult?.answer;

  return (
    <div className="flex flex-col flex-1 items-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex w-full max-w-3xl flex-col gap-6 py-16 px-6">
        <h1 className="text-2xl font-semibold text-black dark:text-zinc-50">
          RAG Doc Chatbot
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Upload a PDF, then ask a question about it. Retrieval runs against
          Pinecone with Ollama embeddings; answers stream in token-by-token
          from a local Ollama model over SSE.
        </p>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            1. Upload
          </h2>

          {result ? (
            <div className="flex items-center justify-between rounded-lg border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-600 text-white">
                  ✓
                </span>
                <div className="text-sm">
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">
                    {result.documentName}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    {result.chunkCount} chunks embedded and stored in Pinecone
                  </p>
                </div>
              </div>
              <button
                onClick={resetUpload}
                className="rounded-full border border-zinc-300 px-4 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                Upload another
              </button>
            </div>
          ) : uploading ? (
            <div className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-white p-5 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
              <Spinner />
              <span>{UPLOAD_PHASE_TEXT[uploadPhase]}</span>
            </div>
          ) : (
            <>
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  pickFile(e.dataTransfer.files?.[0] ?? null);
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                  dragActive
                    ? "border-blue-400 bg-blue-50 dark:bg-blue-950/30"
                    : "border-zinc-300 bg-white hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-zinc-600"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Drop a PDF here, or click to browse
                </p>
                <p className="text-xs text-zinc-500">PDF files only</p>
              </div>

              {file && (
                <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="text-sm text-zinc-700 dark:text-zinc-300">
                    <span className="font-medium">{file.name}</span>{" "}
                    <span className="text-zinc-500">
                      ({formatBytes(file.size)})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => pickFile(null)}
                      className="rounded-full px-3 py-1.5 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    >
                      Remove
                    </button>
                    <button
                      onClick={handleUpload}
                      className="rounded-full bg-foreground px-5 py-1.5 text-sm font-medium text-background"
                    >
                      Upload & chunk
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            2. Ask
          </h2>
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAsk()}
              placeholder="What does the document say about…"
              className="flex-1 rounded border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <button
              onClick={handleAsk}
              disabled={!question.trim() || asking}
              className="rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background disabled:opacity-40"
            >
              Ask
            </button>
          </div>

          {askError && <p className="text-sm text-red-600">{askError}</p>}

          {showAskLoader && (
            <div className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-white p-5 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
              <Spinner />
              <span>{ASK_PHASE_TEXT[askPhase]}</span>
            </div>
          )}

          {askResult && askResult.answer && (
            <div className="flex flex-col gap-4">
              <p className="whitespace-pre-wrap rounded border border-zinc-200 p-3 text-sm text-zinc-800 dark:border-zinc-800 dark:text-zinc-200">
                {askResult.answer}
                {asking && (
                  <span className="ml-0.5 animate-pulse text-zinc-400">▍</span>
                )}
              </p>
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Sources
                </h3>
                {askResult.sources.map((s) => (
                  <div
                    key={`${s.documentName}-${s.chunkIndex}`}
                    className="rounded border border-zinc-200 p-2 text-xs dark:border-zinc-800"
                  >
                    <div className="mb-1 text-zinc-500">
                      {s.documentName} p.{s.page} · score {s.score.toFixed(3)}
                    </div>
                    <p className="text-zinc-700 dark:text-zinc-300">
                      {s.text.slice(0, 200)}
                      {s.text.length > 200 ? "…" : ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
