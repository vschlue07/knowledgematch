import { describe, expect, it } from "vitest";
import { createRateLimiter, envInt, limitMessage } from "../server/rateLimit";
import { backupIsStale, buildBackup, parseBackup } from "../src/lib/backup";
import { buildDemoData } from "../src/data/demo";
import type { BackupData } from "../src/store";

describe("KI-Rate-Limit", () => {
  it("begrenzt pro IP und Stunde und gibt danach wieder frei", () => {
    let t = 0;
    const rl = createRateLimiter({ perIpPerHour: 3, globalPerDay: 100, now: () => t });
    expect([1, 2, 3].map(() => rl.check("a").ok)).toEqual([true, true, true]);
    const blocked = rl.check("a");
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.scope).toBe("ip");
      expect(blocked.retryAfterSec).toBe(3600);
      expect(limitMessage(blocked)).toContain("60 Min.");
    }
    // Andere Besucher sind nicht betroffen
    expect(rl.check("b").ok).toBe(true);
    t = 3_600_001;
    expect(rl.check("a").ok).toBe(true);
  });

  it("begrenzt alle Besucher zusammen pro Tag", () => {
    let t = 0;
    const rl = createRateLimiter({ perIpPerHour: 0, globalPerDay: 2, now: () => t });
    expect(rl.check("a").ok).toBe(true);
    expect(rl.check("b").ok).toBe(true);
    const r = rl.check("c");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.scope).toBe("global");
    t = 24 * 3_600_000 + 1;
    expect(rl.check("c").ok).toBe(true);
  });

  it("liest Grenzwerte robust aus Umgebungsvariablen", () => {
    expect(envInt(undefined, 40)).toBe(40);
    expect(envInt("", 40)).toBe(40);
    expect(envInt("abc", 40)).toBe(40);
    expect(envInt("-5", 40)).toBe(40);
    expect(envInt("0", 40)).toBe(0);
    expect(envInt("12", 40)).toBe(12);
  });
});

describe("Datensicherung", () => {
  const demo = buildDemoData();
  const data: BackupData = {
    mode: "personal",
    user: demo.user,
    subjects: demo.subjects,
    topics: demo.topics,
    questions: [],
    documents: [{ id: "doc1", subjectId: demo.subjects[0].id, topicId: demo.topics[0].id, name: "VL1.pdf", fileType: "pdf", sizeBytes: 100, sections: [{ label: "Seite 1", text: "Inhalt" }], charCount: 6, truncated: false, createdAt: new Date().toISOString() }],
    studyNotes: [
      {
        id: "n1", documentId: "doc1", subjectId: demo.subjects[0].id, topicId: demo.topics[0].id, docName: "VL1.pdf", source: "ai", title: "Lernzettel",
        overview: "Überblick", sections: [{ heading: "A", points: ["Satz."], sourceRef: "Seite 1" }], keyTerms: [], selfTest: [], examTips: [], createdAt: new Date().toISOString(),
      },
    ],
    sessions: demo.sessions,
    answers: demo.answers,
    settings: { aiEnabled: true, notifications: { dailyReminder: true, weeklyReport: false, examAlerts: true } },
    coachMessages: [],
  };

  it("übersteht Export und Import verlustfrei", () => {
    const file = JSON.stringify(buildBackup(data, new Date("2026-12-07T10:00:00Z")));
    const back = parseBackup(file);
    expect(back.exportedAt).toBe("2026-12-07T10:00:00.000Z");
    expect(back.data).toEqual(data);
  });

  it("liest ältere Sicherungen ohne Lernzettel", () => {
    const { studyNotes: _omit, ...old } = data;
    const back = parseBackup(JSON.stringify(buildBackup(old as BackupData)));
    expect(back.data.studyNotes).toEqual([]);
  });

  it("lehnt fremde, beschädigte und neuere Dateien mit klarer Meldung ab", () => {
    expect(() => parseBackup("kein json")).toThrow("kein JSON");
    expect(() => parseBackup(JSON.stringify({ hello: 1 }))).toThrow("keine KnowledgeMatch-Sicherung");
    expect(() => parseBackup(JSON.stringify({ ...buildBackup(data), version: 99 }))).toThrow("neueren App-Version");
    const broken = buildBackup(data) as { data: Partial<BackupData> };
    delete broken.data.subjects;
    expect(() => parseBackup(JSON.stringify(broken))).toThrow("unvollständig");
  });

  it("erinnert nach einer Woche ohne Sicherung", () => {
    const now = Date.parse("2026-12-20T00:00:00Z");
    expect(backupIsStale(null, now)).toBe(true);
    expect(backupIsStale("2026-12-19T00:00:00Z", now)).toBe(false);
    expect(backupIsStale("2026-12-10T00:00:00Z", now)).toBe(true);
  });
});
