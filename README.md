# KnowledgeMatch

KI-gestützte Lernplattform für Studierende: Sie misst den Wissensstand pro Prüfungsthema, findet Wissenslücken und schließt sie mit gezielten Übungen. Ein Vorher/Nachher-Vergleich zeigt den Fortschritt.

Die App läuft **ohne API-Schlüssel vollständig im Demo-Modus**, mit lokalem Fragenkatalog, regelbasierter Auswertung und lokalem Lerncoach. Mit Schlüssel übernimmt Claude die Fragengenerierung, die Freitextbewertung, die Erklärungen und den Coach.

## Schnellstart

Voraussetzung: Node.js ≥ 20.

```bash
npm install
cp .env.example .env      # optional, nur für echte KI nötig
npm run dev               # Web (http://localhost:5173) + API (Port 8787)
```

Danach auf der Startseite **„Demo starten“** klicken.

| Befehl | Zweck |
|---|---|
| `npm run dev` | Vite-Dev-Server + API-Server (tsx watch) parallel |
| `npm run build` | Typprüfung + Produktions-Build nach `dist/` |
| `npm start` | API-Server, der zusätzlich das gebaute Frontend aus `dist/` ausliefert |
| `npm test` | Unit-Tests (Wissensformel, Bewertung, Demo-Daten, Katalog) |

## KI-Konfiguration

Der API-Schlüssel wird **nur serverseitig** gelesen (`server/ai.ts`). Der Browser spricht ausschließlich mit `/api/ai/*`.

| Variable | Bedeutung |
|---|---|
| `ANTHROPIC_API_KEY` | Schlüssel für die Claude API. Leer = Demo-Fallback |
| `ANTHROPIC_MODEL` | Modell, Standard `claude-opus-5-5` |
| `AI_ENABLED` | `false` schaltet die KI serverseitig ab |
| `API_PORT` | Port des API-Servers, Standard `8787` |

Alle KI-Antworten sind strukturiertes JSON und werden mit Zod validiert (`shared/schemas.ts`). Bei einem Fehler, einer Ablehnung, einer Zeitüberschreitung oder ohne Schlüssel antwortet der Server mit `503 { fallback: true }`. Das Frontend nutzt dann automatisch die lokale Logik. Zusätzlich lässt sich die KI in den Einstellungen pro Nutzer abschalten.

## Demo-Modus

- **Nutzerin:** Alex Müller, B.Sc. Wirtschaftsinformatik, 3. Semester.
- **Drei Fächer mit 13 Themen:** Wirtschaftsinformatik, Rechnungswesen, Statistik.
  - Die Ausgangswerte entsprechen exakt der Vorgabe (z. B. Normalisierung 35 %, Mittelwert/Median 94 %).
  - Die Werte sind nicht hart codiert. Sie werden aus 12 echten, im Seed erzeugten Quizdurchläufen mit Einzelantworten berechnet. Ein Test stellt sicher, dass die Zielwerte genau getroffen werden.
- **Lokaler Katalog:** ca. 85 deutschsprachige Prüfungsfragen, alle vier Fragetypen (`src/data/catalog.ts`).
- **Lerninhalte:** Erklärungen und Beispiele je Thema (`src/data/lessons.ts`).
- **Hauptszenario ohne API:** Dashboard → Normalisierung „Jetzt üben“ → Erklärung → 5 Übungsfragen → Verständnistest → Vorher/Nachher (z. B. 35 % → 58 %).
- **Zurücksetzen:** „Einstellungen → Demo-Daten zurücksetzen“ stellt den Ausgangszustand wieder her.

## Eigene Unterlagen hochladen

Unter **Meine Fächer → Fach öffnen → Lernmaterialien** lassen sich Vorlesungsfolien und Skripte hochladen (Drag & Drop oder Dateiauswahl, mehrere Dateien gleichzeitig).

- **Formate:** PDF, PowerPoint (`.pptx`), Word (`.docx`), Text (`.txt`) und Markdown (`.md`).
  - Nicht unterstützt: alte Formate `.ppt`/`.doc` (bitte als PPTX/DOCX/PDF speichern) und eingescannte PDFs ohne Textebene (keine OCR).
- **Zuordnung:** Jedes Dokument gehört zu einem Thema – entweder einem bestehenden oder einem neuen, das aus dem Dateinamen gebildet wird (z. B. `03_VL_ERP-Systeme.pptx` → „ERP-Systeme“). Das Thema lässt sich nachträglich ändern.
- **Extraktion im Browser:** Die Datei verlässt das Gerät nicht. Gespeichert wird nur der Text je Folie, Seite oder Abschnitt (`src/lib/extract/`).
  - Limits: 30 MB pro Datei, 80.000 Zeichen pro Dokument, 1,5 Mio. Zeichen insgesamt.
