// Zentraler Anwendungszustand. Im Demo-Modus wird er im localStorage persistiert
// (Repository-Schicht). Das Schema entspricht den Supabase-Tabellen.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  ChatMessage,
  DifficultySetting,
  GivenAnswer,
  Question,
  QuizAnswer,
  QuizSession,
  SessionKind,
  StudyDocument,
  StudyNotes,
  Subject,
  Topic,
  User,
} from "@shared/types";
import { computeTopicKnowledge, type AnswerLike } from "@shared/knowledge";
import { buildDemoData } from "@/data/demo";
import { CATALOG } from "@/data/catalog";
import { uid } from "@/lib/utils";

export interface Grade {
  credit: number;
  isCorrect: boolean;
  feedback?: string;
  gradedBy: QuizAnswer["gradedBy"];
}

export interface QuizResponse {
  given: GivenAnswer;
  confirmed: boolean;
  grade?: Grade;
}

export interface ActiveQuiz {
  id: string;
  kind: SessionKind;
  subjectId: string;
  topicIds: string[];
  difficulty: DifficultySetting;
  questionIds: string[];
  current: number;
  responses: Record<string, QuizResponse>;
  startedAt: string;
  source: "ai" | "catalog" | "mixed" | "document";
}

export interface PracticeFlow {
  topicId: string;
  step: 0 | 1 | 2 | 3;
  startedAt: string;
  knowledgeBefore: number | null;
  lastTestScore: number | null;
  practiceQuizId?: string;
  practiceSessionId?: string;
  checkQuizId?: string;
  checkSessionId?: string;
}

export interface Settings {
  aiEnabled: boolean;
  notifications: { dailyReminder: boolean; weeklyReport: boolean; examAlerts: boolean };
}

interface State {
  initialized: boolean;
  mode: "demo" | "personal";
  user: User;
  subjects: Subject[];
  topics: Topic[];
  /** Eigene bzw. KI-generierte Fragen (der Demo-Katalog wird separat geladen). */
  questions: Question[];
  /** Hochgeladene Unterlagen (nur extrahierter Text). */
  documents: StudyDocument[];
  /** Lernzettel zu hochgeladenen Unterlagen (höchstens einer pro Dokument). */
  studyNotes: StudyNotes[];
  sessions: QuizSession[];
  answers: QuizAnswer[];
  settings: Settings;
  activeQuiz: ActiveQuiz | null;
  practice: PracticeFlow | null;
  coachMessages: ChatMessage[];
  /** „Erste Schritte“-Checkliste auf dem Dashboard ausgeblendet. */
  onboardingDismissed: boolean;
  /** Zeitpunkt der letzten Datensicherung (Export als Datei). */
  lastBackupAt: string | null;
}

/** Daten, die in eine Sicherungsdatei geschrieben bzw. daraus wiederhergestellt werden. */
export type BackupData = Pick<State, "mode" | "user" | "subjects" | "topics" | "questions" | "documents" | "studyNotes" | "sessions" | "answers" | "settings" | "coachMessages">;

interface Actions {
  startDemo: () => void;
  startPersonal: (u: { name: string; degreeProgram: string; semester: number }) => void;
  resetData: () => void;
  logout: () => void;
  updateUser: (patch: Partial<User>) => void;
  updateSettings: (patch: Partial<Settings>) => void;

  addSubject: (s: Omit<Subject, "id" | "userId" | "createdAt">, topicNames: string[]) => string;
  updateSubject: (id: string, patch: Partial<Subject>) => void;
  deleteSubject: (id: string) => void;
  addTopic: (subjectId: string, name: string, description?: string) => string;
  updateTopic: (id: string, patch: Partial<Topic>) => void;
  deleteTopic: (id: string) => void;

