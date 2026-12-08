// Zod-Schemata für alle KI-Ein- und Ausgaben. Werden serverseitig (Structured Outputs)
// und clientseitig (erneute Validierung) verwendet.
import { z } from "zod/v4";

export const LIMITS = {
  shortText: 200,
  answerText: 2000,
  chatMessage: 1500,
  chatHistory: 12,
  contextChars: 12000,
};

export const DifficultySchema = z.enum(["easy", "medium", "hard"]);

export const GeneratedQuestionSchema = z.object({
  type: z.enum(["single", "multiple", "truefalse", "text"]),
  difficulty: DifficultySchema,
  topic: z.string().describe("Name des Themas, exakt wie in der Anfrage"),
  text: z.string().min(5),
  options: z.array(z.string()).describe("Antwortoptionen; bei truefalse genau ['Wahr','Falsch']; bei text leer"),
  correct: z.array(z.number().int()).describe("0-basierte Indizes der richtigen Optionen; bei text leer"),
  sampleAnswer: z.string().describe("Musterlösung (nur bei text, sonst leerer String)"),
  keywords: z.array(z.string()).describe("3-5 zentrale Fachbegriffe der Musterlösung (nur bei text, sonst leer)"),
  explanation: z.string().describe("Warum die richtige Antwort richtig ist"),
  commonMistakes: z.string().describe("Typische Fehler und Missverständnisse"),
});
export type GeneratedQuestion = z.infer<typeof GeneratedQuestionSchema>;

export const GeneratedQuestionsSchema = z.object({ questions: z.array(GeneratedQuestionSchema) });

/** Strukturelle Plausibilitätsprüfung, die über das JSON-Schema hinausgeht. */
export function isStructurallyValid(q: Pick<GeneratedQuestion, "type" | "options" | "correct" | "sampleAnswer">): boolean {
  const inRange = q.correct.every((i) => i >= 0 && i < q.options.length);
  switch (q.type) {
    case "single":
      return q.options.length >= 3 && q.correct.length === 1 && inRange;
    case "multiple":
      return q.options.length >= 3 && q.correct.length >= 1 && inRange;
    case "truefalse":
      return q.options.length === 2 && q.correct.length === 1 && inRange;
    case "text":
      return q.sampleAnswer.trim().length > 0;
  }
}

export const QuestionRequestSchema = z.object({
  subject: z.string().max(LIMITS.shortText),
  topics: z.array(z.string().max(LIMITS.shortText)).min(1).max(20),
  count: z.number().int().min(1).max(20),
  difficulty: z.enum(["easy", "medium", "hard", "mixed"]),
  focusMistakes: z.array(z.string().max(400)).max(10).optional(),
});

/** Fragen aus hochgeladenen Unterlagen. Der Dokumenttext wird clientseitig auf docChars begrenzt. */
export const DOC_AI_LIMITS = { docChars: 60_000, sectionChars: 8_000, sections: 400 };

const DocSectionsSchema = z
  .array(
    z.object({
      label: z.string().max(100),
      title: z.string().max(200).optional(),
      text: z.string().max(DOC_AI_LIMITS.sectionChars),
    }),
  )
  .min(1)
  .max(DOC_AI_LIMITS.sections);

const withinDocBudget = (r: { sections: { text: string }[] }) => r.sections.reduce((n, s) => n + s.text.length, 0) <= DOC_AI_LIMITS.docChars;

export const DocumentQuestionRequestSchema = z
  .object({
    subject: z.string().max(LIMITS.shortText),
    topic: z.string().max(LIMITS.shortText),
    documentName: z.string().max(LIMITS.shortText),
    sections: DocSectionsSchema,
    count: z.number().int().min(1).max(20),
    difficulty: z.enum(["easy", "medium", "hard", "mixed"]),
    /** Bereits vorhandene Fragen zu diesem Dokument, um Wiederholungen zu vermeiden. */
    avoid: z.array(z.string().max(300)).max(60).optional(),
  })
  .refine(withinDocBudget, { message: "Dokumenttext zu lang" });

