// Lernlogik: Fragenauswahl, Bewertung, Erklärungen – mit KI und lokalem Fallback.
import type { Difficulty, DifficultySetting, DocumentSection, GivenAnswer, Question, QuizAnswer, StudyDocument } from "@shared/types";
import { DOC_AI_LIMITS, type GeneratedQuestion, type Explanation } from "@shared/schemas";
import { gradeChoice, gradeTextByKeywords } from "@shared/knowledge";
import { aiApi, aiUsable, type AiSource } from "./ai";
import { generateDocumentQuestions } from "./docQuestions";
import { sectionHeading } from "./textQuality";
import { shuffle, uid } from "./utils";
import { CATALOG } from "@/data/catalog";
import { LESSONS } from "@/data/lessons";
import type { Grade } from "@/store";

export interface PickOptions {
  topicIds: string[];
  count: number;
  difficulty: DifficultySetting;
  answers: QuizAnswer[];
  custom: Question[];
  exclude?: Set<string>;
  /** Zuvor falsch beantwortete Fragen bevorzugen (gezielte Übung). */
  preferWrong?: boolean;
}

/** Wählt Fragen aus dem Katalog: gleichmäßig über Themen, bevorzugt ungesehene bzw. falsch beantwortete. */
export function pickQuestions(o: PickOptions): { questions: Question[]; shortage: boolean } {
  const pool = [...CATALOG, ...o.custom].filter((q) => o.topicIds.includes(q.topicId) && !o.exclude?.has(q.id));
  const lastSeen = new Map<string, { at: string; correct: boolean }>();
  for (const a of o.answers) {
    const prev = lastSeen.get(a.questionId);
    if (!prev || prev.at < a.createdAt) lastSeen.set(a.questionId, { at: a.createdAt, correct: a.isCorrect });
  }
  const priority = (q: Question) => {
    const seen = lastSeen.get(q.id);
    let p = Math.random() * 0.5; // leichte Zufallskomponente
    if (o.difficulty !== "mixed" && q.difficulty !== o.difficulty) p += 10; // falscher Schwierigkeitsgrad nur als Notlösung
    if (!seen) p += o.preferWrong ? 1 : 0;
    else if (seen.correct) p += 2 - (Date.now() - new Date(seen.at).getTime()) / 8.64e10; // richtig beantwortet: nach hinten, ältere zuerst
    else p += o.preferWrong ? 0 : 1;
    return p;
  };
  const byTopic = o.topicIds.map((t) => pool.filter((q) => q.topicId === t).sort((a, b) => priority(a) - priority(b)));
  const picked: Question[] = [];
  let round = 0;
  while (picked.length < o.count && byTopic.some((list) => list.length > round)) {
    for (const list of byTopic) {
      if (list[round] && picked.length < o.count) picked.push(list[round]);
    }
    round++;
  }
  const matching = picked.filter((q) => o.difficulty === "mixed" || q.difficulty === o.difficulty).length;
  return { questions: shuffle(picked), shortage: picked.length < o.count || matching < picked.length };
}

export function fromGenerated(g: GeneratedQuestion, topicId: string): Question {
  return {
    id: uid("ai-q"),
    topicId,
    type: g.type,
    difficulty: g.difficulty as Difficulty,
    text: g.text,
    options: g.type === "truefalse" ? ["Wahr", "Falsch"] : g.type === "text" ? [] : g.options,
    correct: g.type === "text" ? [] : g.correct,
    sampleAnswer: g.type === "text" ? g.sampleAnswer : undefined,
    keywords: g.type === "text" ? g.keywords.map((k) => [k]) : undefined,
    explanation: g.explanation,
    commonMistakes: g.commonMistakes,
    source: "ai",
    createdAt: new Date().toISOString(),
  };
}

/** Zwischenstand langer Vorgänge für die Fortschrittsanzeige. */
export type TaskStage = "checking" | "ai" | "local";
export interface TaskHooks {
  onStage?: (s: TaskStage) => void;
  /** Bricht nur den KI-Aufruf ab; danach wird lokal weitergemacht. */
  signal?: AbortSignal;
}

