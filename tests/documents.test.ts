import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import type { StudyDocument } from "../shared/types";
import { isStructurallyValid } from "../shared/schemas";
import { docxXmlToParagraphs, extractDocx, extractPptx, groupParagraphs, mergeWrappedLines, slideXmlToSection, slideXmlToText, splitPlainText } from "../src/lib/extract/office";
import { checkStatement, isCompleteStatement, sectionHeading } from "../src/lib/textQuality";
import { limitSections, topicNameFromFile } from "../src/lib/extract";
import { extractKeyTerms, generateDocumentQuestions, splitSentences } from "../src/lib/docQuestions";
import { sectionsForAi } from "../src/lib/learning";
import { buildLocalStudyNotes, notesToMarkdown } from "../src/lib/studyNotes";
import { StudyNotesRequestSchema, StudyNotesSchema } from "../shared/schemas";

const SLIDES: [string, string[]][] = [
  ["ERP-Systeme – Einführung", ["Ein ERP-System ist eine integrierte Software zur Planung und Steuerung aller Ressourcen eines Unternehmens.", "ERP steht für Enterprise Resource Planning.", "Alle Fachabteilungen arbeiten mit einer gemeinsamen zentralen Datenbank."]],
  ["Module eines ERP-Systems", ["Typische Module sind Finanzbuchhaltung, Materialwirtschaft, Vertrieb und Personalwirtschaft.", "Die Materialwirtschaft plant Beschaffung und Lagerbestände auf Basis der Bedarfe.", "Der Vertrieb erfasst Kundenaufträge und stößt die Auslieferung an."]],
  ["Integration", ["Durch Datenintegration werden Stammdaten nur einmal gepflegt und von allen Modulen genutzt.", "Prozessintegration verbindet Arbeitsschritte über Abteilungsgrenzen hinweg.", "Redundante Datenhaltung führt ohne Integration häufig zu Inkonsistenzen."]],
  ["Stammdaten und Bewegungsdaten", ["Stammdaten sind langfristig gültige Daten wie Kunden, Lieferanten und Materialien.", "Bewegungsdaten entstehen bei jedem Geschäftsvorfall, zum Beispiel bei einer Bestellung.", "Bewegungsdaten verweisen immer auf vorhandene Stammdaten."]],
  ["Order-to-Cash", ["Der Order-to-Cash-Prozess beschreibt den Ablauf vom Kundenauftrag bis zum Zahlungseingang.", "Nach der Auftragserfassung folgen Kommissionierung, Auslieferung und Fakturierung.", "Die Fakturierung erzeugt automatisch einen Beleg in der Finanzbuchhaltung."]],
];

const doc: StudyDocument = {
  id: "doc-1",
  subjectId: "s-1",
  topicId: "t-1",
  name: "VL.pptx",
  fileType: "pptx",
  sizeBytes: 1000,
  sections: SLIDES.map(([title, b], i) => ({ label: `Folie ${i + 1}`, text: [title, ...b].join("\n") })),
  charCount: 1500,
  truncated: false,
  createdAt: new Date().toISOString(),
};

