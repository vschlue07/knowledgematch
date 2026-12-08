// Lernzettel zu hochgeladenen Unterlagen: KI (wenn aktiv), sonst lokal aus dem Dokument zusammengestellt.
import type { StudyDocument, StudyNotes, StudyNotesSection } from "@shared/types";
import type { StudyNotesResult } from "@shared/schemas";
import { aiApi, aiUsable, type AiSource } from "./ai";
import { documentLines, extractDefinitions, extractKeyTerms } from "./docQuestions";
import { aiFailureNotice, sectionsForAi, type TaskHooks } from "./learning";
import { checkStatement, endsMidSentence, isStructuralLine, words } from "./textQuality";
import { uid } from "./utils";

const MAX_POINTS_PER_SECTION = 6;
const MAX_SECTIONS = 30;

/** Zeile taugt als Stichpunkt auf dem Lernzettel: Fachinhalt, nicht abgebrochen, nicht nur ein Wort. */
function notePoint(text: string): boolean {
  const t = text.trim();
  if (isStructuralLine(t) || /https?:\/\/|www\./.test(t)) return false;
  if (endsMidSentence(t) || /^[\p{Ll}]/u.test(t)) return false;
  const n = words(t).length;
  if (n < 3 || n > 60) return false;
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  return letters / t.length > 0.55;
}

const rangeRef = (labels: string[]) => {
  if (labels.length <= 1) return labels[0] ?? "";
  const first = labels[0];
  const last = labels[labels.length - 1];
  const a = /^(.*?)(\d+)$/.exec(first);
  const b = /^(.*?)(\d+)$/.exec(last);
  return a && b && a[1] === b[1] ? `${a[1]}${a[2]}–${b[2]}` : `${first} – ${last}`;
};

/** Lokaler Lernzettel ohne KI: gliedert nach Folientiteln/Kapiteln und übernimmt die Kernaussagen wörtlich. */
export function buildLocalStudyNotes(doc: StudyDocument): Omit<StudyNotes, "id" | "createdAt" | "source" | "documentId" | "subjectId" | "topicId" | "docName"> {
  const lines = documentLines(doc);
  // Aufeinanderfolgende Abschnitte mit gleicher Überschrift (Fortsetzungsfolien) zusammenfassen.
  const groups: { heading: string; labels: string[]; lines: string[] }[] = [];
  for (const sec of doc.sections) {
    const own = lines.filter((l) => l.label === sec.label);
    const heading = own[0]?.title ?? sec.title;
    const last = groups[groups.length - 1];
    if (last && heading && last.heading === heading) {
      last.labels.push(sec.label);
      last.lines.push(...own.map((l) => l.text));
    } else {
      groups.push({ heading: heading ?? sec.label, labels: [sec.label], lines: own.map((l) => l.text) });
    }
  }

  const sections: StudyNotesSection[] = [];
  for (const g of groups) {
    if (isStructuralLine(g.heading)) continue; // Agenda, Literatur, Kontakt …
    const seen = new Set<string>();
    const candidates = g.lines.filter((l) => notePoint(l) && !seen.has(l.toLowerCase()) && seen.add(l.toLowerCase()));
    // Vollständige Aussagen zuerst, dann Stichpunkte – Reihenfolge innerhalb der Gruppen bleibt erhalten.
    const complete = candidates.filter((l) => checkStatement(l, g.heading).ok);
    const bullets = candidates.filter((l) => !complete.includes(l));
    const points = [...complete, ...bullets].slice(0, MAX_POINTS_PER_SECTION);
    const ordered = candidates.filter((l) => points.includes(l));
    if (ordered.length === 0) continue;
    sections.push({ heading: g.heading, points: ordered, sourceRef: rangeRef(g.labels) });
    if (sections.length >= MAX_SECTIONS) break;
  }

  const keyTerms = extractDefinitions(doc, 15);
  const topTerms = extractKeyTerms(lines.map((l) => l.text), 8);
  const selfTest = [
    ...keyTerms.slice(0, 5).map((k) => ({ question: `Was versteht man unter „${k.term}“?`, answer: k.definition })),
    ...sections
      .filter((s) => s.points.length >= 2 && s.heading !== s.sourceRef && !/^(Folie|Seite|Abschnitt) \d+$/.test(s.heading))
      .slice(0, 8)
      .map((s) => ({ question: `Erkläre die wichtigsten Punkte zu „${s.heading}“.`, answer: s.points.slice(0, 3).join(" ") })),
  ].slice(0, 8);

  const unit = doc.fileType === "pptx" ? "Folien" : doc.fileType === "pdf" ? "Seiten" : "Abschnitten";
  return {
    title: `Lernzettel: ${doc.name.replace(/\.[^.]+$/, "")}`,
    overview:
      `Zusammenstellung der Kernaussagen aus ${doc.sections.length} ${unit}, gegliedert nach den Überschriften der Unterlagen.` +
      (topTerms.length ? ` Zentrale Begriffe: ${topTerms.slice(0, 6).join(", ")}.` : ""),
    sections,
    keyTerms,
    selfTest,
    examTips: [
      "Lerne zuerst die Schlüsselbegriffe und ihre Definitionen – sie sind die Grundlage für die meisten Prüfungsfragen.",
      "Beantworte die Selbsttest-Fragen schriftlich, bevor du die Lösung aufdeckst.",
      "Prüfe dein Wissen anschließend mit „Quiz erstellen“ zu diesem Dokument.",
    ],
  };
}

