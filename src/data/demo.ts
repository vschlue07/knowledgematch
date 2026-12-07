// Erzeugt den Demo-Datensatz "Alex Müller" inklusive einer realistischen,
// aus echten Antworten bestehenden Lernhistorie. Die Wissensstände entstehen
// durch die Wissensberechnung – nicht durch fest eingetragene Prozentwerte.
import type { Question, QuizAnswer, QuizSession, Subject, Topic, User } from "@shared/types";
import { answerWeight, computeTopicKnowledge, gradeChoice, KNOWLEDGE_PARAMS, type AnswerLike } from "@shared/knowledge";
import { CATALOG } from "./catalog";
import { seededRandom } from "@/lib/utils";

export const DEMO_USER_ID = "user-demo-alex";

interface TopicSeed {
  id: string;
  name: string;
  description: string;
  target: number; // Zielwert laut Demo-Szenario
}
interface SubjectSeed {
  id: string;
  name: string;
  program: string;
  description: string;
  examInDays: number;
  sessionsDaysAgo: number[];
  topics: TopicSeed[];
}

export const DEMO_SUBJECTS: SubjectSeed[] = [
  {
    id: "s-wi",
    name: "Wirtschaftsinformatik",
    program: "B.Sc. Wirtschaftsinformatik, 3. Semester",
    description: "Grundlagen betrieblicher Informationssysteme, Datenbanken und Prozessmodellierung.",
    examInDays: 38,
    sessionsDaysAgo: [34, 24, 15, 6],
    topics: [
      { id: "t-wi-grundlagen", name: "Grundlagen der Wirtschaftsinformatik", description: "Begriffe, Daten/Information/Wissen, soziotechnische Systeme", target: 92 },
      { id: "t-wi-is", name: "Informationssysteme", description: "ERP, CRM, SCM, OLTP und OLAP", target: 84 },
      { id: "t-wi-db", name: "Datenbanken", description: "Relationales Modell, Schlüssel, SQL, Beziehungen", target: 68 },
      { id: "t-wi-norm", name: "Normalisierung", description: "Funktionale Abhängigkeiten, 1NF bis 3NF, Anomalien", target: 35 },
      { id: "t-wi-bpm", name: "Prozessmanagement", description: "Geschäftsprozesse, EPK, BPMN", target: 51 },
    ],
  },
  {
    id: "s-rw",
    name: "Rechnungswesen",
    program: "B.Sc. Wirtschaftsinformatik, 3. Semester",
    description: "Externes und internes Rechnungswesen.",
    examInDays: 45,
    sessionsDaysAgo: [30, 19, 9, 3],
    topics: [
      { id: "t-rw-bilanz", name: "Bilanz", description: "Aktiva, Passiva, Bilanzveränderungen", target: 88 },
      { id: "t-rw-guv", name: "Gewinn- und Verlustrechnung", description: "Erträge, Aufwendungen, GKV/UKV", target: 75 },
      { id: "t-rw-kosten", name: "Kostenrechnung", description: "Kostenarten, -stellen, -träger, BAB", target: 42 },
      { id: "t-rw-db", name: "Deckungsbeitrag", description: "Teilkostenrechnung, Break-even, Zusatzaufträge", target: 64 },
    ],
  },
  {
    id: "s-st",
    name: "Statistik",
    program: "B.Sc. Wirtschaftsinformatik, 3. Semester",
    description: "Deskriptive Statistik und Wahrscheinlichkeitsrechnung.",
    examInDays: 52,
    sessionsDaysAgo: [27, 17, 8, 2],
    topics: [
      { id: "t-st-deskr", name: "Deskriptive Statistik", description: "Skalenniveaus, Häufigkeiten, Darstellungen", target: 78 },
      { id: "t-st-mittel", name: "Mittelwert und Median", description: "Lageparameter und ihre Eigenschaften", target: 94 },
      { id: "t-st-varianz", name: "Varianz und Standardabweichung", description: "Streuungsmaße und Transformationen", target: 39 },
      { id: "t-st-wahr", name: "Wahrscheinlichkeitsrechnung", description: "Laplace, bedingte Wahrscheinlichkeit, Unabhängigkeit", target: 56 },
    ],
  },
];

export interface SeedData {
  user: User;
  subjects: Subject[];
  topics: Topic[];
  sessions: QuizSession[];
  answers: QuizAnswer[];
}

const DAY = 86_400_000;
const QUESTIONS_PER_TOPIC = 3;

function isoDateIn(days: number, now: number) {
  return new Date(now + days * DAY).toISOString().slice(0, 10);
}

/** Gegebene Antwort passend zur erzielten Bewertung erzeugen. */
function givenFor(q: Question, credit: number): QuizAnswer["given"] {
  if (q.type === "text") {
    if (credit >= 0.99) return q.sampleAnswer ?? "";
    if (credit <= 0) return "Da bin ich mir nicht sicher.";
    const words = (q.sampleAnswer ?? "").split(" ");
    return words.slice(0, Math.max(4, Math.round(words.length * credit))).join(" ") + " …";
  }
  if (credit >= 0.99) return [...q.correct];
  const wrong = q.options.map((_, i) => i).find((i) => !q.correct.includes(i));
  return wrong === undefined ? [] : [wrong];
}