export function aiFailureNotice(e: unknown, signal: AbortSignal | undefined, rest: string) {
  return signal?.aborted ? `KI übersprungen – ${rest}` : `KI nicht verfügbar (${(e as Error).message}) – ${rest}`;
}

/** Fragen beschaffen: KI (wenn aktiv), sonst bzw. bei Fehler Demo-Katalog. */
export async function obtainQuestions(
  o: PickOptions & { subjectName: string; topicNames: Record<string, string>; focusMistakes?: string[] } & TaskHooks,
): Promise<{ questions: Question[]; source: AiSource; notice?: string }> {
  o.onStage?.("checking");
  if (!o.signal?.aborted && (await aiUsable())) {
    o.onStage?.("ai");
    try {
      const gen = await aiApi.questions(
        {
          subject: o.subjectName,
          topics: o.topicIds.map((t) => o.topicNames[t]),
          count: o.count,
          difficulty: o.difficulty,
          focusMistakes: o.focusMistakes,
        },
        o.signal,
      );
      const nameToId = new Map(Object.entries(o.topicNames).map(([id, n]) => [n.toLowerCase(), id]));
      const qs = gen.map((g, i) => fromGenerated(g, nameToId.get(g.topic.toLowerCase()) ?? o.topicIds[i % o.topicIds.length]));
      if (qs.length > 0) return { questions: qs.slice(0, o.count), source: "ai" };
    } catch (e) {
      o.onStage?.("local");
      const local = pickQuestions(o);
      return { ...local, source: "local", notice: aiFailureNotice(e, o.signal, "Fragen aus dem Fragenkatalog und deinen Unterlagen.") };
    }
  }
  o.onStage?.("local");
  const local = pickQuestions(o);
  return {
    questions: local.questions,
    source: "local",
    notice: local.shortage
      ? local.questions.length === 0
        ? "Für diese Themen gibt es noch keine Fragen. Lade unter „Meine Fächer“ Vorlesungsfolien oder Skripte hoch oder aktiviere die KI."
        : "Der Demo-Katalog enthält nicht genug passende Fragen – es wurden ähnliche Fragen ergänzt."
      : undefined,
  };
}

/** Deterministische Bewertung für Auswahlfragen, KI- bzw. Schlüsselwort-Bewertung für Freitext. */
export async function gradeQuestion(q: Question, given: GivenAnswer): Promise<Grade> {
  if (q.type !== "text") {
    const r = gradeChoice(q.correct, Array.isArray(given) ? given : null, q.type);
    return { ...r, gradedBy: "rule" };
  }
  const text = typeof given === "string" ? given.trim() : "";
  if (!text) return { credit: 0, isCorrect: false, gradedBy: "rule", feedback: "Keine Antwort abgegeben." };
  if (await aiUsable()) {
    try {
      const r = await aiApi.grade({ question: q.text, sampleAnswer: q.sampleAnswer ?? "", given: text.slice(0, 2000) });
      return { credit: Math.round(r.credit * 100) / 100, isCorrect: r.credit >= 0.6, feedback: r.feedback, gradedBy: "ai" };
    } catch {
      /* Fallback unten */
    }
  }
  const r = gradeTextByKeywords(text, q.keywords);
  const total = r.matched.length + r.missing.length;
  const aspects = `${r.matched.length} von ${total} Kernaspekten`;
  const feedback =
    r.credit >= 1
      ? "Alle Kernaspekte sind enthalten."
      : r.isCorrect
        ? `Weitgehend richtig (${aspects}). Vergleiche mit der Musterlösung, was noch fehlt.`
        : r.credit > 0
          ? `Teilweise richtig (${aspects}). Vergleiche mit der Musterlösung.`
          : "Die zentralen Aspekte fehlen. Lies dir die Musterlösung genau durch.";
  return { credit: r.credit, isCorrect: r.isCorrect, feedback, gradedBy: "keywords" };
}

/** Herkunftslabel eines Quiz: KI, eigene Unterlagen, Demo-Katalog oder gemischt. */
export function quizSource(res: { source: AiSource; questions: Question[] }): "ai" | "document" | "catalog" | "mixed" {
  if (res.source === "ai") return "ai";
  const docs = res.questions.filter((q) => q.source === "document").length;
  return docs === 0 ? "catalog" : docs === res.questions.length ? "document" : "mixed";
}