describe("Textextraktion", () => {
  it("liest Folientext aus PPTX-XML inkl. Entities", () => {
    const xml = `<p:sld><a:p><a:r><a:t>Normalisierung &amp; Redundanz</a:t></a:r></a:p><a:p><a:r><a:t>1NF: </a:t></a:r><a:r><a:t>atomare Werte</a:t></a:r></a:p></p:sld>`;
    expect(slideXmlToText(xml)).toBe("Normalisierung & Redundanz\n1NF: atomare Werte");
  });

  it("erkennt Word-Überschriften und gruppiert Abschnitte danach", () => {
    const xml = `<w:document><w:body>
      <w:p><w:pPr><w:pStyle w:val="berschrift1"/></w:pPr><w:r><w:t>Kostenrechnung</w:t></w:r></w:p>
      <w:p><w:r><w:t xml:space="preserve">Fixkosten sind </w:t></w:r><w:r><w:t>unabhängig von der Menge.</w:t></w:r></w:p>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Deckungsbeitrag</w:t></w:r></w:p>
      <w:p><w:r><w:t>Erlös minus variable Kosten.</w:t></w:r></w:p></w:body></w:document>`;
    const sections = groupParagraphs(docxXmlToParagraphs(xml));
    expect(sections.map((s) => s.label)).toEqual(["Kostenrechnung", "Deckungsbeitrag"]);
    expect(sections[0].text).toContain("Fixkosten sind unabhängig von der Menge.");
  });

  it("liest echte PPTX- und DOCX-Container (ZIP) in Folienreihenfolge", async () => {
    const pptx = new JSZip();
    // absichtlich ungeordnet und zweistellig, um die numerische Sortierung zu prüfen
    for (const n of [10, 2, 1]) pptx.file(`ppt/slides/slide${n}.xml`, `<p:sld><a:p><a:r><a:t>Inhalt ${n}</a:t></a:r></a:p></p:sld>`);
    const slides = await extractPptx(await pptx.generateAsync({ type: "uint8array" }));
    expect(slides.map((s) => s.label)).toEqual(["Folie 1", "Folie 2", "Folie 10"]);

    const docx = new JSZip();
    docx.file("word/document.xml", `<w:document><w:body><w:p><w:r><w:t>Ein Absatz.</w:t></w:r></w:p></w:body></w:document>`);
    const sections = await extractDocx(await docx.generateAsync({ type: "uint8array" }));
    expect(sections[0].text).toBe("Ein Absatz.");
  });

  it("fügt in PDFs umbrochene Zeilen wieder zusammen, Überschriften bleiben getrennt", () => {
    const text = "ERP-Systeme – Einführung\nEin ERP-System ist eine integrierte Software zur Planung und Steuerung aller\nRessourcen eines Unternehmens.\nERP steht für Enterprise Resource Planning.";
    expect(mergeWrappedLines(text).split("\n")).toEqual([
      "ERP-Systeme – Einführung",
      "Ein ERP-System ist eine integrierte Software zur Planung und Steuerung aller Ressourcen eines Unternehmens.",
      "ERP steht für Enterprise Resource Planning.",
    ]);
  });

  it("teilt Markdown an Überschriften und kürzt am Abschnittsende", () => {
    const s = splitPlainText("# Bilanz\n\nAktiva sind Vermögenswerte.\n\n# GuV\n\nErträge minus Aufwendungen.");
    expect(s.map((x) => x.label)).toEqual(["Bilanz", "GuV"]);
    const big = Array.from({ length: 10 }, (_, i) => ({ label: `Seite ${i + 1}`, text: "x".repeat(1000) }));
    const limited = limitSections(big, 3500);
    expect(limited.truncated).toBe(true);
    expect(limited.sections.map((x) => x.label)).toEqual(["Seite 1", "Seite 2", "Seite 3", "Seite 4"]);
  });

  it("leitet Themennamen aus Dateinamen ab", () => {
    expect(topicNameFromFile("03_VL_ERP-Systeme.pptx")).toBe("ERP-Systeme");
    expect(topicNameFromFile("Kapitel 4 - Kostenrechnung.pdf")).toBe("Kostenrechnung");
    expect(topicNameFromFile("Vorlesungsskript Statistik.docx")).toBe("Vorlesungsskript Statistik");
  });

  it("schickt der KI Folientitel getrennt vom Inhalt und validiert Lernzettel-Anfragen", () => {
    const picked = sectionsForAi(doc.sections);
    expect(picked[0]).toEqual({ label: "Folie 1", title: "ERP-Systeme – Einführung", text: expect.not.stringContaining("Einführung\n") });
    expect(StudyNotesRequestSchema.safeParse({ subject: "WI", topic: "ERP", documentName: "VL.pptx", sections: picked }).success).toBe(true);
    expect(StudyNotesRequestSchema.safeParse({ subject: "WI", topic: "ERP", documentName: "VL.pptx", sections: [] }).success).toBe(false);
    expect(StudyNotesSchema.safeParse({ title: "x", overview: "y", sections: [], keyTerms: [], selfTest: [], examTips: [] }).success).toBe(true);
  });

  it("verteilt das KI-Budget über das ganze Dokument", () => {
    const big = Array.from({ length: 100 }, (_, i) => ({ label: `Seite ${i + 1}`, text: "y".repeat(1500) }));
    const picked = sectionsForAi(big, 30_000);
    expect(picked.reduce((n, s) => n + s.text.length, 0)).toBeLessThanOrEqual(30_000);
    expect(Number(picked[picked.length - 1].label.split(" ")[1])).toBeGreaterThan(80);
  });
});