/** Lernzettel aus hochgeladenen Unterlagen. */
export const StudyNotesRequestSchema = z
  .object({
    subject: z.string().max(LIMITS.shortText),
    topic: z.string().max(LIMITS.shortText),
    documentName: z.string().max(LIMITS.shortText),
    sections: DocSectionsSchema,
  })
  .refine(withinDocBudget, { message: "Dokumenttext zu lang" });

export const StudyNotesSchema = z.object({
  title: z.string().describe("Kurzer Titel des Lernzettels"),
  overview: z.string().describe("Worum geht es? 2-4 Sätze Zusammenfassung des gesamten Dokuments"),
  sections: z
    .array(
      z.object({
        heading: z.string().describe("Thematische Zwischenüberschrift"),
        points: z.array(z.string()).describe("3-7 Kernaussagen als vollständige, eigenständig verständliche Sätze"),
        sourceRef: z.string().describe("Fundstelle(n), z. B. 'Folie 3' oder 'Folie 3–5'"),
      }),
    )
    .describe("4-10 Abschnitte, die den Stoff logisch gliedern"),
  keyTerms: z
    .array(
      z.object({
        term: z.string(),
        definition: z.string().describe("Definition in 1-2 Sätzen, nur aus den Unterlagen"),
        sourceRef: z.string(),
      }),
    )
    .describe("Die wichtigsten 5-15 Fachbegriffe"),
  selfTest: z
    .array(z.object({ question: z.string(), answer: z.string().describe("Kurze Musterantwort, 1-3 Sätze") }))
    .describe("5-8 Verständnisfragen zum Selbsttest"),
  examTips: z.array(z.string()).describe("2-5 Hinweise, worauf man beim Lernen/in der Prüfung achten sollte"),
});
export type StudyNotesResult = z.infer<typeof StudyNotesSchema>;

export const DocumentQuestionSchema = GeneratedQuestionSchema.omit({ topic: true }).extend({
  sourceRef: z.string().describe("Fundstelle exakt wie im Material angegeben, z. B. 'Folie 4' oder 'Seite 12'"),
});
export type DocumentQuestion = z.infer<typeof DocumentQuestionSchema>;
export const DocumentQuestionsSchema = z.object({ questions: z.array(DocumentQuestionSchema) });

export const GradeRequestSchema = z.object({
  question: z.string().max(1000),
  sampleAnswer: z.string().max(2000),
  given: z.string().max(LIMITS.answerText),
});
export const GradeResultSchema = z.object({
  credit: z.number().describe("Inhaltliche Korrektheit von 0 bis 1"),
  feedback: z.string().describe("Kurzes, konkretes Feedback auf Deutsch (max. 2 Sätze)"),
});

export const ExplainRequestSchema = z.object({
  subject: z.string().max(LIMITS.shortText),
  topic: z.string().max(LIMITS.shortText),
  knowledge: z.number().nullable(),
  mistakes: z.array(z.string().max(500)).max(10),
});
export const ExplanationSchema = z.object({
  title: z.string(),
  explanation: z.string().describe("Verständliche Erklärung, 2-4 Absätze, durch \\n\\n getrennt"),
  keyPoints: z.array(z.string()).describe("3-5 Kernpunkte"),
  example: z.string().describe("Anschauliches Praxisbeispiel"),
  mistakeAnalysis: z.string().describe("Bezug auf die bisherigen Fehler; leer, falls keine"),
});
export type Explanation = z.infer<typeof ExplanationSchema>;

export const CoachRequestSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .min(1)
    .max(LIMITS.chatHistory),
  context: z.string().max(LIMITS.contextChars),
});
export const CoachReplySchema = z.object({
  reply: z.string(),
  nextSteps: z.array(z.string()).describe("0-3 konkrete nächste Schritte"),
});
export type CoachReply = z.infer<typeof CoachReplySchema>;

export const RecommendationRequestSchema = z.object({ context: z.string().max(LIMITS.contextChars) });
export const RecommendationsSchema = z.object({
  recommendations: z.array(
    z.object({
      topic: z.string().describe("Exakter Themenname aus dem Kontext"),
      title: z.string(),
      reason: z.string().describe("Begründung mit Bezug auf konkrete Daten"),
    }),
  ),
});
export type Recommendations = z.infer<typeof RecommendationsSchema>;
