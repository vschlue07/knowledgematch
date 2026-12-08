// Lokaler Fragengenerator für hochgeladene Unterlagen (Fallback ohne KI).
// Arbeitet rein regelbasiert und nur mit Sätzen, die wörtlich im Dokument stehen:
// Lückentexte, Wahr/Falsch-Aussagen, Mehrfachauswahl und Definitionsfragen.
import type { Difficulty, DifficultySetting, Question, QuestionType, StudyDocument } from "@shared/types";
import { shuffle, uid } from "./utils";
import { endsMidSentence, isCompleteStatement, isStructuralLine, sectionHeading } from "./textQuality";

const STOPWORDS = new Set(
  `aber alle allem allen aller alles also auch auf aus bei beim bereits bis bzw dabei dadurch daher damit dann darauf darf
  das dass davon dazu dem den denen der deren des deshalb die dies diese diesem diesen dieser dieses doch dort durch ein
  eine einem einen einer eines einige etwa etwas für gegen gibt hat hatte haben hier ihre ihren immer ist jede jedem jeden
  jeder jedes jedoch kann kein keine können man mehr mit muss müssen nach nicht noch nur ob oder ohne sehr sein seine sich
  sie sind so sowie über um und uns unter viel vom von vor war waren was weil welche welcher wenn werden wie wird wir wo
  zu zum zur zwischen beispiel bspw folgende folgenden allgemein grundsätzlich jeweils meist wichtig wichtige wichtigen
  ziel ziele vorlesung kapitel folie seite abbildung tabelle quelle übung aufgabe einleitung überblick inhalt zusammenfassung
  definition beispiele hinweis literatur`
    .split(/\s+/)
    .filter(Boolean),
);

interface Sentence {
  text: string;
  label: string;
  terms: string[];
}

interface Candidate {
  type: QuestionType;
  difficulty: Difficulty;
  sentenceKey: string;
  label: string;
  build: () => Omit<Question, "id" | "topicId" | "createdAt" | "source" | "documentId" | "sourceRef">;
}