/** Wählt für die KI gleichmäßig verteilte Abschnitte aus, bis das Zeichenbudget erreicht ist. */
export function sectionsForAi(sections: DocumentSection[], maxChars = DOC_AI_LIMITS.docChars): DocumentSection[] {
  const clipped = sections.map((s): DocumentSection => {
    const { title, body } = sectionHeading(s);
    const text = body.slice(0, DOC_AI_LIMITS.sectionChars);
    return title ? { label: s.label, title: title.slice(0, 200), text } : { label: s.label, text };
  });
  const total = clipped.reduce((n, s) => n + s.text.length, 0);
  if (total <= maxChars) return clipped.slice(0, DOC_AI_LIMITS.sections);
  const ratio = maxChars / total;
  const out: DocumentSection[] = [];
  let used = 0;
  let acc = 0;
  for (const s of clipped) {
    acc += ratio; // jeden ~1/ratio-ten Abschnitt nehmen → Abdeckung des ganzen Dokuments
    if (acc >= 1 && used + s.text.length <= maxChars) {
      out.push(s);
      used += s.text.length;
      acc -= 1;
    }
  }
  return out.slice(0, DOC_AI_LIMITS.sections);
}

/** Quiz aus eigenen Unterlagen: KI (wenn aktiv), sonst lokaler regelbasierter Generator. */
export async function obtainDocumentQuestions(p: {
  doc: StudyDocument;
  subjectName: string;
  topicName: string;
  count: number;
  difficulty: DifficultySetting;
  existing: Question[];
} & TaskHooks): Promise<{ questions: Question[]; source: AiSource; notice?: string }> {
  const existingTexts = new Set(p.existing.map((q) => q.text));
  let notice: string | undefined;
  p.onStage?.("checking");
  if (!p.signal?.aborted && (await aiUsable())) {
    p.onStage?.("ai");
    try {
      const gen = await aiApi.documentQuestions(
        {
          subject: p.subjectName,
          topic: p.topicName,
          documentName: p.doc.name.slice(0, 200),
          sections: sectionsForAi(p.doc.sections),
          count: p.count,
          difficulty: p.difficulty,
          avoid: p.existing.slice(-60).map((q) => q.text.slice(0, 300)),
        },
        p.signal,
      );
      const qs = gen.map((g) => ({
        ...fromGenerated({ ...g, topic: p.topicName }, p.doc.topicId),
        documentId: p.doc.id,
        sourceRef: g.sourceRef,
      }));
      if (qs.length > 0) return { questions: qs.slice(0, p.count), source: "ai" };
    } catch (e) {
      notice = aiFailureNotice(e, p.signal, "Fragen wurden lokal aus deinen Unterlagen erzeugt.");
    }
  }
  p.onStage?.("local");
  // Kurz rendern lassen, damit der Zwischenstand sichtbar wird, bevor die (synchrone) Generierung läuft.
  await new Promise((r) => setTimeout(r, 0));
  const questions = generateDocumentQuestions(p.doc, { count: p.count, difficulty: p.difficulty, existingTexts });
  if (questions.length === 0) {
    return { questions, source: "local", notice: "Aus diesem Dokument konnten lokal keine Fragen erzeugt werden (zu wenig zusammenhängender Text). Mit aktivierter KI klappt es meist trotzdem." };
  }
  if (!notice && questions.length < p.count) notice = `Aus dem Dokument ließen sich lokal ${questions.length} neue Fragen erzeugen.`;
  return { questions, source: "local", notice };
}

export interface ExplanationResult extends Explanation {
  source: AiSource;
}

export async function obtainExplanation(p: {
  subjectName: string;
  topicId: string;
  topicName: string;
  knowledge: number | null;
  mistakes: Question[];
  /** Eigene Unterlagen zum Thema (für die lokale Erklärung ohne KI). */
  documents?: StudyDocument[];
}): Promise<ExplanationResult> {
  if (await aiUsable()) {
    try {
      const r = await aiApi.explain({
        subject: p.subjectName,
        topic: p.topicName,
        knowledge: p.knowledge,
        mistakes: p.mistakes.map((m) => m.text.slice(0, 400)),
      });
      return { ...r, source: "ai" };
    } catch {
      /* Fallback */
    }
  }
  return { ...localExplanation(p), source: "local" };
}

