import { describe, expect, it } from "vitest";
import { computeTopicKnowledge, gradeChoice, gradeTextByKeywords, statusFromScore, type AnswerLike } from "../shared/knowledge";
import { buildDemoData, DEMO_SUBJECTS } from "../src/data/demo";
import { CATALOG } from "../src/data/catalog";
import { isStructurallyValid } from "../shared/schemas";

const now = Date.parse("2026-12-07T12:00:00Z");
const ans = (credit: number, daysAgo = 0, difficulty: AnswerLike["difficulty"] = "medium"): AnswerLike => ({
  topicId: "t",
  difficulty,
  credit,
  isCorrect: credit === 1,
  createdAt: new Date(now - daysAgo * 86_400_000).toISOString(),
  kind: "quiz",
});

describe("Wissensberechnung", () => {
  it("liefert null ohne Daten", () => {
    const k = computeTopicKnowledge("t", [], now);
    expect(k.score).toBeNull();
    expect(k.status).toBe("untested");
  });

  it("führt nach zwei richtigen Antworten NICHT zu 100 %", () => {
    const k = computeTopicKnowledge("t", [ans(1), ans(1)], now);
    expect(k.score).toBe(75);
    expect(k.confidence).toBe("low");
  });

  it("nähert sich bei vielen richtigen Antworten 100 % und wird belastbar", () => {
    const k = computeTopicKnowledge("t", Array.from({ length: 20 }, () => ans(1)), now);
    expect(k.score).toBeGreaterThanOrEqual(90);
    expect(k.confidence).toBe("high");
  });

  it("gewichtet aktuelle Ergebnisse stärker als alte", () => {
    const oldWrongNewRight = [...Array(5).fill(0).map(() => ans(0, 120)), ...Array(5).fill(0).map(() => ans(1, 1))];
    const oldRightNewWrong = [...Array(5).fill(0).map(() => ans(1, 120)), ...Array(5).fill(0).map(() => ans(0, 1))];
    expect(computeTopicKnowledge("t", oldWrongNewRight, now).score!).toBeGreaterThan(computeTopicKnowledge("t", oldRightNewWrong, now).score!);
  });

  it("gewichtet schwere Fragen stärker", () => {
    const hardRight = [ans(1, 0, "hard"), ans(0, 0, "easy")];
    const easyRight = [ans(1, 0, "easy"), ans(0, 0, "hard")];
    expect(computeTopicKnowledge("t", hardRight, now).score!).toBeGreaterThan(computeTopicKnowledge("t", easyRight, now).score!);
  });

  it("ordnet Status korrekt zu", () => {
    expect(statusFromScore(80)).toBe("very_good");
    expect(statusFromScore(79)).toBe("good");
    expect(statusFromScore(65)).toBe("good");
    expect(statusFromScore(64)).toBe("needs_work");
    expect(statusFromScore(45)).toBe("needs_work");
    expect(statusFromScore(44)).toBe("critical");
  });
});

describe("Antwortbewertung", () => {
  it("bewertet Single Choice deterministisch", () => {
    expect(gradeChoice([1], [1], "single")).toEqual({ credit: 1, isCorrect: true });
    expect(gradeChoice([1], [2], "single")).toEqual({ credit: 0, isCorrect: false });
    expect(gradeChoice([1], null, "single")).toEqual({ credit: 0, isCorrect: false });
  });
  it("vergibt Teilpunkte bei Mehrfachauswahl und bestraft falsche Kreuze", () => {
    expect(gradeChoice([0, 1, 3], [0, 1, 3], "multiple")).toEqual({ credit: 1, isCorrect: true });
    expect(gradeChoice([0, 1, 3], [0, 1], "multiple").credit).toBeCloseTo(0.67, 2);
    expect(gradeChoice([0, 1, 3], [0, 1, 2], "multiple").credit).toBeCloseTo(0.33, 2);
    expect(gradeChoice([0, 1, 3], [0, 1, 2, 3], "multiple").isCorrect).toBe(false);
  });
  it("bewertet Freitext über Schlüsselbegriffe", () => {
    const r = gradeTextByKeywords("Man sortiert die Werte und nimmt den Durchschnitt der beiden mittleren Werte", [
      ["sortier"],
      ["beiden mittleren"],
      ["durchschnitt"],
    ]);
    expect(r.credit).toBe(1);
    expect(gradeTextByKeywords("", [["x"]]).credit).toBe(0);
    // Flektierte Formen werden erkannt ("absoluten Häufigkeit" ↔ "absolute haeufigkeit").
    expect(
      gradeTextByKeywords("Anteil der absoluten Häufigkeit an allen Beobachtungen", [["absolute haeufigkeit"]]).credit,
    ).toBe(1);
  });
});

describe("Demo-Datensatz", () => {
  const data = buildDemoData(now);
  const like = data.answers.map((a) => ({ ...a, kind: "quiz" as const }));
  for (const s of DEMO_SUBJECTS) {
    for (const t of s.topics) {
      it(`${t.name} ergibt ${t.target} %`, () => {
        expect(computeTopicKnowledge(t.id, like, now).score).toBe(t.target);
      });
    }
  }
  it("enthält konsistente Sitzungen", () => {
    for (const sess of data.sessions) {
      const own = data.answers.filter((a) => a.sessionId === sess.id);
      expect(own.length).toBe(sess.totalQuestions);
      expect(sess.correctAnswers).toBe(own.filter((a) => a.isCorrect).length);
    }
  });
});

describe("Fragenkatalog", () => {
  it("ist strukturell gültig", () => {
    for (const q of CATALOG) {
      const ok = isStructurallyValid({
        type: q.type,
        difficulty: q.difficulty,
        topic: q.topicId,
        text: q.text,
        options: q.options,
        correct: q.correct,
        sampleAnswer: q.sampleAnswer ?? "",
        keywords: [],
        explanation: q.explanation,
        commonMistakes: q.commonMistakes,
      });
      expect(ok, q.id).toBe(true);
    }
  });
  it("hat genug Normalisierungsfragen für Übung + Verständnistest", () => {
    expect(CATALOG.filter((q) => q.topicId === "t-wi-norm").length).toBeGreaterThanOrEqual(10);
  });
});
