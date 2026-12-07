// Vorbereitete Lerninhalte für den Demo-Modus (Fallback ohne KI).
export interface Lesson {
  basics: string;
  advanced: string;
  keyPoints: string[];
  example: string;
}

export const LESSONS: Record<string, Lesson> = {
  "t-wi-norm": {
    basics:
      "Normalisierung ist ein Verfahren, mit dem man Tabellen in einer relationalen Datenbank so aufteilt, dass jede Information nur an einer Stelle gespeichert wird. Doppelt gespeicherte Daten (Redundanz) führen nämlich zu sogenannten Anomalien: Ändert man einen Wert nur an einer von mehreren Stellen, widersprechen sich die Daten.\n\nDie Normalformen bauen aufeinander auf. Die 1. Normalform verlangt atomare Werte – also keine Listen in einem Feld. Die 2. Normalform verlangt zusätzlich, dass jedes Nichtschlüsselattribut vom gesamten Primärschlüssel abhängt und nicht nur von einem Teil davon (keine partiellen Abhängigkeiten). Die 3. Normalform verlangt zusätzlich, dass Nichtschlüsselattribute nicht über ein anderes Nichtschlüsselattribut vom Schlüssel abhängen (keine transitiven Abhängigkeiten).\n\nDer wichtigste Werkzeugbegriff ist die funktionale Abhängigkeit A → B: Wenn ich A kenne, kenne ich B eindeutig. Wer funktionale Abhängigkeiten sicher erkennt, kann jede Normalform prüfen.",
    advanced:
      "Für die Prüfung der Normalformen lohnt sich ein festes Vorgehen: (1) Primärschlüssel bestimmen, (2) alle funktionalen Abhängigkeiten notieren, (3) prüfen, ob ein Nichtschlüsselattribut nur von einem Schlüsselteil abhängt (→ 2NF verletzt), (4) prüfen, ob es Abhängigkeiten zwischen Nichtschlüsselattributen gibt (→ 3NF verletzt).\n\nDie Zerlegung muss verlustfrei und möglichst abhängigkeitserhaltend sein. In der Praxis wird manchmal bewusst denormalisiert, z. B. in Data Warehouses, um Abfragen zu beschleunigen.",
    keyPoints: [
      "1NF: alle Werte atomar – keine Listen oder Wiederholungsgruppen.",
      "2NF: 1NF + keine partiellen Abhängigkeiten (nur relevant bei zusammengesetztem Schlüssel).",
      "3NF: 2NF + keine transitiven Abhängigkeiten (Schlüssel → Nichtschlüssel → Nichtschlüssel).",
      "Funktionale Abhängigkeit A → B: A bestimmt B eindeutig.",
      "Ziel: Redundanz und Einfüge-, Änderungs- und Löschanomalien vermeiden.",
    ],
    example:
      "Ein Online-Shop speichert Bestellung(BestellNr, ArtikelNr, Menge, ArtikelName, KundenNr, KundenOrt).\n• Schlüssel: (BestellNr, ArtikelNr).\n• ArtikelName hängt nur von ArtikelNr ab → partielle Abhängigkeit → 2NF verletzt. Lösung: Artikel(ArtikelNr, ArtikelName).\n• KundenNr hängt nur von BestellNr ab → ebenfalls partiell. Lösung: Bestellung(BestellNr, KundenNr).\n• KundenOrt hängt über KundenNr von BestellNr ab → transitiv → 3NF verletzt. Lösung: Kunde(KundenNr, KundenOrt).\nErgebnis: Bestellposition(BestellNr, ArtikelNr, Menge), Bestellung(BestellNr, KundenNr), Artikel(ArtikelNr, ArtikelName), Kunde(KundenNr, KundenOrt).",
  },
  "t-wi-grundlagen": {
    basics:
      "Die Wirtschaftsinformatik verbindet Betriebswirtschaftslehre und Informatik. Sie untersucht, wie Informations- und Kommunikationssysteme in Unternehmen und Verwaltung gestaltet, eingeführt und genutzt werden.\n\nZentral ist die Sicht auf Informationssysteme als soziotechnische Systeme: Mensch, Aufgabe und Technik wirken zusammen. Außerdem unterscheidet man Zeichen, Daten, Information und Wissen.",
    advanced:
      "Fortgeschrittene Fragestellungen betreffen das IT-Alignment (Abstimmung von IT- und Unternehmensstrategie), die Bewertung des Nutzens von IT-Investitionen und Information als Produktionsfaktor.",
    keyPoints: ["Mensch – Aufgabe – Technik (MAT)", "Zeichen → Daten → Information → Wissen", "Information ist immateriell und beliebig teilbar", "IT-Alignment: IT folgt und ermöglicht die Strategie"],
    example: "Eine Bank führt eine App ein: Technik allein reicht nicht – Prozesse (Aufgabe) und Schulung der Berater (Mensch) entscheiden über den Erfolg.",
  },
  "t-wi-is": {
    basics:
      "Betriebliche Informationssysteme unterstützen Geschäftsprozesse. Wichtige Typen sind ERP (Enterprise Resource Planning), CRM (Customer Relationship Management) und SCM (Supply Chain Management).\n\nIntegrierte Systeme speichern Daten einmal zentral und vermeiden so Redundanz.",
    advanced: "Man unterscheidet operative Systeme (OLTP) für das Tagesgeschäft und analytische Systeme (OLAP, Data Warehouse) für Auswertungen und Entscheidungen.",
    keyPoints: ["ERP integriert alle Unternehmensbereiche", "CRM verwaltet Kundenbeziehungen", "OLTP = Transaktionen, OLAP = Analyse", "Integration vermeidet Insellösungen"],
    example: "Ein Auftrag im ERP-System löst automatisch Lagerbuchung, Rechnung und Buchhaltungseintrag aus – ohne erneute Dateneingabe.",
  },
  "t-wi-db": {
    basics:
      "Relationale Datenbanken speichern Daten in Tabellen (Relationen). Jede Zeile (Tupel) wird durch einen Primärschlüssel eindeutig identifiziert. Fremdschlüssel verweisen auf Primärschlüssel anderer Tabellen und bilden so Beziehungen.\n\nBeziehungen haben Kardinalitäten: 1:1, 1:n und m:n. Eine m:n-Beziehung wird über eine Zwischentabelle abgebildet.",
    advanced: "Referenzielle Integrität stellt sicher, dass Fremdschlüssel nur auf existierende Datensätze zeigen. SQL bietet DDL (CREATE, DROP) und DML (SELECT, INSERT, UPDATE, DELETE).",
    keyPoints: ["Primärschlüssel: eindeutig und nicht NULL", "Fremdschlüssel auf der n-Seite", "m:n → Zwischentabelle", "DELETE löscht Zeilen, DROP die Tabelle"],
    example: "Studierende und Kurse: Tabelle Belegung(MatrNr, KursNr) mit zwei Fremdschlüsseln bildet die m:n-Beziehung ab.",
  },
  "t-wi-bpm": {
    basics:
      "Geschäftsprozessmanagement beschreibt, modelliert und verbessert Abläufe im Unternehmen. Ein Geschäftsprozess ist eine Folge von Aktivitäten, die für einen Kunden ein Ergebnis mit Wert erzeugt.\n\nWichtige Modellierungssprachen sind die EPK (Ereignisgesteuerte Prozesskette) und BPMN (Business Process Model and Notation).",
    advanced: "In der EPK wechseln Ereignisse und Funktionen ab; Entscheidungen (XOR/ODER) dürfen nur nach Funktionen stehen. In BPMN steuern Gateways den Fluss: XOR = genau ein Pfad, AND = alle Pfade, OR = ein oder mehrere.",
    keyPoints: ["Prozess = Input → Aktivitäten → Output mit Kundennutzen", "EPK: Ereignis – Funktion – Ereignis", "Keine Entscheidung nach einem Ereignis", "BPMN: Pools, Lanes, Gateways, Ereignisse, Aktivitäten"],
    example: "Bestellprozess: 'Bestellung eingegangen' → 'Bonität prüfen' → XOR: 'Bonität ok' / 'Bonität nicht ok'.",
  },
  "t-rw-bilanz": {
    basics: "Die Bilanz stellt zu einem Stichtag Vermögen (Aktiva) und Kapital (Passiva) gegenüber. Aktiva zeigen die Mittelverwendung, Passiva die Mittelherkunft. Es gilt immer: Summe Aktiva = Summe Passiva.",
    advanced: "Geschäftsvorfälle verändern die Bilanz auf vier Arten: Aktivtausch, Passivtausch, Bilanzverlängerung und Bilanzverkürzung.",
    keyPoints: ["Aktiva: Anlage- und Umlaufvermögen", "Passiva: Eigen- und Fremdkapital", "Rückstellungen sind Fremdkapital", "Vier Arten von Bilanzveränderungen"],
    example: "Kauf von Waren auf Ziel: Vorräte (Aktiva) und Verbindlichkeiten (Passiva) steigen → Bilanzverlängerung.",
  },
  "t-rw-guv": {
    basics: "Die Gewinn- und Verlustrechnung zeigt für eine Periode alle Erträge und Aufwendungen. Die Differenz ist der Jahresüberschuss oder -fehlbetrag.",
    advanced: "Man unterscheidet Gesamtkostenverfahren und Umsatzkostenverfahren. Wichtig ist die Trennung von Zahlungsebene (Ein-/Auszahlung) und Erfolgsebene (Ertrag/Aufwand).",
    keyPoints: ["GuV = Zeitraumrechnung", "Nicht jede Auszahlung ist Aufwand", "Abschreibung = Aufwand ohne Auszahlung", "GKV vs. UKV"],
    example: "Kredittilgung über 10.000 €: Auszahlung ja, Aufwand nein. Zinsen über 500 €: Auszahlung und Aufwand.",
  },
  "t-rw-kosten": {
    basics:
      "Die Kostenrechnung beantwortet drei Fragen: Welche Kosten sind angefallen (Kostenartenrechnung)? Wo sind sie angefallen (Kostenstellenrechnung)? Wofür sind sie angefallen (Kostenträgerrechnung)?\n\nEinzelkosten lassen sich einem Produkt direkt zurechnen, Gemeinkosten nicht – sie werden über Zuschlagssätze verteilt.",
    advanced: "Der Betriebsabrechnungsbogen (BAB) verteilt Gemeinkosten auf Kostenstellen und ermittelt Zuschlagssätze für die Zuschlagskalkulation. Kosten sind nicht gleich Aufwand: Es gibt neutralen Aufwand und kalkulatorische Kosten.",
    keyPoints: ["Kostenarten – Kostenstellen – Kostenträger", "Einzel- vs. Gemeinkosten (Zurechenbarkeit)", "Fix vs. variabel (Beschäftigungsabhängigkeit)", "BAB liefert Zuschlagssätze"],
    example: "Materialeinzelkosten 10.000 € + 20 % Materialgemeinkosten = 12.000 € Materialkosten.",
  },
  "t-rw-db": {
    basics: "Der Deckungsbeitrag ist der Teil des Erlöses, der nach Abzug der variablen Kosten übrig bleibt und zur Deckung der Fixkosten beiträgt. Stückdeckungsbeitrag: db = p − kv.",
    advanced: "Mit dem Deckungsbeitrag lassen sich Break-even-Menge (Fixkosten / db), Zusatzaufträge und Programmentscheidungen bewerten. Kurzfristig gilt: Jeder positive Deckungsbeitrag verbessert das Ergebnis.",
    keyPoints: ["db = Preis − variable Stückkosten", "Break-even = Fixkosten / db", "Teilkostenrechnung, keine Fixkostenverteilung", "Zusatzauftrag annehmen, wenn db > 0 und Kapazität frei"],
    example: "Preis 50 €, kv 30 €, Fixkosten 40.000 € → db = 20 €, Break-even bei 2.000 Stück.",
  },
  "t-st-deskr": {
    basics: "Die deskriptive Statistik beschreibt Daten mit Tabellen, Grafiken und Kennzahlen. Wichtig ist das Skalenniveau: nominal, ordinal oder metrisch.",
    advanced: "Für stetige Merkmale nutzt man klassierte Häufigkeiten und Histogramme. Konzentration misst man mit Lorenzkurve und Gini-Koeffizient.",
    keyPoints: ["Nominal – ordinal – metrisch", "Absolute und relative Häufigkeiten", "Lage- vs. Streuungsmaße", "Histogramm für stetige Daten"],
    example: "Noten (ordinal) erlauben einen Median, aber Mittelwerte sind streng genommen nicht sinnvoll.",
  },
  "t-st-mittel": {
    basics: "Das arithmetische Mittel ist die Summe aller Werte geteilt durch ihre Anzahl. Der Median ist der mittlere Wert der sortierten Daten.",
    advanced: "Der Median ist robust gegen Ausreißer. Für Wachstumsraten nutzt man das geometrische Mittel.",
    keyPoints: ["Mittel = Σx / n", "Median: sortieren, Mitte bestimmen", "Gerade Anzahl: Durchschnitt der beiden mittleren Werte", "Median robust gegen Ausreißer"],
    example: "Einkommen 2.000 / 2.200 / 2.400 / 2.600 / 50.000 €: Mittel 11.840 €, Median 2.400 €.",
  },
  "t-st-varianz": {
    basics:
      "Die Varianz misst, wie stark Werte um ihren Mittelwert streuen: Man berechnet die Abweichung jedes Werts vom Mittelwert, quadriert sie und bildet den Durchschnitt. Die Standardabweichung ist die Wurzel der Varianz und hat dieselbe Einheit wie die Daten.\n\nQuadriert wird, damit sich positive und negative Abweichungen nicht gegenseitig aufheben.",
    advanced: "Für Stichproben teilt man durch n − 1 (Bessel-Korrektur), damit der Schätzer erwartungstreu ist. Transformationen: Var(X + b) = Var(X), Var(aX) = a² · Var(X).",
    keyPoints: ["Varianz = mittlere quadrierte Abweichung", "Standardabweichung = √Varianz", "Stichprobe: durch n − 1 teilen", "Verschiebung ändert die Varianz nicht, Skalierung mit a²"],
    example: "Werte 2, 4, 6: Mittel 4, Abweichungen −2, 0, 2, quadriert 4, 0, 4 → Varianz 8/3 ≈ 2,67, Standardabweichung ≈ 1,63.",
  },
  "t-st-wahr": {
    basics: "Die Wahrscheinlichkeit eines Ereignisses liegt zwischen 0 und 1. Bei gleich wahrscheinlichen Ergebnissen gilt: P = günstige / mögliche Ergebnisse (Laplace).",
    advanced: "Bedingte Wahrscheinlichkeit: P(A | B) = P(A ∩ B) / P(B). Unabhängigkeit: P(A ∩ B) = P(A) · P(B). Disjunkte Ereignisse (mit positiver Wahrscheinlichkeit) sind nicht unabhängig.",
    keyPoints: ["Laplace-Wahrscheinlichkeit", "Gegenereignis: P(Ā) = 1 − P(A)", "Bedingte Wahrscheinlichkeit", "Unabhängig ≠ disjunkt"],
    example: "P(mindestens einmal Kopf bei zwei Würfen) = 1 − P(zweimal Zahl) = 1 − 1/4 = 3/4.",
  },
};
