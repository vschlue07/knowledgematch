// PDF-Textextraktion mit pdf.js (wird erst bei Bedarf geladen, um das Haupt-Bundle klein zu halten).
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { DocumentSection } from "@shared/types";
import { cleanText, mergeWrappedLines } from "./office";

GlobalWorkerOptions.workerSrc = workerUrl;

export async function extractPdf(data: ArrayBuffer, onProgress?: (page: number, total: number) => void): Promise<DocumentSection[]> {
  const task = getDocument({ data: new Uint8Array(data) });
  const pdf = await task.promise;
  const sections: DocumentSection[] = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        text += item.str + (item.hasEOL ? "\n" : item.str.endsWith(" ") ? "" : " ");
      }
      // Silbentrennung am Zeilenende zusammenführen ("Normali-\nsierung" → "Normalisierung")
      text = cleanText(mergeWrappedLines(text.replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2")));
      if (text) sections.push({ label: `Seite ${i}`, text });
      page.cleanup();
      onProgress?.(i, pdf.numPages);
    }
  } finally {
    await task.destroy();
  }
  return sections;
}
