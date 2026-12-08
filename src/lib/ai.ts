// Client für die serverseitigen KI-Endpunkte. Jede Antwort wird erneut mit Zod validiert.
// Ist keine KI verfügbar, liefern die Aufrufer lokale Fallbacks.
import type { z } from "zod/v4";
import {
  CoachReplySchema,
  DocumentQuestionsSchema,
  ExplanationSchema,
  GeneratedQuestionsSchema,
  GradeResultSchema,
  RecommendationsSchema,
  StudyNotesSchema,
  isStructurallyValid,
} from "@shared/schemas";
import { useStore } from "@/store";

export type AiSource = "ai" | "local";

let healthCache: { at: number; ai: boolean; model: string | null } | null = null;

export async function checkAiHealth(force = false): Promise<{ ai: boolean; model: string | null }> {
  if (!force && healthCache && Date.now() - healthCache.at < 60_000) return healthCache;
  try {
    const r = await fetch("/api/health", { signal: AbortSignal.timeout(3000) });
    const j = await r.json();
    healthCache = { at: Date.now(), ai: Boolean(j.ai), model: j.model ?? null };
  } catch {
    healthCache = { at: Date.now(), ai: false, model: null };
  }
  return healthCache;
}

/** KI nutzbar = in den Einstellungen aktiviert UND Server mit API-Schlüssel erreichbar. */
export async function aiUsable(): Promise<boolean> {
  if (!useStore.getState().settings.aiEnabled) return false;
  return (await checkAiHealth()).ai;
}

/** Zeitlimit und optionaler Abbruch durch den Nutzer („Ohne KI fortfahren“). */
function requestSignal(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!signal) return timeout;
  if (typeof AbortSignal.any === "function") return AbortSignal.any([timeout, signal]);
  const c = new AbortController();
  const abort = () => c.abort();
  timeout.addEventListener("abort", abort, { once: true });
  signal.addEventListener("abort", abort, { once: true });
  return c.signal;
}

async function post<S extends z.ZodType>(path: string, body: unknown, schema: S, timeoutMs = 90_000, signal?: AbortSignal): Promise<z.infer<S>> {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: requestSignal(timeoutMs, signal),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error ?? `Fehler ${r.status}`);
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new Error("KI-Antwort hatte ein unerwartetes Format");
  return parsed.data;
}

export const aiApi = {
  questions: async (body: { subject: string; topics: string[]; count: number; difficulty: string; focusMistakes?: string[] }, signal?: AbortSignal) => {
    const r = await post("/api/ai/questions", body, GeneratedQuestionsSchema, 150_000, signal);
    return r.questions.filter(isStructurallyValid);
  },
  documentQuestions: async (body: {
    subject: string;
    topic: string;
    documentName: string;
    sections: { label: string; title?: string; text: string }[];
    count: number;
    difficulty: string;
    avoid?: string[];
  }, signal?: AbortSignal) => {
    const r = await post("/api/ai/document-questions", body, DocumentQuestionsSchema, 180_000, signal);
    return r.questions.filter(isStructurallyValid);
  },
  studyNotes: (body: { subject: string; topic: string; documentName: string; sections: { label: string; title?: string; text: string }[] }, signal?: AbortSignal) =>
    post("/api/ai/study-notes", body, StudyNotesSchema, 180_000, signal),
  grade: (body: { question: string; sampleAnswer: string; given: string }) => post("/api/ai/grade", body, GradeResultSchema, 45_000),
  explain: (body: { subject: string; topic: string; knowledge: number | null; mistakes: string[] }) => post("/api/ai/explain", body, ExplanationSchema),
  coach: (body: { messages: { role: "user" | "assistant"; content: string }[]; context: string }) => post("/api/ai/coach", body, CoachReplySchema),
  recommendations: (body: { context: string }) => post("/api/ai/recommendations", body, RecommendationsSchema, 60_000),
};
