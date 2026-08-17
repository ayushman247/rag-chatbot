import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import type { Document } from "@langchain/core/documents";

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 800,
  chunkOverlap: 120,
});

export interface Chunk {
  documentName: string;
  chunkIndex: number;
  page: number | undefined;
  text: string;
}

export async function chunkPdf(file: Blob, fileName: string): Promise<Chunk[]> {
  const loader = new PDFLoader(file, { splitPages: true });
  const pages: Document[] = await loader.load();
  const chunks = await splitter.splitDocuments(pages);

  return chunks.map((chunk, chunkIndex) => ({
    documentName: fileName,
    chunkIndex,
    page: chunk.metadata.loc?.pageNumber,
    text: chunk.pageContent,
  }));
}
