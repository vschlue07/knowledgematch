// Datensicherung: Alle Lerndaten liegen nur im Browser. Hier werden sie als JSON-Datei
// exportiert und wieder eingelesen (z. B. nach Browserwechsel oder gelöschtem Verlauf).
import { z } from "zod/v4";
import type { BackupData } from "@/store";

export const BACKUP_APP = "knowledgematch";
export const BACKUP_VERSION = 1;
/** Wie lange eine Sicherung als „aktuell“ gilt, bevor erinnert wird. */
export const BACKUP_REMINDER_DAYS = 7;

const withId = z.object({ id: z.string().min(1) }).passthrough();

const BackupFileSchema = z.object({
  app: z.literal(BACKUP_APP),
  version: z.number().int().min(1).max(BACKUP_VERSION),
  exportedAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Ungültiges Datum"),
  data: z.object({
    mode: z.enum(["demo", "personal"]),
    user: z.object({ id: z.string(), name: z.string().min(1) }).passthrough(),
    subjects: z.array(withId.extend({ name: z.string() })),
    topics: z.array(withId.extend({ subjectId: z.string(), name: z.string() })),
    questions: z.array(withId.extend({ topicId: z.string(), type: z.string() })),
    documents: z
      .array(withId.extend({ topicId: z.string(), sections: z.array(z.object({ label: z.string(), title: z.string().optional(), text: z.string() })) }))
      .default([]),
    studyNotes: z
      .array(withId.extend({ documentId: z.string(), topicId: z.string(), title: z.string(), sections: z.array(z.object({ heading: z.string(), points: z.array(z.string()) }).passthrough()) }))
      .default([]),
    sessions: z.array(withId.extend({ subjectId: z.string() })),
    answers: z.array(withId.extend({ sessionId: z.string(), topicId: z.string() })),
    settings: z.object({ aiEnabled: z.boolean() }).passthrough(),
    coachMessages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() })).default([]),
  }),
});

export function buildBackup(data: BackupData, now = new Date()) {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

export function backupFileName(now = new Date()) {
  const d = now.toISOString().slice(0, 10);
  return `knowledgematch-sicherung-${d}.json`;
}

/** Prüft eine eingelesene Sicherungsdatei. Wirft eine verständliche Fehlermeldung. */
export function parseBackup(text: string): { data: BackupData; exportedAt: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("Die Datei ist keine gültige Sicherung (kein JSON).");
  }
  if (!json || typeof json !== "object" || (json as { app?: unknown }).app !== BACKUP_APP) {
    throw new Error("Die Datei ist keine KnowledgeMatch-Sicherung.");
  }
  const version = (json as { version?: unknown }).version;
  if (typeof version === "number" && version > BACKUP_VERSION) {
    throw new Error("Die Sicherung stammt aus einer neueren App-Version.");
  }
  const parsed = BackupFileSchema.safeParse(json);
  if (!parsed.success) throw new Error("Die Sicherung ist unvollständig oder beschädigt.");
  // Die Felder wurden strukturell geprüft; Detailtypen stammen aus unserem eigenen Export.
  return { data: parsed.data.data as unknown as BackupData, exportedAt: parsed.data.exportedAt };
}

export function downloadBackup(data: BackupData) {
  const now = new Date();
  const blob = new Blob([JSON.stringify(buildBackup(data, now))], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = backupFileName(now);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Bittet den Browser, die lokalen Daten nicht automatisch zu löschen (z. B. bei Speicherknappheit). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export function backupIsStale(lastBackupAt: string | null, now = Date.now()) {
  if (!lastBackupAt) return true;
  return now - Date.parse(lastBackupAt) > BACKUP_REMINDER_DAYS * 86_400_000;
}