export function notesFromAi(r: StudyNotesResult): Omit<StudyNotes, "id" | "createdAt" | "source" | "documentId" | "subjectId" | "topicId" | "docName"> {
  return {
    title: r.title,
    overview: r.overview,
    sections: r.sections.map((s) => ({ heading: s.heading, points: s.points.filter((p) => p.trim()), sourceRef: s.sourceRef })),
    keyTerms: r.keyTerms.filter((k) => k.term.trim() && k.definition.trim()),
    selfTest: r.selfTest.filter((q) => q.question.trim() && q.answer.trim()),
    examTips: r.examTips.filter((t) => t.trim()),
  };
}

/** Lernzettel erstellen: KI (wenn aktiv), sonst bzw. bei Fehler lokal. */
export async function obtainStudyNotes(
  p: { doc: StudyDocument; subjectName: string; topicName: string } & TaskHooks,
): Promise<{ notes: StudyNotes; source: AiSource; notice?: string }> {
  const base = { id: uid("notes"), documentId: p.doc.id, subjectId: p.doc.subjectId, topicId: p.doc.topicId, docName: p.doc.name, createdAt: new Date().toISOString() };
  let notice: string | undefined;
  p.onStage?.("checking");
  if (!p.signal?.aborted && (await aiUsable())) {
    p.onStage?.("ai");
    try {
      const r = await aiApi.studyNotes(
        { subject: p.subjectName, topic: p.topicName, documentName: p.doc.name.slice(0, 200), sections: sectionsForAi(p.doc.sections) },
        p.signal,
      );
      const notes = notesFromAi(r);
      if (notes.sections.length > 0) return { notes: { ...base, ...notes, source: "ai" }, source: "ai" };
    } catch (e) {
      notice = aiFailureNotice(e, p.signal, "Lernzettel wurde lokal aus deinen Unterlagen zusammengestellt.");
    }
  }
  p.onStage?.("local");
  await new Promise((r) => setTimeout(r, 0));
  const notes = buildLocalStudyNotes(p.doc);
  return { notes: { ...base, ...notes, source: "local" }, source: "local", notice };
}

/** Lernzettel als Markdown (Download). */
export function notesToMarkdown(n: StudyNotes): string {
  const out = [`# ${n.title}`, "", `*${n.docName} · erstellt am ${new Date(n.createdAt).toLocaleDateString("de-DE")} · ${n.source === "ai" ? "mit KI" : "ohne KI"}*`, "", n.overview, ""];
  for (const s of n.sections) {
    out.push(`## ${s.heading}`, "", ...s.points.map((p) => `- ${p}`), "", `*Quelle: ${s.sourceRef}*`, "");
  }
  if (n.keyTerms.length) {
    out.push("## Schlüsselbegriffe", "", "| Begriff | Definition | Quelle |", "| --- | --- | --- |");
    for (const k of n.keyTerms) out.push(`| ${k.term} | ${k.definition.replace(/\|/g, "/")} | ${k.sourceRef} |`);
    out.push("");
  }
  if (n.selfTest.length) {
    out.push("## Selbsttest", "");
    n.selfTest.forEach((q, i) => out.push(`${i + 1}. **${q.question}**`, `   ${q.answer}`, ""));
  }
  if (n.examTips.length) out.push("## Prüfungstipps", "", ...n.examTips.map((t) => `- ${t}`), "");
  return out.join("\n");
}
