// Erkennt, ob eine Zeile aus Vorlesungsunterlagen eine vollständige Aussage ist –
// im Gegensatz zu Überschriften, Stichpunkt-Fragmenten oder abgebrochenen Sätzen.
// Rein regelbasiert (deutsche Sprache), damit Quizfragen und Lernzettel ohne KI sauber bleiben.

const WORD = /[\p{L}][\p{L}\p{N}-]*[\p{L}\p{N}]|[\p{L}]{2,}/gu;

export function words(s: string): string[] {
  return s.match(WORD) ?? [];
}

/** Hilfs- und Modalverben sowie häufige Vollverben, deren Form nicht auf -t endet. */
const FINITE = new Set(
  `ist sind war waren wird werden wurde wurden hat haben hatte hatten kann können konnte konnten muss müssen musste mussten
  soll sollen sollte sollten darf dürfen durfte will wollen wollte mag möchte möchten gibt gab gilt gelten galt bleibt bleiben
  blieb steht stehen stand liegt liegen lag lässt lassen ließ sei seien wäre wären würde würden heißt heißen hieß kommt kommen
  kam nimmt nehmen nahm geht gehen ging sieht sehen sah hilft helfen half fällt fallen fiel enthält enthalten trägt tragen
  bezieht beziehen erfolgt erfolgen entsteht entstehen gehört gehören`
    .split(/\s+/)
    .filter(Boolean),
);

/** Artikel, Pronomen-Begleiter und Präpositionen: Ein Wort direkt danach ist kein finites Verb. */
const DETERMINERS = new Set(
  `der die das den dem des ein eine einen einem einer eines kein keine keinen keinem keiner dieser diese dieses diesem diesen
  jeder jede jedes jedem jeden alle aller allen allem viele vielen mehrere einige wenige beide beiden sein seine seinen ihr
  ihre ihren unser unsere für mit von zu zur zum bei beim aus auf in im an am um über unter vor nach durch gegen ohne zwischen
  sowie und oder bzw sehr besonders hohe hoher hohen neue neuen`
    .split(/\s+/)
    .filter(Boolean),
);

/** Häufige Wörter auf -t, die keine Verben sind. */
const NOT_VERB_T = new Set(
  `nicht nichts jetzt erst zuerst zuletzt selbst sonst gesamt insgesamt direkt konkret exakt korrekt perfekt abstrakt kompakt
  explizit implizit robust leicht schlecht recht echt gut breit weit spät bekannt zunächst meist zumeist höchst unbedingt
  bereit fast mindest längst stets seit bist`
    .split(/\s+/)
    .filter(Boolean),
);

const PRONOUNS = new Set(["sie", "wir", "er", "es", "man", "ich", "ihr", "du"]);
const CONNECTOR_START = /^(und|oder|aber|sondern|sowie|bzw\.?|also|sodass|wobei|z\.\s?b\.|d\.\s?h\.|u\.\s?a\.|etc\.?|usw\.?|bspw\.?|vgl\.?)\s/i;
const QUESTION_START = /^(warum|wieso|weshalb|wie|was|welche[rsmn]?|wann|wo|wer|wozu|woran|wodurch|womit|weswegen)\b/i;
const STRUCTURAL = /^(agenda|inhalt|inhaltsverzeichnis|gliederung|lernziele?|literatur|quellen?|fragen|zusammenfassung|übung|übungsaufgabe|aufgabe|kapitel|folie|vorlesung|einleitung|überblick|motivation|ausblick|fazit|vielen dank|danke|kontakt|organisatorisches|termine?)\b/i;

/** Enthält die Zeile (heuristisch) ein finites Verb? Stichpunkte wie „Hohe Kosten für die Einführung“ haben keins. */
export function hasFiniteVerb(s: string): boolean {
  const w = words(s);
  for (let i = 0; i < w.length; i++) {
    const word = w[i];
    const lower = word.toLowerCase();
    if (FINITE.has(lower) && (i > 0 || /^[\p{Ll}]/u.test(word) || w.length > 3)) {
      // „Ist“ am Satzanfang wäre eine Frage – Fragen werden separat ausgeschlossen.
      return true;
    }
    if (i === 0 || !/^[\p{Ll}]/u.test(word) || word.length < 4) continue;
    const prev = w[i - 1].toLowerCase();
    if (DETERMINERS.has(prev)) continue;
    // 3. Person Singular / Partizip im Prädikat: „integriert“, „beschreibt“, „umfasst“
    // Adjektive wie „relevant“, „effizient“ ausnehmen – außer direkt nach einem Substantiv („Die Abteilung plant …“).
    const afterNoun = /^[\p{Lu}]/u.test(w[i - 1]) || PRONOUNS.has(prev);
    if (/t$/.test(lower) && !NOT_VERB_T.has(lower) && (afterNoun || !/(ant|ent)$/.test(lower))) return true;
    // Plural nach Substantiv oder Pronomen: „Unternehmen nutzen …“, „sie verwenden …“
    if (/en$/.test(lower) && (/^[\p{Lu}]/u.test(w[i - 1]) || PRONOUNS.has(prev))) return true;
  }
  return false;
}