describe("Textqualität", () => {
  it("erkennt vollständige Aussagen", () => {
    for (const s of [
      "Ein ERP-System ist eine integrierte Software zur Planung und Steuerung aller Ressourcen eines Unternehmens.",
      "Die Materialwirtschaft plant Beschaffung und Lagerbestände auf Basis der Bedarfe.",
      "Prozessintegration verbindet Arbeitsschritte über Abteilungsgrenzen hinweg.",
      "Viele Unternehmen nutzen Standardsoftware statt Eigenentwicklungen.",
      "Bewegungsdaten entstehen bei jedem Geschäftsvorfall, z. B. bei einer Bestellung.",
    ]) expect(checkStatement(s), s).toEqual({ ok: true });
  });

  it("verwirft Überschriften, Stichpunkte und abgebrochene Sätze", () => {
    for (const s of [
      "Vorteile und Nachteile der Datenintegration im Unternehmen",
      "Hohe Kosten für Lizenzen und Beratung der Stammdaten",
      "Lange Projektlaufzeiten bei der Einführung von ERP-Systemen.",
      "Die Materialwirtschaft greift auf Stammdaten zu, wenn",
      "und die Fakturierung erzeugt einen Beleg in der Buchhaltung.",
      "Widerstände der Mitarbeiter gegen neue Prozesse → Schulungen",
      "Welche Vorteile bietet ein integriertes ERP-System für Unternehmen?",
      "Agenda: Einführung, Module, Integration und Stammdaten der Systeme",
      "Typische Module sind Finanzbuchhaltung, Materialwirtschaft, Vertrieb …",
      "Die Kosten (Lizenzen, Beratung, Schulung werden oft unterschätzt.",
      "Durch geteilte Point-of-Sale-Daten sinken Schwankungen deutlich, wenn",
      "Durch geteilte Point-of-Sale-Daten sinken die Schwankungen deutlich bei der",
    ]) expect(checkStatement(s).ok, s).toBe(false);
    expect(checkStatement("Der Vertrieb erfasst Kundenaufträge und stößt die Auslieferung an").ok).toBe(true);
    expect(isCompleteStatement("Stammdaten sind langfristig gültige Daten wie Kunden.", "Stammdaten sind langfristig gültige Daten wie Kunden")).toBe(false);
  });

  it("trennt Abkürzungen nicht als Satzende ab", () => {
    expect(splitSentences("Bewegungsdaten entstehen z. B. bei einer Bestellung. Sie verweisen auf Stammdaten.")).toEqual([
      "Bewegungsdaten entstehen z. B. bei einer Bestellung.",
      "Sie verweisen auf Stammdaten.",
    ]);
    expect(splitSentences("Die 1. Normalform verlangt atomare Werte.")).toEqual(["Die 1. Normalform verlangt atomare Werte."]);
  });

  it("liest Folientitel aus dem Titel-Platzhalter getrennt vom Inhalt", () => {
    const xml = `<p:sld><p:cSld><p:spTree>
      <p:sp><p:nvSpPr><p:cNvPr id="2" name="Titel 1"/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Module eines ERP-Systems</a:t></a:r></a:p></p:txBody></p:sp>
      <p:sp><p:nvSpPr><p:cNvPr id="3" name="Inhalt 2"/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Der Vertrieb erfasst</a:t></a:r><a:br/><a:r><a:t>Kundenaufträge.</a:t></a:r></a:p></p:txBody></p:sp>
    </p:spTree></p:cSld></p:sld>`;
    expect(slideXmlToSection(xml)).toEqual({ title: "Module eines ERP-Systems", text: "Der Vertrieb erfasst Kundenaufträge." });
  });

  it("erkennt die erste Zeile älterer Uploads als Überschrift", () => {
    expect(sectionHeading({ text: "Stammdaten und Bewegungsdaten\nStammdaten sind langfristig gültig." }).title).toBe("Stammdaten und Bewegungsdaten");
    expect(sectionHeading({ text: "Stammdaten sind langfristig gültige Daten wie Kunden und Lieferanten.\nNoch ein Satz." }).title).toBeUndefined();
  });
});