  addQuestions: (qs: Question[]) => void;
  addDocument: (d: Omit<StudyDocument, "id" | "createdAt">) => string;
  updateDocument: (id: string, patch: Partial<Pick<StudyDocument, "topicId" | "name">>) => void;
  deleteDocument: (id: string) => void;
  saveStudyNotes: (n: StudyNotes) => void;
  deleteStudyNotes: (id: string) => void;
  startQuiz: (q: Omit<ActiveQuiz, "id" | "current" | "responses" | "startedAt">) => string;
  setResponse: (questionId: string, given: GivenAnswer) => void;
  confirmResponse: (questionId: string, grade?: Grade) => void;
  goTo: (index: number) => void;
  cancelQuiz: () => void;
  finishQuiz: (grades: Record<string, Grade>) => QuizSession;

  setPractice: (p: PracticeFlow | null) => void;
  setCoachMessages: (m: ChatMessage[]) => void;

  dismissOnboarding: () => void;
  markBackup: () => void;
  restoreBackup: (data: BackupData, exportedAt: string) => void;
}

const EMPTY_USER: User = {
  id: "user-local",
  name: "",
  degreeProgram: "",
  semester: 1,
  preferredDifficulty: "mixed",
  createdAt: new Date().toISOString(),
};

const DEFAULT_SETTINGS: Settings = {
  aiEnabled: true,
  notifications: { dailyReminder: true, weeklyReport: false, examAlerts: true },
};

const initial: State = {
  initialized: false,
  mode: "demo",
  user: EMPTY_USER,
  subjects: [],
  topics: [],
  questions: [],
  documents: [],
  studyNotes: [],
  sessions: [],
  answers: [],
  settings: DEFAULT_SETTINGS,
  activeQuiz: null,
  practice: null,
  coachMessages: [],
  onboardingDismissed: false,
  lastBackupAt: null,
};

export function toAnswerLike(answers: QuizAnswer[], sessions: QuizSession[]): AnswerLike[] {
  const kind = new Map(sessions.map((s) => [s.id, s.kind]));
  return answers.map((a) => ({ ...a, kind: kind.get(a.sessionId) ?? "quiz" }));
}