export function localExplanation(p: { topicId: string; topicName: string; knowledge: number | null; mistakes: Question[]; documents?: StudyDocument[] }): Explanation {
  const lesson = LESSONS[p.topicId];
  const level = p.knowledge ?? 0;
  const intro =
    p.knowledge === null
      ? `Du hast „${p.topicName}“ noch nicht getestet. Hier ist ein kompakter Einstieg.`
      : level < 45
        ? `Dein Wissensstand in „${p.topicName}“ liegt bei ${p.knowledge} %. Wir starten deshalb bei den Grundlagen und gehen Schritt für Schritt vor.`
        : level < 65
          ? `Mit ${p.knowledge} % hast du in „${p.topicName}“ schon eine Basis. Wir festigen die Grundlagen und schließen die Lücken.`
          : `Mit ${p.knowledge} % beherrschst du „${p.topicName}“ bereits gut. Hier sind vertiefende Punkte.`;
  const mistakeAnalysis = p.mistakes.length
    ? `Du hattest zuletzt bei ${p.mistakes.length === 1 ? "einer Frage" : `${p.mistakes.length} Fragen`} Schwierigkeiten:\n` +
      p.mistakes
        .map((m) => `• „${m.text}“${m.commonMistakes && m.commonMistakes !== "—" ? ` – typischer Fehler: ${m.commonMistakes}` : ""}`)
        .join("\n")
    : "";
  if (!lesson && p.documents?.length) return documentExplanation(p.topicName, intro, mistakeAnalysis, p.mistakes, p.documents);
  if (!lesson) {
    return {
      title: p.topicName,
      explanation: `${intro}\n\nFür dieses Thema sind im Demo-Modus keine vorbereiteten Lerninhalte hinterlegt. Aktiviere die KI-Funktionen (ANTHROPIC_API_KEY), um eine individuelle Erklärung zu erhalten.`,
      keyPoints: [],
      example: "",
      mistakeAnalysis,
    };
  }
  const body = level < 65 || p.knowledge === null ? `${lesson.basics}${level >= 45 ? `\n\n${lesson.advanced}` : ""}` : lesson.advanced;
  return { title: p.topicName, explanation: `${intro}\n\n${body}`, keyPoints: lesson.keyPoints, example: lesson.example, mistakeAnalysis };
}

/** Ohne KI: relevante Passagen aus den eigenen Unterlagen – zuerst die Fundstellen bisheriger Fehler. */
function documentExplanation(topicName: string, intro: string, mistakeAnalysis: string, mistakes: Question[], docs: StudyDocument[]): Explanation {
  const refs = new Set(mistakes.filter((m) => m.documentId && m.sourceRef).map((m) => `${m.documentId}|${m.sourceRef}`));
  const all = docs.flatMap((d) => d.sections.map((s) => ({ doc: d, s, hit: refs.has(`${d.id}|${s.label}`) })));
  const chosen = [...all.filter((x) => x.hit), ...all.filter((x) => !x.hit)].slice(0, 4);
  const passages = chosen.map((x) => {
    // Folien-/Seitentitel absetzen, restliche Zeilen zu Fließtext verbinden
    const { title, body } = sectionHeading(x.s);
    const flat = `${title ? `${title}: ` : ""}${body.replace(/\n/g, " ")}`;
    return `${x.doc.name} · ${x.s.label}${x.hit ? " (hier lagen deine Fehler)" : ""} – ${flat.length > 600 ? `${flat.slice(0, 600)} …` : flat}`;
  });
  return {
    title: topicName,
    explanation: `${intro}\n\nOhne KI fasst KnowledgeMatch die wichtigsten Stellen aus deinen eigenen Unterlagen zusammen:\n\n${passages.join("\n\n")}`,
    keyPoints: chosen.map((x) => `${x.s.label}: ${x.s.text.split(/(?<=[.!?])\s|\n/)[0].slice(0, 160)}`),
    example: "",
    mistakeAnalysis,
  };
}