describe("Lokaler Fragengenerator", () => {
  it("findet Fachbegriffe und vollständige Sätze", () => {
    const terms = extractKeyTerms(doc.sections.flatMap((s) => splitSentences(s.text)));
    expect(terms).toEqual(expect.arrayContaining(["Stammdaten", "Bewegungsdaten", "ERP"]));
    expect(terms).not.toContain("Unternehmens");
  });

  it("erzeugt gültige, belegte Fragen aller Typen in gewünschter Anzahl", () => {
    const qs = generateDocumentQuestions(doc, { count: 10, difficulty: "mixed" });
    expect(qs.length).toBe(10);
    for (const q of qs) {
      expect(isStructurallyValid({ type: q.type, options: q.options, correct: q.correct, sampleAnswer: q.sampleAnswer ?? "" })).toBe(true);
      expect(q.source).toBe("document");
      expect(q.documentId).toBe("doc-1");
      expect(q.sourceRef).toMatch(/^Folie \d$/);
    }
    expect(new Set(qs.map((q) => q.type)).size).toBeGreaterThanOrEqual(3);
  });

  it("Lückentext: die richtige Option ergänzt den Originalsatz exakt", () => {
    const original = doc.sections.flatMap((s) => splitSentences(s.text));
    for (let run = 0; run < 5; run++) {
      for (const q of generateDocumentQuestions(doc, { count: 10, difficulty: "mixed" }).filter((x) => x.type === "single")) {
        const cloze = q.text.split("\n")[1].slice(1, -1);
        const filled = cloze.replace(/_____/g, q.options[q.correct[0]]);
        expect(original.map((s) => (/[.!?]$/.test(s) ? s : `${s}.`))).toContain(filled);
      }
    }
  });

  it("fragt nie Folientitel oder Satzfragmente ab", () => {
    const messy: StudyDocument = {
      ...doc,
      sections: [
        ...doc.sections,
        { label: "Folie 6", text: "Agenda\nEinführung in ERP-Systeme und Stammdaten\nVorteile und Nachteile der Datenintegration" },
        { label: "Folie 7", title: "Herausforderungen bei der ERP-Einführung", text: "Hohe Kosten für Lizenzen und Beratung der Stammdaten\nLange Projektlaufzeiten bei der Einführung von ERP-Systemen\nDie Materialwirtschaft greift auf Stammdaten zu, wenn\nWiderstände der Mitarbeiter gegen neue Prozesse →  Schulungen" },
      ],
    };
    const bad = ["Agenda", "Einführung in ERP-Systeme", "Vorteile und Nachteile", "Herausforderungen bei", "Hohe Kosten", "Lange Projektlaufzeiten", "zu, wenn", "Widerstände", "Module eines", "Order-to-Cash\n", "Stammdaten und Bewegungsdaten“"];
    for (let run = 0; run < 5; run++) {
      const qs = generateDocumentQuestions(messy, { count: 15, difficulty: "mixed" });
      const all = qs.map((q) => [q.text, ...q.options].join("\n")).join("\n");
      for (const b of bad) expect(all).not.toContain(b);
    }
  });

  it("erstellt lokal einen gegliederten Lernzettel ohne Agenda und mit Definitionen", () => {
    const withAgenda: StudyDocument = {
      ...doc,
      sections: [{ label: "Folie 0", title: "Agenda", text: "Einführung\nModule\nIntegration" }, ...doc.sections],
    };
    const n = buildLocalStudyNotes(withAgenda);
    expect(n.sections.map((s) => s.heading)).toEqual(SLIDES.map(([t]) => t));
    expect(n.sections[0].sourceRef).toBe("Folie 1");
    for (const s of n.sections) expect(s.points.length).toBeGreaterThan(0);
    expect(n.keyTerms.map((k) => k.term)).toEqual(expect.arrayContaining(["ERP-System"]));
    expect(n.selfTest.length).toBeGreaterThan(0);
    const md = notesToMarkdown({ ...n, id: "n", documentId: doc.id, subjectId: "s", topicId: "t", docName: doc.name, source: "local", createdAt: new Date().toISOString() });
    expect(md).toContain("## Module eines ERP-Systems");
    expect(md).toContain("| ERP-System |");
  });

  it("vermeidet bereits vorhandene Fragen", () => {
    const first = generateDocumentQuestions(doc, { count: 5, difficulty: "mixed" });
    const second = generateDocumentQuestions(doc, { count: 5, difficulty: "mixed", existingTexts: new Set(first.map((q) => q.text)) });
    expect(second.some((q) => first.some((f) => f.text === q.text))).toBe(false);
  });
});
