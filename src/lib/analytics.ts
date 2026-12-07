// Abgeleitete Kennzahlen aus den gespeicherten Quizdaten.
import { useMemo } from "react";
import type { Question, QuizAnswer, QuizSession, Subject, Topic } from "@shared/types";
import { computeTopicKnowledge, isGap, mean, type TopicKnowledge } from "@shared/knowledge";
import { toAnswerLike, useStore } from "@/store";
import { CATALOG } from "@/data/catalog";

export interface TopicView extends TopicKnowledge {
  topic: Topic;
  subject: Subject;
  lastTestScore: number | null;
}

export interface SubjectView {
  subject: Subject;
  topics: TopicView[];
  score: number | null;
  gaps: number;
  lastActivity: string | null;
}

export function buildTopicViews(subjects: Subject[], topics: Topic[], answers: QuizAnswer[], sessions: QuizSession[], now = Date.now()): TopicView[] {
  const like = toAnswerLike(answers, sessions);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  return topics
    .filter((t) => subjectMap.has(t.subjectId))
    .map((topic) => {
      const k = computeTopicKnowledge(topic.id, like, now);
      // Letztes Testergebnis: Anteil der Teilpunkte im jüngsten Quiz/Test mit diesem Thema
      const tests = sessions
        .filter((s) => s.kind !== "practice" && s.topicIds.includes(topic.id))
        .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
      let lastTestScore: number | null = null;
      if (tests[0]) {
        const own = answers.filter((a) => a.sessionId === tests[0].id && a.topicId === topic.id);
        if (own.length) lastTestScore = Math.round((own.reduce((x, a) => x + a.credit, 0) / own.length) * 100);
      }
      return { ...k, topic, subject: subjectMap.get(topic.subjectId)!, lastTestScore };
    });
}

export function useTopicViews(): TopicView[] {
  const subjects = useStore((s) => s.subjects);
  const topics = useStore((s) => s.topics);
  const answers = useStore((s) => s.answers);
  const sessions = useStore((s) => s.sessions);
  return useMemo(() => buildTopicViews(subjects, topics, answers, sessions), [subjects, topics, answers, sessions]);
}

export function useSubjectViews(): SubjectView[] {
  const views = useTopicViews();
  const subjects = useStore((s) => s.subjects);
  const sessions = useStore((s) => s.sessions);
  return useMemo(
    () =>
      subjects.map((subject) => {
        const tv = views.filter((v) => v.subject.id === subject.id);
        const last = sessions.filter((s) => s.subjectId === subject.id).sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0];
        return {
          subject,
          topics: tv,
          score: mean(tv.map((v) => v.score)),
          gaps: tv.filter((v) => isGap(v.score)).length,
          lastActivity: last?.completedAt ?? null,
        };
      }),
    [views, subjects, sessions],
  );
}

export function useAllQuestions(): Map<string, Question> {
  const custom = useStore((s) => s.questions);
  return useMemo(() => new Map([...CATALOG, ...custom].map((q) => [q.id, q])), [custom]);
}

export function questionPool(topicId: string, custom: Question[]): Question[] {
  return [...CATALOG, ...custom].filter((q) => q.topicId === topicId);
}

/** Leistungsverlauf: Wissensstand über die Zeit (nach jeder Sitzung). */
export function knowledgeTimeline(topicIds: string[], answers: QuizAnswer[], sessions: QuizSession[]) {
  const like = toAnswerLike(answers, sessions);
  const sorted = [...sessions].sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  return sorted
    .filter((s) => s.topicIds.some((t) => topicIds.includes(t)))
    .map((s) => {
      const t = new Date(s.completedAt).getTime();
      const values = topicIds.map((id) => computeTopicKnowledge(id, like, t).score);
      return { date: s.completedAt, sessionId: s.id, score: s.score, knowledge: mean(values) };
    });
}

/** Falsch beantwortete Fragen zu einem Thema (jüngste zuerst, ohne Duplikate). */
export function mistakesForTopic(topicId: string, answers: QuizAnswer[], questions: Map<string, Question>, limit = 5) {
  const seen = new Set<string>();
  const out: { question: Question; answer: QuizAnswer }[] = [];
  for (const a of [...answers].sort((x, y) => y.createdAt.localeCompare(x.createdAt))) {
    if (a.topicId !== topicId || a.isCorrect || seen.has(a.questionId)) continue;
    const q = questions.get(a.questionId);
    if (!q) continue;
    seen.add(a.questionId);
    out.push({ question: q, answer: a });
    if (out.length >= limit) break;
  }
  return out;
}

export function totalLearningSeconds(sessions: QuizSession[]): number {
  return sessions.reduce((x, s) => x + s.durationSec, 0);
}
