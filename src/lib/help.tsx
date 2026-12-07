// Kurze Erklärungen für die „?“-Symbole. Inhalte entsprechen shared/knowledge.ts und den Limits im Code.
import type { ReactNode } from "react";

export const HELP = {
  knowledge: {
    title: "Wie wird der Wissensstand berechnet?",
    body: (
      <>
        <p>Aus deinen Antworten pro Thema – keine KI-Schätzung. Jede Antwort zählt mit ihren erreichten Punkten (Teilpunkte bei Mehrfachauswahl und Freitext).</p>
        <p>Schwere Fragen zählen mehr (×1,3) als leichte (×0,8). Neuere Antworten zählen mehr als alte (Halbwertszeit 60 Tage). Übungsfragen mit Hilfen zählen halb.</p>
        <p>Zum Schutz vor Zufallstreffern startet jedes Thema mit einer neutralen Annahme von 50 %: Zwei richtige Antworten ergeben 75 %, nicht gleich 100 %.</p>
      </>
    ),
  },
  overall: {
    title: "Gesamtwissen",
    body: <p>Der Durchschnitt deiner Wissensstände über alle Themen, zu denen du schon Fragen beantwortet hast. Ungetestete Themen zählen nicht mit.</p>,
  },
  mastered: {
    title: "Beherrschte Themen",
    body: <p>Themen mit einem Wissensstand von mindestens 65 %. Ab 80 % gilt ein Thema als „sehr gut“.</p>,
  },
  gaps: {
    title: "Was ist eine Wissenslücke?",
    body: (
      <>
        <p>Ein getestetes Thema unter 65 %. Unter 45 % ist die Lücke <b className="text-bad">kritisch</b>, zwischen 45 und 64 % besteht <b className="text-amber-600">Verbesserungsbedarf</b>.</p>
        <p>Mit „Jetzt üben“ bekommst du eine Erklärung, 5 Übungsfragen und einen Verständnistest – danach siehst du den Vorher-Nachher-Vergleich.</p>
      </>
    ),
  },
  status: {
    title: "Status",
    body: (
      <ul className="space-y-1">
        <li><b className="text-good">Sehr gut</b>: ab 80 %</li>
        <li><b className="text-good">Gut</b>: 65–79 %</li>
        <li><b className="text-amber-600">Verbesserungsbedarf</b>: 45–64 %</li>
        <li><b className="text-bad">Kritisch</b>: unter 45 %</li>
      </ul>
    ),
  },
  confidence: {
    title: "Aussagekraft",
    body: (
      <>
        <p>Wie verlässlich der Wert ist – abhängig von der Zahl der Antworten, ihrer Schwierigkeit und ihrem Alter.</p>
        <p><b>Niedrig</b> entspricht weniger als etwa 4 aktuellen Antworten, <b>hoch</b> ab etwa 8. Ein Quiz zu diesem Thema macht den Wert genauer.</p>
      </>
    ),
  },
  uploadFormats: {
    title: "Welche Dateien funktionieren?",
    body: (
      <>
        <p><b>PDF</b>, <b>PowerPoint (.pptx)</b>, <b>Word (.docx)</b>, Text (.txt) und Markdown (.md), bis 30 MB pro Datei.</p>
        <p>Nicht möglich: alte Formate <b>.ppt</b> und <b>.doc</b> – speichere sie in PowerPoint bzw. Word als .pptx/.docx oder PDF. Eingescannte PDFs ohne markierbaren Text können nicht gelesen werden.</p>
        <p>Die Datei wird in deinem Browser ausgelesen. Gespeichert wird nur der Text, nicht die Datei selbst.</p>
      </>
    ),
  },
  questionSource: {
    title: "Woher kommen die Fragen?",
    body: (
      <>
        <p><b>Mit KI</b> werden passende Prüfungsfragen zu den gewählten Themen neu erstellt.</p>
        <p><b>Ohne KI</b> stammen sie aus dem Fragenkatalog und aus Fragen, die bereits aus deinen hochgeladenen Unterlagen erzeugt wurden.</p>
        <p>Fragen, die gezielt auf einer bestimmten Datei beruhen, erstellst du unter „Meine Fächer“ → Fach → „Quiz erstellen“.</p>
      </>
    ),
  },
  aiData: {
    title: "Was wird an die KI gesendet?",
    body: (
      <>
        <p>Nur, was für die jeweilige Aufgabe nötig ist: Fach- und Themennamen, beim Bewerten deine Freitextantwort, beim Lerncoach deine Nachrichten mit einer Übersicht deiner Wissensstände und beim Quiz aus Unterlagen ein Auszug des Dokumenttexts (max. 60.000 Zeichen).</p>
        <p>Die Anfrage läuft über den Server von KnowledgeMatch an Claude (Anthropic). Ohne KI bleibt alles in deinem Browser.</p>
      </>
    ),
  },
  practice: {
    title: "Wie funktioniert „Gezielt üben“?",
    body: (
      <ol className="list-decimal space-y-1 pl-4">
        <li>Eine Erklärung, abgestimmt auf deine bisherigen Fehler.</li>
        <li>5 Übungsfragen mit sofortigem Feedback (zählen halb).</li>
        <li>5 neue Fragen ohne Hilfen als Verständnistest.</li>
        <li>Vorher-Nachher-Vergleich deines Wissensstands.</li>
      </ol>
    ),
  },
} satisfies Record<string, { title: string; body: ReactNode }>;

export type HelpKey = keyof typeof HELP;