- **Quiz erstellen:** 5–20 Fragen, Schwierigkeitsgrad wählbar. Jede Frage nennt ihre Quelle („Folie 4“, „Seite 2“); in der Auswertung steht „Nachlesen: Datei · Folie 4“.
  - **Mit KI:** `POST /api/ai/document-questions` erzeugt Fragen aller vier Typen ausschließlich aus dem Material. Höchstens 60.000 Zeichen werden gesendet, bei längeren Dokumenten gleichmäßig über alle Abschnitte verteilt. Der Dokumenttext wird im Prompt als Daten behandelt, nicht als Anweisung. Der Prompt enthält feste Qualitätsregeln: keine Fragen zu Überschriften, Agenda oder Organisatorischem, nur vollständige und für sich verständliche Sätze in Frage, Optionen und Aussagen, plausible Distraktoren, Selbstprüfung vor der Ausgabe.
  - **Ohne KI:** Ein regelbasierter Generator (`src/lib/docQuestions.ts`) erstellt Lückentext-, Wahr/Falsch-, Mehrfachauswahl- und Definitionsfragen aus Schlüsselbegriffen des Textes. Die Qualität ist gut für Fakten- und Begriffswissen, aber deutlich einfacher als KI-Fragen.
- **Überschriften und Fragmente:** Folientitel (Titel-Platzhalter der PPTX) und Word/Markdown-Überschriften werden getrennt vom Inhalt gespeichert (`DocumentSection.title`); bei PDFs und älteren Uploads wird eine überschriftartige erste Zeile erkannt. Der lokale Generator nutzt nur vollständige Aussagen (`src/lib/textQuality.ts`): mit Verb, nicht abgebrochen (Komma, Doppelpunkt, „…“ am Ende), keine Stichpunkte mit Pfeilen, keine Fragen oder Strukturzeilen wie „Agenda“. Abkürzungen wie „z. B.“ oder „1. Normalform“ zerteilen keine Sätze mehr.
- Die erzeugten Fragen fließen danach auch in normale Quizze und „Gezielt üben“ des Themas ein. Erklärungen beim Üben zitieren die passenden Stellen aus den Unterlagen.

### Lernzettel

Bei jedem Dokument erstellt **Lernzettel** eine Lernzusammenfassung (Route `/lernzettel/:id`, höchstens einer pro Dokument, „Neu erstellen“ ersetzt ihn).

- **Mit KI:** `POST /api/ai/study-notes` liefert (Structured Output, `StudyNotesSchema`) Überblick, thematisch gegliederte Abschnitte mit Kernaussagen in ganzen Sätzen, Schlüsselbegriffe mit Definition, Selbsttest-Fragen mit Musterantwort und Prüfungstipps, jeweils mit Fundstelle.
- **Ohne KI:** `src/lib/studyNotes.ts` stellt die Kernaussagen nach Folientiteln/Kapiteln geordnet zusammen (Fortsetzungsfolien werden zusammengefasst, Agenda/Literatur weggelassen), dazu Definitionen und Selbsttest-Fragen daraus.
- **Nutzen:** Antworten im Selbsttest einzeln aufdecken, **Drucken / PDF** (Druckansicht ohne Navigation, alle Antworten sichtbar) und **Markdown**-Download. Lernzettel sind Teil der Datensicherung.

## Für Besucher: Einstieg, Daten und Kostenschutz

- **Startseite:** Erklärt die App in drei Schritten und bietet „Mit eigenen Fächern starten“ oder „Demo ansehen“.
- **Demo-Banner:** Solange die Beispieldaten aktiv sind, zeigt ein Hinweis oben an, dass es eine Demo ist. Der Knopf darin führt direkt zum eigenen Profil.
- **Erste Schritte:** Neue Profile sehen auf dem Dashboard eine Checkliste: Fach anlegen → Unterlagen hochladen → erstes Quiz → Daten sichern. Sie lässt sich ausblenden.
- **Datensicherung:** Alle Daten liegen nur im Browser (`localStorage`).
  - Unter „Einstellungen → Daten & Konto“ lassen sie sich als JSON-Datei sichern und wiederherstellen; Letzteres geht auch direkt auf der Startseite (`src/lib/backup.ts`).
  - Ist die letzte Sicherung älter als 7 Tage und gibt es neue Ergebnisse, erinnert das Dashboard daran.
  - Beim Anlegen eines Profils bittet die App den Browser, die Daten nicht automatisch zu löschen (`navigator.storage.persist`).
