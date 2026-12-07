// Lerncoach und Lernempfehlungen: Kontextaufbau für die KI + regelbasierter Fallback.
import type { Question, QuizAnswer, QuizSession } from "@shared/types";
import { CONFIDENCE_LABEL, STATUS_LABEL, isGap, normalize } from "@shared/knowledge";
import { LIMITS } from "@shared/schemas";
import type { SubjectView, TopicView } from "./analytics";
import { mistakesForTopic } from "./analytics";
import { daysUntil, fmtDate, pct } from "./utils";
import { LESSONS } from "@/data/lessons";
import { CATALOG } from "@/data/catalog";

export interface CoachData {
  userName: string;
  subjects: SubjectView[];
  topics: TopicView[];
  sessions: QuizSession[];
  answers: QuizAnswer[];
  questions: Map<string, Question>;
}

/** Kompakter Textkontext mit den echten Lerndaten (für die KI). */
export function buildContext(d: CoachData): string {
  const lines: string[] = [`Heute: ${fmtDate(new Date().toISOString())}`, `Student: ${d.userName}`];
  if (d.subjects.length === 0) lines.push("Noch keine Fächer angelegt.");
  for (const s of d.subjects) {
    const exam = s.subject.examDate ? `, Prüfung am ${fmtDate(s.subject.examDate)} (in ${daysUntil(s.subject.examDate)} Tagen)` : "";
    lines.push(`\nFach: ${s.subject.name} – Durchschnitt ${pct(s.score)}${exam}`);
    for (const t of s.topics) {
      lines.push(
        `- ${t.topic.name}: ${t.score === null ? "noch nicht getestet" : `${t.score} % (${STATUS_LABEL[t.status]})`}, ${t.totalAttempts} Antworten, davon ${t.correctAttempts} richtig, Aussagekraft: ${CONFIDENCE_LABEL[t.confidence]}`,
      );
      const mistakes = mistakesForTopic(t.topic.id, d.answers, d.questions, 3);
      for (const m of mistakes) lines.push(`   falsch beantwortet: "${m.question.text.slice(0, 160)}"`);
    }
  }
  const recent = [...d.sessions].sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 6);
  if (recent.length) {
    lines.push("\nLetzte Lerneinheiten:");
    const subjectName = new Map(d.subjects.map((s) => [s.subject.id, s.subject.name]));
    for (const r of recent)
      lines.push(`- ${fmtDate(r.completedAt)}: ${subjectName.get(r.subjectId) ?? "?"} (${r.kind === "quiz" ? "Quiz" : r.kind === "practice" ? "Übung" : "Verständnistest"}), ${r.score} %, ${r.totalQuestions} Fragen`);
  }
  return lines.join("\n").slice(0, LIMITS.contextChars);
}

export interface Recommendation {
  topicId: string;
  title: string;
  reason: string;
  priority: "high" | "medium" | "low";
}