const WORD = /[\p{L}][\p{L}\p{N}-]*[\p{L}\p{N}]|[\p{L}]{2,}/gu;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const termRe = (t: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(t)}(?![\\p{L}\\p{N}])`, "gu");
const isAcronym = (w: string) => /^[\p{Lu}]{2,6}s?$/u.test(w);

/** Abkürzungen, nach deren Punkt kein Satz endet („z. B. Kunden“, „ca. 20 %“, „Prof. Meier“). */
const ABBREVIATIONS = new Set(
  `z b d h u a o ä i d r s v g bzw ca usw etc vgl ggf evtl inkl exkl bspw sog max min nr abb kap tab prof dr dipl mio mrd
  jh ff f ggü insb einschl zzgl abs art st str gem lt bzgl allg hrsg aufl bd ebd`
    .split(/\s+/)
    .filter(Boolean),
);

function splitLine(line: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (const m of line.matchAll(/([.!?])\s+(?=[\p{Lu}„"])/gu)) {
    const end = m.index! + 1;
    if (m[1] === ".") {
      const before = line.slice(start, m.index).match(/([\p{L}\p{N}]+)$/u)?.[1] ?? "";
      // Abkürzung, Einzelbuchstabe oder Ordinalzahl („die 1. Normalform“) → kein Satzende
      if (ABBREVIATIONS.has(before.toLowerCase()) || /^\p{L}$/u.test(before) || /^\d+$/.test(before)) continue;
    }
    out.push(line.slice(start, end));
    start = end;
  }
  out.push(line.slice(start));
  return out;
}

export function splitSentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap(splitLine)
    .map((s) => s.replace(/^(?:[•\-–*▪●◦·➢►→✓]|\d{1,2}[.)](?=\s)|[a-z][)](?=\s))\s*/u, "").trim())
    .filter(Boolean);
}

/** Fachbegriffe: Akronyme und (zusammengesetzte) Substantive, gewichtet nach Häufigkeit und Länge. */
export function extractKeyTerms(texts: string[], max = 60): string[] {
  const freq = new Map<string, number>();
  const inner = new Set<string>(); // Wörter, die mindestens einmal nicht am Satzanfang stehen
  for (const t of texts) {
    const seen = new Set<string>();
    const words = t.match(WORD) ?? [];
    for (let i = 0; i < words.length; i++) {
      let w = words[i];
      // Genitiv nach Artikel ("eines Unternehmens", "des Prozesses") auf die Grundform zurückführen
      if (i > 0 && /^(des|eines|dieses|jedes)$/i.test(words[i - 1]) && w.endsWith("s") && !isAcronym(w)) {
        w = w.endsWith("sses") ? w.slice(0, -2) : w.slice(0, -1);
      }
      if (i > 0) inner.add(w);
      if (seen.has(w)) continue;
      seen.add(w);
      const capital = /^[\p{Lu}]/u.test(w);
      if (!capital || STOPWORDS.has(w.toLowerCase())) continue;
      if (!isAcronym(w) && w.length < 5) continue;
      freq.set(w, (freq.get(w) ?? 0) + 1);
    }
  }
  // Nur am Satzanfang großgeschrieben (z. B. "Redundante …") → vermutlich kein Substantiv
  for (const w of [...freq.keys()]) if (!inner.has(w) && !isAcronym(w)) freq.delete(w);
  // Genitivformen ("Unternehmens") der Grundform zuschlagen, sofern diese vorkommt.
  for (const [w, n] of [...freq.entries()]) {
    const base = w.endsWith("es") && freq.has(w.slice(0, -2)) ? w.slice(0, -2) : w.endsWith("s") && freq.has(w.slice(0, -1)) ? w.slice(0, -1) : null;
    if (base && !isAcronym(w)) {
      freq.set(base, (freq.get(base) ?? 0) + n);
      freq.delete(w);
    }
  }
  return [...freq.entries()]
    .filter(([w, n]) => n >= 2 || w.length >= 10 || isAcronym(w))
    .sort((a, b) => b[1] * Math.log(b[0].length + 2) - a[1] * Math.log(a[0].length + 2))
    .slice(0, max)
    .map(([w]) => w);
}

function wordCount(s: string) {
  return (s.match(WORD) ?? []).length;
}

/** Lockerer Filter für Definitionszeilen („Stammdaten: langfristig gültige Daten …“) – nur für Freitextfragen. */
function definitionCandidate(s: string, title?: string) {
  const t = s.trim();
  if (title && t.toLowerCase() === title.toLowerCase()) return false;
  if (isStructuralLine(t) || endsMidSentence(t) || /\?/.test(t) || /https?:\/\//.test(t)) return false;
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  return wordCount(t) >= 5 && wordCount(t) <= 45 && letters / t.length > 0.6;
}

function asSentence(s: string) {
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

/** Ähnliche Ablenker: gleiche Art (Akronym/Wort), ähnliche Länge, nicht im Satz enthalten, kein Teilwort. */
function distractors(term: string, sentence: string, terms: string[], n: number): string[] {
  const lower = term.toLowerCase();
  const candidates = terms.filter((t) => {
    const l = t.toLowerCase();
    return t !== term && !l.includes(lower) && !lower.includes(l) && !termRe(t).test(sentence) && isAcronym(t) === isAcronym(term);
  });
  // Gleiche Wortendung ≈ gleiche grammatische Form (Singular/Plural) → Ablenker fällt nicht sofort auf.
  const ending = (w: string, k: number) => w.slice(-k).toLowerCase();
  const score = (c: string) =>
    Math.abs(c.length - term.length) * 0.5 -
    (ending(c, 2) === ending(term, 2) ? 4 : ending(c, 1) === ending(term, 1) ? 2 : 0) +
    Math.random() * 3;
  const scored = candidates.map((c) => [c, score(c)] as const).sort((a, b) => a[1] - b[1]);
  return scored.slice(0, n).map(([c]) => c);
}

function quoteFor(s: Sentence) {
  return `„${asSentence(s.text)}“ (${s.label})`;
}

const DEFINITION_PATTERNS: RegExp[] = [
  /^(?:(?:Der|Die|Das|Ein|Eine|Unter dem Begriff|Als)\s+)?(?<term>[\p{Lu}][\p{L}\p{N}-]+(?:\s\([\p{Lu}\p{N}-]{2,8}\))?)\s+(?:ist|sind|bezeichnet|bezeichnen|beschreibt|beschreiben|bedeutet|umfasst|meint)\s+(?<rest>.+)$/u,
  /^Unter\s+(?:einer?|einem|dem|der|den)?\s*(?<term>[\p{Lu}][\p{L}\p{N}-]+(?:\s[\p{Lu}][\p{L}\p{N}-]+)?)\s+versteht man\s+(?<rest>.+)$/u,
  /^(?<term>[\p{Lu}][\p{L}\p{N}-]+(?:\s[\p{L}\p{N}-]+){0,2})\s*[:–—]\s+(?<rest>.+)$/u,
];

/** Allgemeine Wörter, die zwar wie ein Begriff am Satzanfang stehen, aber keinen Fachbegriff definieren. */
const GENERIC_HEADS = new Set(
  `ursachen ursache gründe grund folgen folge vorteile vorteil nachteile nachteil merkmale merkmal aufgaben aufgabe beispiele
  probleme problem ergebnis ergebnisse voraussetzungen voraussetzung ansatz idee hintergrund herausforderungen`
    .split(/\s+/)
    .filter(Boolean),
);

function definitionOf(s: Sentence, keyTerms: Set<string>): { term: string; rest: string } | null {
  for (const re of DEFINITION_PATTERNS) {
    const m = re.exec(s.text);
    if (!m?.groups) continue;
    const term = m.groups.term.trim();
    const head = term.split(/\s/)[0];
    if (STOPWORDS.has(head.toLowerCase()) || GENERIC_HEADS.has(head.toLowerCase())) continue;
    // Außer bei „Unter X versteht man …“ nur echte Fachbegriffe akzeptieren (sonst z. B. „Ursachen sind …“, „Ziel: …“)
    // Lange Komposita und Bindestrich-Begriffe („Sicherheitsbestand“, „Just-in-Time“) gelten ebenfalls als Fachbegriff.
    const technical = keyTerms.has(head) || keyTerms.has(term) || head.length >= 10 || /\p{L}-\p{L}/u.test(head);
    if (re !== DEFINITION_PATTERNS[1] && !technical) continue;
    if (wordCount(m.groups.rest) < 4) continue;
    return { term, rest: m.groups.rest };
  }
  return null;
}

function keywordGroups(text: string, exclude: string, keyTerms: Set<string>): string[][] {
  const words = (text.match(WORD) ?? []).filter((w) => !STOPWORDS.has(w.toLowerCase()) && !exclude.toLowerCase().includes(w.toLowerCase()));
  const ranked = [...new Set(words)].sort((a, b) => Number(keyTerms.has(b)) - Number(keyTerms.has(a)) || b.length - a.length);
  return ranked.filter((w) => w.length >= 5 || keyTerms.has(w)).slice(0, 4).map((w) => [w.toLowerCase()]);
}

/** Zeilen eines Dokuments mit Fundstelle und Überschrift (Überschrift selbst ist nicht enthalten). */
export function documentLines(doc: Pick<StudyDocument, "sections">) {
  return doc.sections.flatMap((sec) => {
    const { title, body } = sectionHeading(sec);
    return splitSentences(body).map((t) => ({ text: t, label: sec.label, title }));
  });
}

/** Definitionen („X ist …“, „Unter X versteht man …“, „X: …“) für Lernzettel und Freitextfragen. */
export function extractDefinitions(doc: Pick<StudyDocument, "sections">, max = 15): { term: string; definition: string; sourceRef: string }[] {
  const lines = documentLines(doc);
  const keyTerms = new Set(extractKeyTerms(lines.map((l) => l.text)));
  const seen = new Set<string>();
  const out: { term: string; definition: string; sourceRef: string }[] = [];
  for (const l of lines) {
    if (!definitionCandidate(l.text, l.title)) continue;
    const def = definitionOf({ ...l, terms: [] }, keyTerms);
    if (!def || seen.has(def.term.toLowerCase())) continue;
    seen.add(def.term.toLowerCase());
    out.push({ term: def.term, definition: asSentence(l.text), sourceRef: l.label });
    if (out.length >= max) break;
  }
  return out;
}

export interface DocQuestionOptions {
  count: number;
  difficulty: DifficultySetting;
  /** Bereits vorhandene Fragetexte (werden nicht erneut erzeugt). */
  existingTexts?: Set<string>;
}

export function generateDocumentQuestions(doc: StudyDocument, o: DocQuestionOptions): Question[] {
  // Überschriften (Folientitel, Kapitel) werden vom Inhalt getrennt und nie als Aussage abgefragt.
  const allSentences = documentLines(doc);
  const keyTermList = extractKeyTerms(allSentences.map((s) => s.text));
  const keyTerms = new Set(keyTermList);
  const withTerms = (s: { text: string; label: string }) => ({ ...s, terms: keyTermList.filter((t) => termRe(t).test(s.text)) });
  // Nur vollständige, eigenständige Aussagen für Lückentext, Wahr/Falsch und Mehrfachauswahl.
  const sentences: Sentence[] = allSentences
    .filter((s) => isCompleteStatement(s.text, s.title))
    .map(withTerms)
    .filter((s) => s.terms.length > 0);
  const definitionLines: Sentence[] = allSentences.filter((s) => definitionCandidate(s.text, s.title)).map(withTerms);

  const candidates: Candidate[] = [];
  const termFreq = new Map(keyTermList.map((t) => [t, sentences.filter((s) => s.terms.includes(t)).length]));

  // 1) Definitionsfragen (Freitext) – auch aus Stichpunkten der Form „Begriff: Erklärung“
  for (const s of definitionLines) {
    const key = s.text;
    const def = definitionOf(s, keyTerms);
    if (def) {
      const groups = keywordGroups(def.rest, def.term, keyTerms);
      if (groups.length >= 2) {
        candidates.push({
          type: "text", difficulty: "hard", sentenceKey: key, label: s.label,
          build: () => ({
            type: "text", difficulty: "hard",
            text: `Erkläre in eigenen Worten: Was versteht man unter „${def.term}“?`,
            options: [], correct: [],
            sampleAnswer: asSentence(s.text),
            keywords: groups,
            explanation: `In deinen Unterlagen heißt es: ${quoteFor(s)}`,
            commonMistakes: "Häufig wird nur der Begriff umschrieben, ohne die zentralen Merkmale aus der Definition zu nennen.",
          }),
        });
      }
    }
  }

  for (const s of sentences) {
    const key = s.text;
    // 2) Lückentext (Single Choice) – für jeden Fachbegriff im Satz mit genügend Ablenkern
    for (const term of s.terms.slice(0, 2)) {
      const wrong = distractors(term, s.text, keyTermList, 3);
      if (wrong.length < 3) continue;
      const cloze = s.text.replace(termRe(term), "_____");
      if (wordCount(cloze.replace(/_____/g, "")) < 5) continue;
      const easy = (termFreq.get(term) ?? 0) >= 3;
      candidates.push({
        type: "single", difficulty: easy ? "easy" : "medium", sentenceKey: key, label: s.label,
        build: () => {
          const options = shuffle([term, ...wrong]);
          return {
            type: "single", difficulty: easy ? "easy" : "medium",
            text: `Welcher Begriff gehört in die Lücke?\n„${asSentence(cloze)}“`,
            options, correct: [options.indexOf(term)],
            explanation: `Richtig ist „${term}“. In deinen Unterlagen: ${quoteFor(s)}`,
            commonMistakes: `Verwechslung mit verwandten Begriffen aus den Unterlagen, z. B. „${wrong[0]}“.`,
          };
        },
      });
    }

    // 3) Wahr/Falsch – Originalaussage oder Aussage mit vertauschtem Fachbegriff
    const term = s.terms[0];
    const swap = distractors(term, s.text, keyTermList, 1)[0];
    candidates.push({
      type: "truefalse", difficulty: "medium", sentenceKey: key, label: s.label,
      build: () => {
        const makeFalse = Boolean(swap) && Math.random() < 0.55;
        const statement = makeFalse ? s.text.replace(termRe(term), swap) : s.text;
        return {
          type: "truefalse", difficulty: "medium",
          text: `Stimmt diese Aussage laut deinen Unterlagen?\n„${asSentence(statement)}“`,
          options: ["Wahr", "Falsch"], correct: [makeFalse ? 1 : 0],
          explanation: makeFalse
            ? `Falsch – gemeint ist „${term}“, nicht „${swap}“. Original: ${quoteFor(s)}`
            : `Wahr – so steht es in deinen Unterlagen (${s.label}).`,
          commonMistakes: "Aussagen mit ähnlich klingenden Fachbegriffen werden leicht verwechselt – achte auf den genauen Begriff.",
        };
      },
    });
  }

  // 4) Mehrfachauswahl – zwei wahre und zwei verfälschte Aussagen aus verschiedenen Sätzen
  const short = sentences.filter((s) => wordCount(s.text) <= 26);
  for (let i = 0; i + 3 < short.length; i += 4) {
    const group = short.slice(i, i + 4);
    candidates.push({
      type: "multiple", difficulty: "hard", sentenceKey: `multi-${i}`, label: group[0].label,
      build: () => {
        const opts = group.map((s, j) => {
          const t = s.terms[0];
          const swap = j >= 2 ? distractors(t, s.text, keyTermList, 1)[0] : undefined;
          return { text: asSentence(swap ? s.text.replace(termRe(t), swap) : s.text), ok: !swap, s, t, swap };
        });
        const mixed = shuffle(opts);
        const falsified = mixed.filter((x) => !x.ok);
        return {
          type: "multiple", difficulty: "hard",
          text: "Welche Aussagen stimmen laut deinen Unterlagen? (mehrere Antworten möglich)",
          options: mixed.map((x) => x.text),
          correct: mixed.map((x, j) => (x.ok ? j : -1)).filter((j) => j >= 0),
          explanation: falsified.length
            ? `Verfälscht: ${falsified.map((x) => `„${x.swap}“ statt „${x.t}“ (${x.s.label})`).join("; ")}.`
            : "Alle Aussagen stammen wörtlich aus deinen Unterlagen.",
          commonMistakes: "Bei Mehrfachauswahl jede Aussage einzeln prüfen – ein einzelner vertauschter Begriff macht die Aussage falsch.",
        };
      },
    });
  }

  // Etwas Puffer auswählen, da bereits vorhandene Fragen anschließend aussortiert werden.
  const buffer = o.existingTexts?.size ? Math.ceil(o.count * 0.6) : 0;
  return selectCandidates(candidates, { ...o, count: o.count + buffer })
    .map((c) => {
      const q = c.build();
      return { ...q, id: uid("doc-q"), topicId: doc.topicId, source: "document" as const, documentId: doc.id, sourceRef: c.label, createdAt: new Date().toISOString() };
    })
    .filter((q) => !o.existingTexts?.has(q.text))
    .slice(0, o.count);
}

const MIX: Record<QuestionType, number> = { single: 0.35, truefalse: 0.25, multiple: 0.2, text: 0.2 };

/** Auswahl: Fragetyp-Mix, Schwierigkeit, Verteilung über das Dokument, jeder Satz höchstens einmal. */
function selectCandidates(all: Candidate[], o: DocQuestionOptions): Candidate[] {
  const fits = (c: Candidate) => o.difficulty === "mixed" || c.difficulty === o.difficulty;
  const pool = shuffle(all);
  const ordered = [...pool.filter(fits), ...pool.filter((c) => !fits(c))];
  const usedSentences = new Set<string>();
  const usedLabels = new Map<string, number>();
  const perType: Record<QuestionType, number> = { single: 0, truefalse: 0, multiple: 0, text: 0 };
  const picked: Candidate[] = [];

  for (let pass = 0; pass < 3 && picked.length < o.count; pass++) {
    // Sortierung pro Durchgang: wenig genutzte Abschnitte zuerst (Streuung über alle Folien/Seiten)
    const list = ordered
      .filter((c) => !picked.includes(c) && !usedSentences.has(c.sentenceKey))
      .sort((a, b) => Number(!fits(a)) - Number(!fits(b)) || (usedLabels.get(a.label) ?? 0) - (usedLabels.get(b.label) ?? 0));
    for (const c of list) {
      if (picked.length >= o.count) break;
      if (usedSentences.has(c.sentenceKey)) continue;
      const cap = pass === 2 ? Infinity : Math.ceil(o.count * MIX[c.type] + (pass === 1 ? 2 : 0));
      if (perType[c.type] >= cap) continue;
      picked.push(c);
      perType[c.type]++;
      usedSentences.add(c.sentenceKey);
      usedLabels.set(c.label, (usedLabels.get(c.label) ?? 0) + 1);
    }
  }
  return shuffle(picked);
}