export const useStore = create<State & Actions>()(
  persist(
    (set, get) => ({
      ...initial,

      startDemo: () => {
        const d = buildDemoData();
        set({ ...initial, ...d, questions: [], initialized: true, mode: "demo", settings: get().settings });
      },
      startPersonal: (u) =>
        set({
          ...initial,
          initialized: true,
          mode: "personal",
          user: { ...EMPTY_USER, ...u, id: uid("user"), createdAt: new Date().toISOString() },
          settings: get().settings,
        }),
      resetData: () => {
        if (get().mode === "demo") get().startDemo();
        else set({ subjects: [], topics: [], questions: [], documents: [], studyNotes: [], sessions: [], answers: [], activeQuiz: null, practice: null, coachMessages: [] });
      },
      logout: () => set({ initialized: false, activeQuiz: null, practice: null }),
      updateUser: (patch) => set((s) => ({ user: { ...s.user, ...patch } })),
      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      addSubject: (data, topicNames) => {
        const id = uid("s");
        const now = new Date().toISOString();
        const subject: Subject = { ...data, id, userId: get().user.id, createdAt: now };
        const topics: Topic[] = topicNames
          .map((n) => n.trim())
          .filter(Boolean)
          .map((name) => ({ id: uid("t"), subjectId: id, name, createdAt: now }));
        set((s) => ({ subjects: [...s.subjects, subject], topics: [...s.topics, ...topics] }));
        return id;
      },
      updateSubject: (id, patch) => set((s) => ({ subjects: s.subjects.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteSubject: (id) =>
        set((s) => {
          // Kaskadierendes Löschen (entspricht ON DELETE CASCADE in der Datenbank)
          const topicIds = new Set(s.topics.filter((t) => t.subjectId === id).map((t) => t.id));
          const sessionIds = new Set(s.sessions.filter((x) => x.subjectId === id).map((x) => x.id));
          return {
            subjects: s.subjects.filter((x) => x.id !== id),
            topics: s.topics.filter((t) => !topicIds.has(t.id)),
            questions: s.questions.filter((q) => !topicIds.has(q.topicId)),
            documents: s.documents.filter((d) => d.subjectId !== id),
            studyNotes: s.studyNotes.filter((n) => n.subjectId !== id),
            sessions: s.sessions.filter((x) => !sessionIds.has(x.id)),
            answers: s.answers.filter((a) => !sessionIds.has(a.sessionId)),
            activeQuiz: s.activeQuiz?.subjectId === id ? null : s.activeQuiz,
            practice: s.practice && topicIds.has(s.practice.topicId) ? null : s.practice,
          };
        }),
      addTopic: (subjectId, name, description) => {
        const id = uid("t");
        set((s) => ({ topics: [...s.topics, { id, subjectId, name: name.trim(), description, createdAt: new Date().toISOString() }] }));
        return id;
      },
      updateTopic: (id, patch) => set((s) => ({ topics: s.topics.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      deleteTopic: (id) =>
        set((s) => ({
          topics: s.topics.filter((t) => t.id !== id),
          questions: s.questions.filter((q) => q.topicId !== id),
          documents: s.documents.filter((d) => d.topicId !== id),
          studyNotes: s.studyNotes.filter((n) => n.topicId !== id),
          answers: s.answers.filter((a) => a.topicId !== id),
          sessions: s.sessions.map((x) => ({ ...x, topicIds: x.topicIds.filter((t) => t !== id) })),
          practice: s.practice?.topicId === id ? null : s.practice,
        })),

      addQuestions: (qs) => set((s) => ({ questions: [...s.questions, ...qs.filter((q) => !s.questions.some((x) => x.id === q.id))] })),
      addDocument: (d) => {
        const id = uid("doc");
        set((s) => ({ documents: [...s.documents, { ...d, id, createdAt: new Date().toISOString() }] }));
        return id;
      },
      updateDocument: (id, patch) =>
        set((s) => ({
          documents: s.documents.map((d) => (d.id === id ? { ...d, ...patch } : d)),
          studyNotes: s.studyNotes.map((n) => (n.documentId === id ? { ...n, topicId: patch.topicId ?? n.topicId, docName: patch.name ?? n.docName } : n)),
          // Noch nie beantwortete Fragen wandern mit dem Dokument ins neue Thema
          questions: patch.topicId
            ? s.questions.map((q) => (q.documentId === id && !s.answers.some((a) => a.questionId === q.id) ? { ...q, topicId: patch.topicId! } : q))
            : s.questions,
        })),
      // Bereits erzeugte Fragen bleiben erhalten, damit alte Ergebnisse vollständig bleiben.
      deleteDocument: (id) => set((s) => ({ documents: s.documents.filter((d) => d.id !== id), studyNotes: s.studyNotes.filter((n) => n.documentId !== id) })),
      saveStudyNotes: (n) => set((s) => ({ studyNotes: [...s.studyNotes.filter((x) => x.documentId !== n.documentId), n] })),
      deleteStudyNotes: (id) => set((s) => ({ studyNotes: s.studyNotes.filter((n) => n.id !== id) })),

      startQuiz: (q) => {
        const id = uid("quiz");
        set({ activeQuiz: { ...q, id, current: 0, responses: {}, startedAt: new Date().toISOString() } });
        return id;
      },
      setResponse: (questionId, given) =>
        set((s) => {
          if (!s.activeQuiz) return {};
          const prev = s.activeQuiz.responses[questionId];
          if (prev?.confirmed) return {};
          return { activeQuiz: { ...s.activeQuiz, responses: { ...s.activeQuiz.responses, [questionId]: { given, confirmed: false } } } };
        }),
      confirmResponse: (questionId, grade) =>
        set((s) => {
          if (!s.activeQuiz) return {};
          const prev = s.activeQuiz.responses[questionId] ?? { given: null, confirmed: false };
          return { activeQuiz: { ...s.activeQuiz, responses: { ...s.activeQuiz.responses, [questionId]: { ...prev, confirmed: true, grade } } } };
        }),
      goTo: (index) => set((s) => (s.activeQuiz ? { activeQuiz: { ...s.activeQuiz, current: Math.max(0, Math.min(index, s.activeQuiz.questionIds.length - 1)) } } : {})),
      cancelQuiz: () => set({ activeQuiz: null }),

      finishQuiz: (grades) => {
        const s = get();
        const quiz = s.activeQuiz;
        if (!quiz) throw new Error("Kein aktives Quiz");
        const sessionId = uid("sess");
        const startedMs = new Date(quiz.startedAt).getTime();
        const endMs = Date.now();
        const qMap = new Map([...s.questions].map((q) => [q.id, q]));
        CATALOG.forEach((q) => qMap.set(q.id, q));

        const newAnswers: QuizAnswer[] = quiz.questionIds.map((qid, i) => {
          const q = qMap.get(qid)!;
          const g = grades[qid] ?? { credit: 0, isCorrect: false, gradedBy: "rule" as const };
          const r = quiz.responses[qid];
          return {
            id: uid("ans"),
            sessionId,
            questionId: qid,
            topicId: q.topicId,
            difficulty: q.difficulty,
            given: r?.given ?? null,
            credit: g.credit,
            isCorrect: g.isCorrect,
            feedback: g.feedback,
            gradedBy: g.gradedBy,
            // Zeitstempel innerhalb der Sitzung verteilen (Reihenfolge bleibt erhalten)
            createdAt: new Date(Math.min(endMs, startedMs + ((i + 1) * (endMs - startedMs)) / quiz.questionIds.length)).toISOString(),
          };
        });
        const topicIds = [...new Set(newAnswers.map((a) => a.topicId))];
        const prevLike = toAnswerLike(s.answers, s.sessions);
        const before: Record<string, number | null> = {};
        topicIds.forEach((t) => (before[t] = computeTopicKnowledge(t, prevLike, endMs).score));
        const session: QuizSession = {
          id: sessionId,
          userId: s.user.id,
          kind: quiz.kind,
          subjectId: quiz.subjectId,
          topicIds,
          difficulty: quiz.difficulty,
          totalQuestions: newAnswers.length,
          correctAnswers: newAnswers.filter((a) => a.isCorrect).length,
          score: Math.round((newAnswers.reduce((x, a) => x + a.credit, 0) / Math.max(1, newAnswers.length)) * 100),
          durationSec: Math.max(1, Math.round((endMs - startedMs) / 1000)),
          startedAt: quiz.startedAt,
          completedAt: new Date(endMs).toISOString(),
          knowledgeBefore: before,
          knowledgeAfter: {},
          questionIds: quiz.questionIds,
        };
        const allSessions = [...s.sessions, session];
        const allLike = toAnswerLike([...s.answers, ...newAnswers], allSessions);
        topicIds.forEach((t) => (session.knowledgeAfter[t] = computeTopicKnowledge(t, allLike, endMs).score));
        set({ sessions: allSessions, answers: [...s.answers, ...newAnswers], activeQuiz: null });
        return session;
      },

      setPractice: (p) => set({ practice: p }),
      setCoachMessages: (m) => set({ coachMessages: m.slice(-40) }),

      dismissOnboarding: () => set({ onboardingDismissed: true }),
      markBackup: () => set({ lastBackupAt: new Date().toISOString() }),
      restoreBackup: (data, exportedAt) =>
        set({
          ...initial,
          ...data,
          initialized: true,
          // Wer eine Sicherung einspielt, kennt die App bereits.
          onboardingDismissed: true,
          lastBackupAt: exportedAt,
        }),
    }),
    {
      name: "knowledgematch-v1",
      version: 1,
    },
  ),
);