/** Regelbasierte, datengestützte Empfehlungen (immer verfügbar). */
export function localRecommendations(d: CoachData, max = 3): Recommendation[] {
  const recs: Recommendation[] = [];
  const scored = d.topics
    .filter((t) => isGap(t.score))
    .map((t) => {
      const exam = t.subject.examDate ? daysUntil(t.subject.examDate) : 999;
      const urgency = exam >= 0 && exam < 60 ? (60 - exam) / 60 : 0;
      return { t, rank: (100 - (t.score ?? 0)) + urgency * 20 };
    })
    .sort((a, b) => b.rank - a.rank);

  for (const { t } of scored.slice(0, max)) {
    const mistakes = mistakesForTopic(t.topic.id, d.answers, d.questions, 2);
    const exam = t.subject.examDate ? daysUntil(t.subject.examDate) : null;
    const mistakeText = mistakes.length ? ` Zuletzt falsch: „${shorten(mistakes[0].question.text, 70)}“.` : "";
    const examText = exam !== null && exam >= 0 ? ` Die Prüfung in ${t.subject.name} ist in ${exam} Tagen.` : "";
    recs.push({
      topicId: t.topic.id,
      priority: t.status === "critical" ? "high" : "medium",
      title: t.status === "critical" ? `Du solltest das Thema ${t.topic.name} gezielt wiederholen.` : `${t.topic.name} festigen`,
      reason: `Dein Wissensstand liegt bei ${t.score} % (${STATUS_LABEL[t.status]}); ${t.correctAttempts} von ${t.totalAttempts} Antworten waren richtig.${mistakeText}${examText}`,
    });
  }
  if (recs.length < max) {
    const untested = d.topics.find((t) => t.score === null);
    if (untested)
      recs.push({ topicId: untested.topic.id, priority: "medium", title: `${untested.topic.name} erstmals testen`, reason: "Zu diesem Thema liegen noch keine Antworten vor – ein erstes Quiz zeigt, wo du stehst." });
  }
  if (recs.length < max) {
    const lowConf = d.topics.find((t) => t.confidence === "low" && !recs.some((r) => r.topicId === t.topic.id));
    if (lowConf)
      recs.push({ topicId: lowConf.topic.id, priority: "low", title: `${lowConf.topic.name}: mehr Daten sammeln`, reason: `Bisher nur ${lowConf.totalAttempts} Antworten – die Einschätzung (${pct(lowConf.score)}) ist noch nicht belastbar.` });
  }
  return recs.slice(0, max);
}

const shorten = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

// ---------------- Lokaler Lerncoach (Fallback ohne KI) ----------------

const ALIASES: Record<string, string[]> = {
  "t-wi-norm": ["normalform", "normalisier", "1nf", "2nf", "3nf", "funktionale abhaengigkeit", "anomalie"],
  "t-wi-db": ["datenbank", "sql", "primaerschluessel", "fremdschluessel", "relation"],
  "t-wi-bpm": ["prozess", "epk", "bpmn", "geschaeftsprozess"],
  "t-wi-is": ["erp", "crm", "informationssystem", "data warehouse"],
  "t-wi-grundlagen": ["grundlagen der wirtschaftsinformatik", "soziotechnisch"],
  "t-rw-bilanz": ["bilanz", "aktiva", "passiva"],
  "t-rw-guv": ["guv", "gewinn und verlust", "aufwand", "ertrag"],
  "t-rw-kosten": ["kostenrechnung", "gemeinkosten", "bab", "kostenstelle"],
  "t-rw-db": ["deckungsbeitrag", "break even", "breakeven"],
  "t-st-deskr": ["deskriptiv", "haeufigkeit", "skalenniveau"],
  "t-st-mittel": ["mittelwert", "median"],
  "t-st-varianz": ["varianz", "standardabweichung", "streuung"],
  "t-st-wahr": ["wahrscheinlichkeit", "bayes", "bedingte"],
};

function findTopic(text: string, topics: TopicView[]): TopicView | undefined {
  const n = normalize(text);
  return (
    topics.find((t) => n.includes(normalize(t.topic.name))) ??
    topics.find((t) => (ALIASES[t.topic.id] ?? []).some((a) => n.includes(a))) ??
    topics.find((t) => normalize(t.topic.name).split(" ").some((w) => w.length > 5 && n.includes(w)))
  );
}

