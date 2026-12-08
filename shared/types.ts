// Gemeinsame Domänentypen für Frontend und Server.
// Sie spiegeln das relationale Datenmodell (siehe supabase/migrations) wider.

export type Difficulty = "easy" | "medium" | "hard";
export type DifficultySetting = Difficulty | "mixed";
export type QuestionType = "single" | "multiple" | "truefalse" | "text";
export type SessionKind = "quiz" | "practice" | "check";

export interface User {
  id: string;
  name: string;
  degreeProgram: string;
  semester: number;
  university?: string;
  learningGoals?: string;
  preferredDifficulty: DifficultySetting;
  createdAt: string;
}

export interface Subject {
  id: string;
  userId: string;
  name: string;
  program?: string;
  description?: string;
  examDate?: string; // ISO-Datum (yyyy-mm-dd)
  createdAt: string;
}

export interface Topic {
  id: string;
  subjectId: string;
  name: string;
  description?: string;
  createdAt: string;
}

export interface Question {
  id: string;
  topicId: string;
  type: QuestionType;
  difficulty: Difficulty;
  text: string;
  /** Antwortoptionen (bei Wahr/Falsch: ["Wahr", "Falsch"]). Leer bei Freitext. */
  options: string[];
  /** Indizes der richtigen Optionen (single/truefalse: genau einer). Leer bei Freitext. */
  correct: number[];
  /** Musterlösung für Freitextfragen. */
  sampleAnswer?: string;
  /** Schlüsselbegriffe für die lokale Freitextbewertung; jede Gruppe enthält Synonyme. */
  keywords?: string[][];
  explanation: string;
  commonMistakes: string;
  /** catalog = Demo-Katalog, ai = von Claude erzeugt, document = lokal aus eigenen Unterlagen erzeugt. */
  source: "catalog" | "ai" | "document";
  /** Gesetzt, wenn die Frage aus einem hochgeladenen Dokument stammt. */
  documentId?: string;
  /** Fundstelle im Dokument, z. B. "Folie 4" oder "Seite 12". */
  sourceRef?: string;
  createdAt: string;
}

export type DocumentFileType = "pdf" | "pptx" | "docx" | "txt" | "md";

/** Ein zusammenhängender Textabschnitt eines Dokuments (Folie, Seite oder Absatzblock). */
export interface DocumentSection {
  label: string;
  /** Folientitel bzw. Kapitelüberschrift – getrennt vom Inhalt, damit daraus keine Quizfragen entstehen. */
  title?: string;
  text: string;
}

/** Hochgeladene Vorlesungsfolien bzw. Skripte. Gespeichert wird nur der extrahierte Text. */
export interface StudyDocument {
  id: string;
  subjectId: string;
  topicId: string;
  name: string;
  fileType: DocumentFileType;
  sizeBytes: number;
  sections: DocumentSection[];
  charCount: number;
  /** true, wenn der Text wegen der Größenbegrenzung gekürzt wurde. */
  truncated: boolean;
  createdAt: string;
}

/** Ein Lernzettel zu einem hochgeladenen Dokument (von der KI oder lokal erstellt). */
export interface StudyNotesSection {
  heading: string;
  points: string[];
  /** Fundstelle(n), z. B. "Folie 3–5". */
  sourceRef: string;
}

export interface StudyNotesTerm {
  term: string;
  definition: string;
  sourceRef: string;
}

export interface StudyNotesSelfTest {
  question: string;
  answer: string;
}

export interface StudyNotes {
  id: string;
  documentId: string;
  subjectId: string;
  topicId: string;
  docName: string;
  source: "ai" | "local";
  title: string;
  overview: string;
  sections: StudyNotesSection[];
  keyTerms: StudyNotesTerm[];
  selfTest: StudyNotesSelfTest[];
  examTips: string[];
  createdAt: string;
}

export type GivenAnswer = number[] | string | null; // null = übersprungen

export interface QuizAnswer {
  id: string;
  sessionId: string;
  questionId: string;
  topicId: string;
  difficulty: Difficulty;
  given: GivenAnswer;
  /** Erreichter Anteil 0..1 (Teilpunkte bei Mehrfachauswahl und Freitext). */
  credit: number;
  isCorrect: boolean;
  feedback?: string;
  gradedBy: "rule" | "keywords" | "ai";
  createdAt: string;
}

export interface QuizSession {
  id: string;
  userId: string;
  kind: SessionKind;
  subjectId: string;
  topicIds: string[];
  difficulty: DifficultySetting;
  totalQuestions: number;
  correctAnswers: number;
  /** Punktzahl in Prozent (Summe der Teilpunkte / Anzahl Fragen). */
  score: number;
  durationSec: number;
  startedAt: string;
  completedAt: string;
  /** Wissensstand der Themen direkt vor und nach der Sitzung (für Vorher/Nachher-Vergleiche). */
  knowledgeBefore: Record<string, number | null>;
  knowledgeAfter: Record<string, number | null>;
  questionIds: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
