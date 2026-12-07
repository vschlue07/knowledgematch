// Textextraktion aus Office-Dateien (PPTX, DOCX) und Klartext. Läuft komplett im Browser:
// Die Datei verlässt das Gerät nicht, gespeichert wird nur der extrahierte Text.
// Bewusst ohne DOMParser implementiert, damit die Logik auch in Node-Tests läuft.
import JSZip from "jszip";
import type { DocumentSection } from "@shared/types";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()] ?? _;
  });
}

export function cleanText(s: string): string {
  return s
    .replace(/­/g, "") // weiche Trennstriche
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Fügt hart umbrochene Zeilen (typisch für PDFs) wieder zu Sätzen zusammen.
 * Zusammengeführt wird, wenn die Zeile nicht mit Satzzeichen endet und entweder die nächste
 * klein beginnt oder die Zeile lang genug für einen Umbruch ist (kurze Zeilen = Überschriften).
 */
export function mergeWrappedLines(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    const prev = out[out.length - 1];
    if (!line) {
      out.push("");
      continue;
    }
    const bullet = /^[•\-–*▪●◦·]\s/.test(line);
    if (prev && !/[.!?:;]$/.test(prev) && !bullet && (/^[\p{Ll}(]/u.test(line) || prev.length >= 50)) {
      out[out.length - 1] = `${prev} ${line}`;
    } else out.push(line);
  }
  return out.join("\n");
}

/** Text einer Folie: ein Absatz pro <a:p>, Textläufe <a:t> werden verbunden. */
export function slideXmlToText(xml: string): string {
  const paragraphs = xml.split(/<a:p[\s>]/).slice(1);
  const lines = paragraphs.map((p) => [...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decodeXml(m[1])).join(""));
  return cleanText(lines.filter((l) => l.trim()).join("\n"));
}

/** Absätze eines Word-Dokuments inkl. Erkennung von Überschriften (Heading/Überschrift-Formatvorlagen). */
export function docxXmlToParagraphs(xml: string): { text: string; heading: boolean }[] {
  const body = xml.split(/<w:body[\s>]/)[1] ?? xml;
  const paragraphs = body.split(/<w:p[\s>]/).slice(1);
  return paragraphs
    .map((p) => {
      const style = /<w:pStyle w:val="([^"]+)"/.exec(p)?.[1] ?? "";
      const text = cleanText(
        [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)\/>/g)].map((m) => (m[2] ? " " : decodeXml(m[1]))).join(""),
      );
      return { text, heading: /^(heading|berschrift|title|titel)/i.test(style.replace(/^Ü/, "")) };
    })
    .filter((p) => p.text.length > 0);
}

/** Gruppiert Absätze zu Abschnitten: neue Überschrift oder ca. 1200 Zeichen beginnen einen neuen Abschnitt. */
export function groupParagraphs(paragraphs: { text: string; heading: boolean }[], fallbackLabel = "Abschnitt"): DocumentSection[] {
  const sections: DocumentSection[] = [];
  let label = "";
  let buf: string[] = [];
  let n = 0;
  const flush = () => {
    const text = cleanText(buf.join("\n"));
    if (text) sections.push({ label: label || `${fallbackLabel} ${++n}`, text });
    buf = [];
    label = "";
  };
  for (const p of paragraphs) {
    if (p.heading) {
      flush();
      label = p.text.slice(0, 80);
      buf.push(p.text);
      continue;
    }
    buf.push(p.text);
    if (buf.join("\n").length > 1200) flush();
  }
  flush();
  return sections;
}

export function splitPlainText(text: string): DocumentSection[] {
  const paragraphs = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => cleanText(p))
    .filter(Boolean)
    .map((p) => {
      const md = /^#{1,6}\s+(.+)$/.exec(p.split("\n")[0]);
      return { text: md ? p.replace(/^#{1,6}\s+/, "") : p, heading: Boolean(md) && p.split("\n").length === 1 };
    });
  return groupParagraphs(paragraphs);
}

export async function extractPptx(data: ArrayBuffer | Uint8Array): Promise<DocumentSection[]> {
  const zip = await JSZip.loadAsync(data);
  const slides = Object.keys(zip.files)
    .map((name) => ({ name, n: Number(/^ppt\/slides\/slide(\d+)\.xml$/.exec(name)?.[1]) }))
    .filter((s) => Number.isFinite(s.n))
    .sort((a, b) => a.n - b.n);
  if (slides.length === 0) throw new Error("Die Datei enthält keine Folien.");
  const sections: DocumentSection[] = [];
  for (const s of slides) {
    const text = slideXmlToText(await zip.file(s.name)!.async("string"));
    if (text) sections.push({ label: `Folie ${s.n}`, text });
  }
  return sections;
}

export async function extractDocx(data: ArrayBuffer | Uint8Array): Promise<DocumentSection[]> {
  const zip = await JSZip.loadAsync(data);
  const file = zip.file("word/document.xml");
  if (!file) throw new Error("Kein gültiges Word-Dokument (.docx).");
  return groupParagraphs(docxXmlToParagraphs(await file.async("string")));
}