- **KI-Kostenschutz:** Der Server begrenzt KI-Anfragen (`server/rateLimit.ts`). Ist ein Limit erreicht, antwortet er mit `429` und die App nutzt automatisch die lokalen Funktionen.
  - `AI_LIMIT_PER_HOUR` (Standard 40): pro Besucher-IP und Stunde.
  - `AI_LIMIT_PER_DAY` (Standard 500): alle Besucher zusammen pro 24 Stunden.
  - `TRUST_PROXY=1` hinter einem Hosting-Proxy setzen, sonst teilen sich alle Besucher ein Limit.
  - Die Zähler liegen im Arbeitsspeicher: Sie gelten pro Server-Instanz und beginnen nach einem Neustart neu.
- **Fortschritt bei langen Vorgängen:** Beim Erstellen von Fragen zeigt `LongTaskProgress` (`src/components/LongTask.tsx`) den aktuellen Schritt, die Laufzeit und einen geschätzten Balken. Dauert die KI länger als 12 Sekunden, erscheint „Ohne KI fortfahren“. Das bricht den KI-Aufruf ab, und die Fragen entstehen sofort lokal.
- **Schneller Start:** Jede Seite wird erst bei Bedarf geladen (`src/pages/lazy.ts`) und danach im Leerlauf vorgeladen. Das Start-Paket ist dadurch von ca. 1,2 MB auf ca. 490 kB geschrumpft (gzip ca. 160 kB). Scheitert das Nachladen, etwa nach einem Update, erscheint „Neu laden“ statt einer leeren Seite.
- **Hilfe direkt an Ort und Stelle:** „?“-Symbole erklären Wissensstand, Gesamtwissen, Wissenslücken, Status, Aussagekraft, Dateiformate, die Herkunft der Fragen, „Gezielt üben“ und welche Daten an die KI gehen. Die Texte stehen in `src/lib/help.tsx`.

## Wissensformel (transparent, keine KI-Schätzung)

`shared/knowledge.ts`:

```
Wissensstand = (Σ g·p + 0,5·k) / (Σ g + k),  k = 2
```

- **p**: erreichte Punkte je Antwort (0–1, Teilpunkte bei Mehrfachauswahl und Freitext).
- **g**: Gewicht = Schwierigkeit × Aktualität × Art.
  - Schwierigkeit: einfach 0,8 · mittel 1 · schwer 1,3.
  - Aktualität: Halbwertszeit 60 Tage, mindestens 0,2.
  - Art: Quiz und Test 1, Übung 0,5.
- **k = 2**: neutrale Vorannahme. Zwei richtige Antworten ergeben 75 %, nicht 100 %.
- **Status:** ≥ 80 sehr gut · ≥ 65 gut · ≥ 45 Verbesserungsbedarf · sonst kritisch. Eine Lücke ist ein Wert < 65.
- **Aussagekraft:** gewichtete Datenbasis < 4 niedrig, < 8 mittel, sonst hoch.

## Architektur

```
shared/   Typen, Wissensformel, Zod-Schemas (Frontend + Server)
server/   Express-API, Anthropic-SDK (structured outputs), Fallback-Signal
src/
  data/       Fragenkatalog, Lerninhalte, Demo-Seed
  store/      Zustand-Store (persistiert in localStorage)
  lib/        Analytics, Lernlogik (KI mit Fallback), lokaler Coach
  components/ UI-Bausteine (shadcn-Stil), Charts, QuizRunner, Coach
  pages/      Dashboard, Fächer, Analyse, Lernmodus, Quiz, Ergebnis, Üben, Verlauf, Einstellungen
supabase/migrations/  Datenmodell mit RLS
tests/    Vitest
```

**Stack:** React 18, TypeScript, Vite, Tailwind, shadcn/ui-Komponenten (Radix), Lucide, Recharts, Zustand, React Hook Form + Zod, Express, `@anthropic-ai/sdk`.

## Supabase

`supabase/migrations/20261207000000_init.sql` legt Folgendes an:
- die Tabellen `users`, `subjects`, `topics`, `questions`, `quiz_sessions`, `quiz_answers`, `topic_knowledge`
- Fremdschlüssel mit `ON DELETE CASCADE`
- Row Level Security auf `auth.uid()`

`supabase/migrations/20261207010000_documents.sql` ergänzt `documents` und `document_sections` (extrahierter Text) sowie `questions.document_id` und `questions.source_ref`.

```bash
supabase db push
```

**Hinweis:** Die Laufzeit-Anbindung (Supabase Auth und Sync) ist noch nicht verdrahtet. Die App speichert aktuell lokal im Browser (`localStorage`, Schlüssel `knowledgematch-v1`). Das Datenmodell im Store entspricht 1:1 dem Schema.