function balanced(s: string): boolean {
  const count = (re: RegExp) => (s.match(re) ?? []).length;
  if (count(/\(/g) !== count(/\)/g)) return false;
  if (count(/„/g) !== count(/[“”]/g) && count(/"/g) % 2 !== 0) return false;
  return true;
}

/** Sieht wie eine Überschrift aus: kurz, ohne Satzzeichen am Ende, kein Aufzählungspunkt. */
export function looksLikeHeading(line: string): boolean {
  const t = line.trim();
  if (!t || /^[•\-–*▪●◦·]/.test(t)) return false;
  if (/[.!;,]$/.test(t)) return false;
  const n = words(t).length;
  if (n === 0 || n > 10 || t.length > 90) return false;
  if (STRUCTURAL.test(t) || QUESTION_START.test(t) || /:$/.test(t)) return true;
  return !hasFiniteVerb(t) || n <= 6;
}

/** Strukturelle Zeilen wie „Agenda“, „Lernziele“, „Literatur“, Seitenzahlen, Quellenangaben. */
export function isStructuralLine(line: string): boolean {
  const t = line.trim();
  return STRUCTURAL.test(t) || /^(seite|folie|page|slide)\s*\d+/i.test(t) || /^©|^quelle:|^source:/i.test(t) || /^\d+(\s*\/\s*\d+)?$/.test(t);
}

/**
 * Endet mitten im Satz: Satzzeichen, Auslassung oder ein Wort, nach dem zwingend etwas folgen muss („…, wenn“).
 * Abtrennbare Verbpräfixe wie „an“, „auf“, „zu“ („stößt die Auslieferung an“) zählen bewusst nicht dazu.
 */
const DANGLING_END =
  /(\.\.\.|…|[,;:–\-/(&+])$|\s(wenn|weil|dass|ob|als|und|oder|sowie|sodass|damit|indem|wobei|sondern|bzw|der|die|das|den|dem|des|eine|einen|einem|einer|zur|zum|für|von|in|im|gegen|ohne|zwischen)$/i;

export function endsMidSentence(s: string): boolean {
  return DANGLING_END.test(s.trim());
}

export interface StatementCheck {
  ok: boolean;
  reason?: string;
}

/**
 * Prüft, ob eine Zeile als eigenständige Aussage für Quizfragen taugt.
 * Ausgeschlossen werden Überschriften, Fragmente ohne Verb, abgebrochene Sätze, Fragen und Strukturzeilen.
 */
export function checkStatement(s: string, sectionTitle?: string): StatementCheck {
  const t = s.trim();
  const n = words(t).length;
  if (n < 6) return { ok: false, reason: "zu kurz" };
  if (n > 40) return { ok: false, reason: "zu lang" };
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  if (letters / t.length < 0.6) return { ok: false, reason: "zu viele Zeichen/Zahlen" };
  if (sectionTitle && t.replace(/[.!]$/, "").toLowerCase() === sectionTitle.trim().toLowerCase()) return { ok: false, reason: "Überschrift" };
  if (/^[\p{Ll}]/u.test(t)) return { ok: false, reason: "beginnt mitten im Satz" };
  if (CONNECTOR_START.test(t)) return { ok: false, reason: "beginnt mit Bindewort" };
  if (QUESTION_START.test(t) || /\?/.test(t)) return { ok: false, reason: "Frage" };
  if (STRUCTURAL.test(t)) return { ok: false, reason: "Strukturzeile" };
  if (endsMidSentence(t)) return { ok: false, reason: "unvollständig" };
  if (/(→|⇒|=>|->|←|\s\|\s)/.test(t)) return { ok: false, reason: "Stichpunkt mit Pfeil" };
  if (/https?:\/\/|www\.|@\w/.test(t)) return { ok: false, reason: "Link" };
  if (!balanced(t)) return { ok: false, reason: "unvollständig (Klammern/Anführungszeichen)" };
  if (!hasFiniteVerb(t)) return { ok: false, reason: "kein Verb (Stichpunkt/Überschrift)" };
  // Ohne Satzzeichen nur, wenn es klar keine Überschrift ist.
  if (!/[.!]$/.test(t) && (n < 8 || looksLikeHeading(t))) return { ok: false, reason: "Überschrift" };
  return { ok: true };
}

export const isCompleteStatement = (s: string, sectionTitle?: string) => checkStatement(s, sectionTitle).ok;

/**
 * Überschrift eines Abschnitts: gespeicherter Folientitel oder – bei älteren Uploads und PDFs –
 * die erste Zeile, wenn sie wie eine Überschrift aussieht.
 */
export function sectionHeading(section: { title?: string; text: string }): { title?: string; body: string } {
  if (section.title) return { title: section.title, body: section.text };
  const [first, ...rest] = section.text.split("\n");
  if (rest.length > 0 && looksLikeHeading(first)) return { title: first.trim(), body: rest.join("\n") };
  return { body: section.text };
}
