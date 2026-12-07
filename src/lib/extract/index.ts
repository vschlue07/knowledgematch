import type { DocumentFileType, DocumentSection } from "@shared/types";
import { extractDocx, extractPptx, splitPlainText } from "./office";

export const DOC_LIMITS = {
  maxFileBytes: 30 * 1024 * 1024,
  /** Gespeicherter Text pro Dokument (lokaler Speicher ist begrenzt). */
  maxChars: 80_000,
  minChars: 200,
};

export const ACCEPTED_EXTENSIONS = [".pdf", ".pptx", ".docx", ".txt", ".md"];

export function detectFileType(name: string): DocumentFileType | null {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "pdf" || ext === "pptx" || ext === "docx" || ext === "txt" || ext === "md") return ext;
  return null;
}

export interface ExtractResult {
  fileType: DocumentFileType;
  sections: DocumentSection[];
  charCount: number;
  truncated: boolean;
}

/** Schneidet am Abschnittsende ab, damit Fundstellen (Folie/Seite) erhalten bleiben. */
export function limitSections(sections: DocumentSection[], maxChars = DOC_LIMITS.maxChars): { sections: DocumentSection[]; truncated: boolean } {
  const out: DocumentSection[] = [];
  let used = 0;
  for (const s of sections) {
    if (used + s.text.length > maxChars) {
      const rest = maxChars - used;
      if (rest > 300) out.push({ label: s.label, text: s.text.slice(0, rest) });
      return { sections: out, truncated: true };
    }
    out.push(s);
    used += s.text.length;
  }
  return { sections: out, truncated: false };
}

export async function extractDocument(file: File, onProgress?: (msg: string) => void): Promise<ExtractResult> {
  const fileType = detectFileType(file.name);
  if (!fileType) {
    throw new Error(
      file.name.toLowerCase().endsWith(".ppt") || file.name.toLowerCase().endsWith(".doc")
        ? "Alte Office-Formate (.ppt/.doc) werden nicht unterstützt – bitte als .pptx/.docx oder PDF speichern."
        : "Dateityp nicht unterstützt. Erlaubt sind PDF, PPTX, DOCX, TXT und MD.",
    );
  }
  if (file.size > DOC_LIMITS.maxFileBytes) throw new Error("Die Datei ist größer als 30 MB.");

  let sections: DocumentSection[];
  try {
    if (fileType === "pdf") {
      const { extractPdf } = await import("./pdf");
      sections = await extractPdf(await file.arrayBuffer(), (p, t) => onProgress?.(`Seite ${p} von ${t} gelesen …`));
    } else if (fileType === "pptx") {
      sections = await extractPptx(await file.arrayBuffer());
    } else if (fileType === "docx") {
      sections = await extractDocx(await file.arrayBuffer());
    } else {
      sections = splitPlainText(await file.text());
    }
  } catch (e) {
    const msg = (e as Error).message ?? "";
    if (/password/i.test(msg)) throw new Error("Das PDF ist passwortgeschützt.");
    if (/Invalid PDF|end of central directory|zip/i.test(msg)) throw new Error("Die Datei ist beschädigt oder hat nicht das erwartete Format.");
    throw e;
  }

  const total = sections.reduce((n, s) => n + s.text.length, 0);
  if (total < DOC_LIMITS.minChars) {
    throw new Error(
      fileType === "pdf"
        ? "Im PDF wurde kaum Text gefunden. Gescannte PDFs (nur Bilder) können ohne Texterkennung nicht gelesen werden."
        : "Das Dokument enthält zu wenig Text, um daraus Fragen zu erstellen.",
    );
  }
  const limited = limitSections(sections);
  return {
    fileType,
    sections: limited.sections,
    charCount: limited.sections.reduce((n, s) => n + s.text.length, 0),
    truncated: limited.truncated,
  };
}

/** "03_VL_ERP-Systeme.pptx" → "ERP-Systeme", "Kapitel 4 - Kostenrechnung.pdf" → "Kostenrechnung" */
export function topicNameFromFile(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/_+/g, " ")
    .replace(/\s+-\s+/g, " – ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(\d+\s*)?((VL|Vorlesung|Kapitel|Lecture|Teil|Folien)(?=[\s\d:.–]|$)\s*\d*\s*)?([–:.]\s*)?/i, "")
    .trim();
  return (base.length >= 2 ? base : fileName).slice(0, 60);
}
