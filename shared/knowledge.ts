// Wissensberechnung von KnowledgeMatch.
// Bewusst deterministisch und nachvollziehbar – die KI liefert Inhalte,
// die Prozentwerte entstehen ausschließlich hier.

import type { Difficulty, QuizAnswer, SessionKind } from "./types";

export const KNOWLEDGE_PARAMS = {
  /** Schwierigere Fragen zählen stärker. */
  difficultyWeight: { easy: 0.8, medium: 1.0, hard: 1.3 } as Record<Difficulty, number>,
  /** Übungsfragen (mit Erklärung direkt davor) zählen halb, Tests voll. */
  kindWeight: { quiz: 1, check: 1, practice: 0.5 } as Record<SessionKind, number>,
  /** Halbwertszeit der Aktualität in Tagen. */
  halfLifeDays: 60,
  /** Ältere Antworten verlieren nie mehr als 80 % ihres Gewichts. */
  minRecencyFactor: 0.2,
  /** Neutrale Vorannahme (50 %) mit dem Gewicht von 2 Antworten. Verhindert 100 % nach 2 Fragen. */
  priorScore: 0.5,
  priorWeight: 2,
  /** Ab dieser Datenbasis (gewichtete Antworten) gilt die Einschätzung als belastbar. */
  reliableEvidence: 8,
  /** Unterhalb dieser Datenbasis: "Noch nicht ausreichend getestet". */
  lowEvidence: 4,
};

export type KnowledgeStatus = "very_good" | "good" | "needs_work" | "critical" | "untested";
export type Confidence = "none" | "low" | "medium" | "high";

export interface TopicKnowledge {
  topicId: string;
  /** Wissensstand 0..100 oder null, wenn noch nie getestet. */
  score: number | null;
  /** Reine Trefferquote ohne Vorannahme (0..100). */
  rawAccuracy: number | null;
  evidence: number;
  confidence: Confidence;
  status: KnowledgeStatus;
  totalAttempts: number;
  correctAttempts: number;
  lastAssessedAt: string | null;
}

export type AnswerLike = Pick<QuizAnswer, "topicId" | "difficulty" | "credit" | "isCorrect" | "createdAt"> & {
  kind: SessionKind;
};

const DAY_MS = 86_400_000;

export function recencyFactor(createdAt: string, now: number): number {
  const ageDays = Math.max(0, (now - new Date(createdAt).getTime()) / DAY_MS);
  const f = Math.pow(0.5, ageDays / KNOWLEDGE_PARAMS.halfLifeDays);
  return Math.max(KNOWLEDGE_PARAMS.minRecencyFactor, f);
}

export function answerWeight(a: AnswerLike, now: number): number {
  return (
    KNOWLEDGE_PARAMS.difficultyWeight[a.difficulty] *
    KNOWLEDGE_PARAMS.kindWeight[a.kind] *
    recencyFactor(a.createdAt, now)
  );
}

export function statusFromScore(score: number | null): KnowledgeStatus {
  if (score === null) return "untested";
  if (score >= 80) return "very_good";
  if (score >= 65) return "good";
  if (score >= 45) return "needs_work";
  return "critical";
}

export function confidenceFromEvidence(evidence: number, attempts: number): Confidence {
  if (attempts === 0) return "none";
  if (evidence < KNOWLEDGE_PARAMS.lowEvidence) return "low";
  if (evidence < KNOWLEDGE_PARAMS.reliableEvidence) return "medium";
  return "high";
}

/**
 * Wissensstand = (Σ Gewicht·Teilpunkte + Vorannahme·k) / (Σ Gewicht + k)
 * Gewicht = Schwierigkeit × Sitzungsart × Aktualität.
 */