export function buildDemoData(now: number = Date.now()): SeedData {
  const rand = seededRandom(42);
  const createdAt = new Date(now - 40 * DAY).toISOString();
  const user: User = {
    id: DEMO_USER_ID,
    name: "Alex Müller",
    degreeProgram: "Wirtschaftsinformatik",
    semester: 3,
    university: "Universität Musterstadt",
    learningGoals: "Alle Prüfungen im Wintersemester mit mindestens 2,0 bestehen.",
    preferredDifficulty: "mixed",
    createdAt,
  };

  const subjects: Subject[] = [];
  const topics: Topic[] = [];
  const sessions: QuizSession[] = [];
  const answers: QuizAnswer[] = [];
  const qById = new Map(CATALOG.map((q) => [q.id, q]));

  for (const s of DEMO_SUBJECTS) {
    subjects.push({ id: s.id, userId: user.id, name: s.name, program: s.program, description: s.description, examDate: isoDateIn(s.examInDays, now), createdAt });
    for (const t of s.topics) topics.push({ id: t.id, subjectId: s.id, name: t.name, description: t.description, createdAt });

    // 1) Sitzungen und (noch unbewertete) Antworten anlegen
    s.sessionsDaysAgo.forEach((daysAgo, sIdx) => {
      const start = now - daysAgo * DAY - Math.round(rand() * 6 + 9) * 3_600_000; // vormittags/nachmittags
      const sessionId = `seed-${s.id}-${sIdx}`;
      const qIds: string[] = [];
      let k = 0;
      for (const t of s.topics) {
        const pool = CATALOG.filter((q) => q.topicId === t.id);
        // Sehr gut beherrschte Themen wurden häufiger geübt (mehr Datenbasis).
        const n = t.target >= 85 ? QUESTIONS_PER_TOPIC + 2 : QUESTIONS_PER_TOPIC;
        for (let j = 0; j < n; j++) {
          const q = pool[(sIdx * n + j) % pool.length];
          qIds.push(q.id);
          answers.push({
            id: `${sessionId}-a${k}`,
            sessionId,
            questionId: q.id,
            topicId: t.id,
            difficulty: q.difficulty,
            given: null,
            credit: 0,
            isCorrect: false,
            gradedBy: q.type === "text" ? "keywords" : "rule",
            createdAt: new Date(start + (k + 1) * 55_000).toISOString(),
          });
          k++;
        }
      }
      sessions.push({
        id: sessionId,
        userId: user.id,
        kind: "quiz",
        subjectId: s.id,
        topicIds: s.topics.map((t) => t.id),
        difficulty: "mixed",
        totalQuestions: qIds.length,
        correctAnswers: 0,
        score: 0,
        durationSec: 0,
        startedAt: new Date(start).toISOString(),
        completedAt: new Date(start + (k + 1) * 55_000).toISOString(),
        knowledgeBefore: {},
        knowledgeAfter: {},
        questionIds: qIds,
      });
    });

    // 2) Bewertungen so wählen, dass die Berechnung den Zielwert ergibt
    for (const t of s.topics) {
      const own = answers.filter((a) => a.topicId === t.id);
      const like = (a: QuizAnswer): AnswerLike => ({ ...a, kind: "quiz" });
      const weights = own.map((a) => answerWeight(like(a), now));
      const E = weights.reduce((x, y) => x + y, 0);
      const { priorScore, priorWeight } = KNOWLEDGE_PARAMS;
      let need = (t.target / 100) * (E + priorWeight) - priorScore * priorWeight;
      // Richtige Antworten zufällig (aber reproduzierbar) über die Sitzungen verteilen.
      // Freitextantworten werden zurückgehalten, um mit Teilpunkten den Zielwert exakt zu treffen.
      const order = own.map((a, i) => ({ a, w: weights[i], r: rand() })).sort((x, y) => x.r - y.r);
      const isText = (o: { a: QuizAnswer }) => qById.get(o.a.questionId)?.type === "text";
      for (const o of order.filter((o) => !isText(o))) {
        if (o.w <= need + 0.02) {
          o.a.credit = 1;
          need -= o.w;
        }
      }
      for (const o of order.filter(isText)) {
        if (need <= 0.005) break;
        const c = Math.min(1, need / o.w);
        o.a.credit = Math.round(c * 100) / 100;
        need -= o.a.credit * o.w;
      }
      for (const a of own) {
        const q = qById.get(a.questionId)!;
        a.given = givenFor(q, a.credit);
        if (q.type === "text") a.isCorrect = a.credit >= 0.6;
        else {
          const g = gradeChoice(q.correct, a.given as number[], q.type);
          a.credit = g.credit;
          a.isCorrect = g.isCorrect;
        }
        if (q.type === "text") a.feedback = a.credit >= 0.99 ? "Vollständig richtig." : a.credit > 0 ? "Teilweise richtig – zentrale Begriffe fehlen." : "Die zentralen Begriffe fehlen.";
      }
    }
  }

  // 3) Kennzahlen der Sitzungen und Vorher/Nachher-Wissensstände berechnen
  sessions.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const allLike: AnswerLike[] = answers.map((a) => ({ ...a, kind: "quiz" }));
  for (const sess of sessions) {
    const own = answers.filter((a) => a.sessionId === sess.id);
    sess.correctAnswers = own.filter((a) => a.isCorrect).length;
    sess.score = Math.round((own.reduce((x, a) => x + a.credit, 0) / own.length) * 100);
    sess.durationSec = Math.round(own.length * (45 + rand() * 30));
    const before = new Date(sess.startedAt).getTime() - 1;
    const after = new Date(sess.completedAt).getTime();
    for (const tid of sess.topicIds) {
      sess.knowledgeBefore[tid] = computeTopicKnowledge(tid, allLike, before).score;
      sess.knowledgeAfter[tid] = computeTopicKnowledge(tid, allLike, after).score;
    }
  }

  return { user, subjects, topics, sessions, answers };
}