export function localCoachReply(message: string, d: CoachData): { reply: string; nextSteps: string[] } {
  const n = normalize(message);
  const topic = findTopic(message, d.topics);
  const gaps = [...d.topics].filter((t) => isGap(t.score)).sort((a, b) => (a.score ?? 0) - (b.score ?? 0));

  if (d.topics.length === 0) {
    return { reply: "Du hast noch keine Fächer und Themen angelegt. Ohne Daten kann ich dir noch keine persönliche Empfehlung geben.", nextSteps: ["Lege unter „Meine Fächer“ ein Fach mit Themen an.", "Starte danach ein erstes Quiz."] };
  }

  // 1) Übungsaufgabe
  if (/(uebungsaufgabe|aufgabe|uebungsfrage|teste mich|quizfrage)/.test(n)) {
    const t = topic ?? gaps[0] ?? d.topics[0];
    const pool = CATALOG.filter((q) => q.topicId === t.topic.id && q.type !== "text");
    if (pool.length === 0) return { reply: `Für „${t.topic.name}“ habe ich im Demo-Modus keine vorbereiteten Aufgaben. Mit aktivierter KI kann ich neue erstellen.`, nextSteps: [] };
    const q = pool[Math.floor(Math.random() * pool.length)];
    const opts = q.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join("\n");
    const sol = q.correct.map((i) => String.fromCharCode(65 + i)).join(", ");
    return {
      reply: `Hier ist eine Übungsaufgabe zu „${t.topic.name}“:\n\n${q.text}\n${opts}\n\nLösung (erst selbst überlegen!): ${sol}\nBegründung: ${q.explanation}`,
      nextSteps: [`Für eine bewertete Übung mit Erklärung nutze „Gezielt üben“ bei ${t.topic.name}.`],
    };
  }

  // 2) Erklärung
  if (/(erklaer|was ist|was sind|wie funktioniert|was bedeutet|definition)/.test(n)) {
    const t = topic;
    if (!t) return { reply: "Welches Thema soll ich erklären? Nenne mir z. B. „Erkläre mir die zweite Normalform“.", nextSteps: [] };
    const lesson = LESSONS[t.topic.id];
    if (!lesson) return { reply: `Für „${t.topic.name}“ sind im Demo-Modus keine Lerninhalte hinterlegt. Aktiviere die KI für individuelle Erklärungen.`, nextSteps: [] };
    let focus = "";
    if (t.topic.id === "t-wi-norm") {
      if (/(2nf|zweite)/.test(n)) focus = "Zur 2. Normalform: Eine Relation ist in 2NF, wenn sie in 1NF ist und jedes Nichtschlüsselattribut vom GESAMTEN Primärschlüssel abhängt. Verletzt wird sie nur bei zusammengesetzten Schlüsseln, z. B. Prüfung(MatrNr, KursNr, Note, KursName): KursName hängt nur von KursNr ab. Lösung: Kurs(KursNr, KursName) auslagern.\n\n";
      else if (/(3nf|dritte)/.test(n)) focus = "Zur 3. Normalform: Eine Relation ist in 3NF, wenn sie in 2NF ist und kein Nichtschlüsselattribut transitiv vom Schlüssel abhängt. Beispiel: Mitarbeiter(PersNr, Name, AbtNr, AbtName) – AbtName hängt über AbtNr ab. Lösung: Abteilung(AbtNr, AbtName) auslagern.\n\n";
      else if (/(1nf|erste)/.test(n)) focus = "Zur 1. Normalform: Alle Attributwerte müssen atomar sein – keine Listen wie „Lesen, Tennis“ in einem Feld.\n\n";
    }
    const status = t.score === null ? "Du hast dieses Thema noch nicht getestet." : `Dein aktueller Wissensstand: ${t.score} % (${STATUS_LABEL[t.status]}).`;
    return {
      reply: `${focus}${focus ? "" : lesson.basics.split("\n\n")[0] + "\n\n"}Kernpunkte:\n${lesson.keyPoints.map((k) => `• ${k}`).join("\n")}\n\n${status}`,
      nextSteps: isGap(t.score) ? [`„Gezielt üben“ für ${t.topic.name} starten`] : [`Ein kurzes Quiz zu ${t.topic.name} zur Bestätigung`],
    };
  }

  // 3) Warum Probleme?
  if (/(warum|wieso|probleme|schwierigkeit|fehler)/.test(n)) {
    const t = topic ?? gaps[0];
    if (!t) return { reply: "Aktuell sehe ich keine Wissenslücken in deinen Daten – gut gemacht!", nextSteps: [] };
    if (t.totalAttempts === 0) return { reply: `Zu „${t.topic.name}“ liegen noch keine Antworten vor. Ich kann daher noch nicht sagen, wo deine Schwierigkeiten liegen.`, nextSteps: [`Ein erstes Quiz zu ${t.topic.name} starten`] };
    const mistakes = mistakesForTopic(t.topic.id, d.answers, d.questions, 3);
    const conf = t.confidence === "low" ? " Achtung: Die Datenbasis ist noch klein, die Einschätzung ist vorläufig." : "";
    const ml = mistakes.length
      ? `\n\nFalsch beantwortet hast du u. a.:\n${mistakes.map((m) => `• „${shorten(m.question.text, 90)}“${m.question.commonMistakes !== "—" ? `\n  → typischer Fehler: ${m.question.commonMistakes}` : ""}`).join("\n")}`
      : "";
    const steps =
      t.topic.id === "t-wi-norm"
        ? ["Funktionale Abhängigkeiten wiederholen (Grundlage aller Normalformen)", "Unterschied partielle vs. transitive Abhängigkeit klären", "Danach „Gezielt üben“ mit 5 Übungsfragen"]
        : [`Grundlagen zu ${t.topic.name} wiederholen`, "„Gezielt üben“ starten", "Mit einem Verständnistest den Fortschritt prüfen"];
    return {
      reply: `In „${t.topic.name}“ liegst du bei ${t.score} % – ${t.correctAttempts} von ${t.totalAttempts} Antworten waren richtig.${conf}${ml}\n\nDas Muster deutet darauf hin, dass die zugrunde liegenden Begriffe noch nicht sicher sitzen.`,
      nextSteps: steps,
    };
  }

  // 4) Prüfungsvorbereitung
  if (/(pruefung|klausur|wiederholen|vor der)/.test(n)) {
    const withExam = d.subjects.filter((s) => s.subject.examDate).sort((a, b) => a.subject.examDate!.localeCompare(b.subject.examDate!));
    if (withExam.length === 0) return { reply: "Du hast noch keine Prüfungstermine hinterlegt. Trage sie bei deinen Fächern ein, dann priorisiere ich nach Dringlichkeit.", nextSteps: [] };
    const parts = withExam.map((s) => {
      const weak = s.topics.filter((t) => isGap(t.score)).sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
      const list = weak.length ? weak.map((t) => `${t.topic.name} (${t.score} %)`).join(", ") : "keine Lücken – nur kurz auffrischen";
      return `• ${s.subject.name} – Prüfung in ${daysUntil(s.subject.examDate!)} Tagen: ${list}`;
    });
    return { reply: `Nach Prüfungstermin sortiert solltest du vor allem diese Themen wiederholen:\n${parts.join("\n")}`, nextSteps: gaps.slice(0, 3).map((t) => `${t.topic.name} gezielt üben`) };
  }

  // 5) Was als Nächstes? (Standard)
  if (gaps.length === 0) return { reply: "Alle getesteten Themen liegen bei mindestens 65 %. Halte dein Wissen mit gemischten Quizzen frisch.", nextSteps: ["Gemischtes Quiz über alle Themen eines Fachs"] };
  const first = gaps[0];
  return {
    reply: `Ich empfehle dir als Nächstes „${first.topic.name}“ (${first.subject.name}). Mit ${first.score} % ist das aktuell deine größte Wissenslücke.${gaps[1] ? ` Danach: ${gaps.slice(1, 3).map((g) => `${g.topic.name} (${g.score} %)`).join(" und ")}.` : ""}`,
    nextSteps: [`„Gezielt üben“ für ${first.topic.name}`, "Danach Verständnistest zur Kontrolle", "Fortschritt im Dashboard prüfen"],
  };
}