export function computeTopicKnowledge(
  topicId: string,
  answers: AnswerLike[],
  now: number = Date.now(),
): TopicKnowledge {
  const own = answers.filter((a) => a.topicId === topicId && new Date(a.createdAt).getTime() <= now);
  if (own.length === 0) {
    return {
      topicId,
      score: null,
      rawAccuracy: null,
      evidence: 0,
      confidence: "none",
      status: "untested",
      totalAttempts: 0,
      correctAttempts: 0,
      lastAssessedAt: null,
    };
  }
  let wSum = 0;
  let wCredit = 0;
  let rawCredit = 0;
  let last = 0;
  for (const a of own) {
    const w = answerWeight(a, now);
    wSum += w;
    wCredit += w * a.credit;
    rawCredit += a.credit;
    last = Math.max(last, new Date(a.createdAt).getTime());
  }
  const { priorScore, priorWeight } = KNOWLEDGE_PARAMS;
  const score = ((wCredit + priorScore * priorWeight) / (wSum + priorWeight)) * 100;
  const rounded = Math.round(score);
  return {
    topicId,
    score: rounded,
    rawAccuracy: Math.round((rawCredit / own.length) * 100),
    evidence: Math.round(wSum * 10) / 10,
    confidence: confidenceFromEvidence(wSum, own.length),
    status: statusFromScore(rounded),
    totalAttempts: own.length,
    correctAttempts: own.filter((a) => a.isCorrect).length,
    lastAssessedAt: new Date(last).toISOString(),
  };
}

export const STATUS_LABEL: Record<KnowledgeStatus, string> = {
  very_good: "Sehr gut verstanden",
  good: "Gut verstanden",
  needs_work: "Verbesserungsbedarf",
  critical: "Kritische Wissenslücke",
  untested: "Noch nicht getestet",
};

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  none: "Keine Daten",
  low: "Noch nicht ausreichend getestet",
  medium: "Vorläufige Einschätzung",
  high: "Wissensstand belastbar eingeschätzt",
};

/** Ein Thema gilt als Wissenslücke, wenn es unter 65 % liegt. */
export function isGap(score: number | null): boolean {
  return score !== null && score < 65;
}

export function mean(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null);
  if (v.length === 0) return null;
  return Math.round(v.reduce((a, b) => a + b, 0) / v.length);
}

// ---------- Bewertung einzelner Antworten (deterministisch) ----------

export function gradeChoice(correct: number[], given: number[] | null, type: "single" | "multiple" | "truefalse") {
  if (!given || given.length === 0) return { credit: 0, isCorrect: false };
  const c = new Set(correct);
  const g = new Set(given);
  if (type !== "multiple") {
    const ok = g.size === 1 && c.has(given[0]);
    return { credit: ok ? 1 : 0, isCorrect: ok };
  }
  // Mehrfachauswahl: Teilpunkte = (richtig gewählt − falsch gewählt) / Anzahl richtiger, min. 0
  let hits = 0;
  let wrong = 0;
  g.forEach((x) => (c.has(x) ? hits++ : wrong++));
  const credit = Math.max(0, (hits - wrong) / c.size);
  const isCorrect = hits === c.size && wrong === 0;
  return { credit: Math.round(credit * 100) / 100, isCorrect };
}

/** Lokale Freitextbewertung über Schlüsselbegriff-Gruppen (Fallback ohne KI). */
export function gradeTextByKeywords(given: string | null, keywords: string[][] | undefined) {
  if (!given || given.trim().length === 0) return { credit: 0, isCorrect: false, matched: [] as string[], missing: [] as string[] };
  const groups = keywords && keywords.length > 0 ? keywords : [];
  if (groups.length === 0) return { credit: 0.5, isCorrect: false, matched: [], missing: [] };
  const text = normalize(given);
  const words = text.split(" ");
  const matched: string[] = [];
  const missing: string[] = [];
  for (const group of groups) {
    const hit = group.some((k) => keywordMatches(text, words, normalize(k)));
    (hit ? matched : missing).push(group[0]);
  }
  const credit = Math.round((matched.length / groups.length) * 100) / 100;
  return { credit, isCorrect: credit >= 0.6, matched, missing };
}

/** Wortstamm ohne typische deutsche Flexionsendungen ("absoluten" → "absolut"). */
function stem(w: string): string {
  return w.length > 5 ? w.replace(/(en|er|es|em|e|n|s)$/, "") : w;
}

/** Treffer als Teilstring oder als Wortfolge mit flektierten Formen. */
function keywordMatches(text: string, words: string[], kw: string): boolean {
  if (!kw) return false;
  if (text.includes(kw)) return true;
  const parts = kw.split(" ").map(stem);
  for (let i = 0; i + parts.length <= words.length; i++) {
    if (parts.every((p, j) => words[i + j].startsWith(p))) return true;
  }
  return false;
}

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
}
