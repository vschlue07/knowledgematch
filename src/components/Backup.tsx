import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { useStore, type BackupData } from "@/store";
import { downloadBackup, parseBackup, requestPersistentStorage } from "@/lib/backup";
import { fmtDate } from "@/lib/utils";
import { Button, type ButtonProps } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";

export function currentBackupData(): BackupData {
  const s = useStore.getState();
  return {
    mode: s.mode,
    user: s.user,
    subjects: s.subjects,
    topics: s.topics,
    questions: s.questions,
    documents: s.documents,
    studyNotes: s.studyNotes,
    sessions: s.sessions,
    answers: s.answers,
    settings: s.settings,
    coachMessages: s.coachMessages,
  };
}

export function exportBackup() {
  downloadBackup(currentBackupData());
  useStore.getState().markBackup();
  toast.success("Sicherung heruntergeladen", { description: "Bewahre die Datei gut auf – damit kannst du deine Daten auf jedem Gerät wiederherstellen." });
}

export function BackupExportButton({ children, ...props }: ButtonProps) {
  return (
    <Button {...props} onClick={exportBackup}>
      {children ?? (
        <>
          <Download /> Daten sichern
        </>
      )}
    </Button>
  );
}

/** Liest eine Sicherungsdatei ein. Vorhandene Daten werden erst nach Bestätigung ersetzt. */
export function BackupImportButton({ children, ...props }: ButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [pending, setPending] = useState<ReturnType<typeof parseBackup> | null>(null);
  const hasData = useStore((s) => s.subjects.length > 0 || s.sessions.length > 0);

  const apply = (b: ReturnType<typeof parseBackup>) => {
    useStore.getState().restoreBackup(b.data, b.exportedAt);
    void requestPersistentStorage();
    toast.success("Sicherung wiederhergestellt", { description: `Stand vom ${fmtDate(b.exportedAt)} · ${b.data.subjects.length} Fächer` });
    navigate("/");
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 50 * 1024 * 1024) throw new Error("Die Datei ist zu groß für eine Sicherung.");
      const b = parseBackup(await file.text());
      if (hasData) setPending(b);
      else apply(b);
    } catch (e) {
      toast.error("Wiederherstellen fehlgeschlagen", { description: (e as Error).message });
    } finally {
      if (input.current) input.current.value = "";
    }
  };

  return (
    <>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => onFile(e.target.files?.[0])} />
      <Button {...props} onClick={() => input.current?.click()}>
        {children ?? (
          <>
            <Upload /> Sicherung wiederherstellen
          </>
        )}
      </Button>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
        title="Aktuelle Daten ersetzen?"
        description={`Die Sicherung vom ${pending ? fmtDate(pending.exportedAt) : ""} ersetzt alle Fächer, Unterlagen und Ergebnisse, die gerade in diesem Browser gespeichert sind.`}
        confirmLabel="Ersetzen"
        destructive
        onConfirm={() => pending && apply(pending)}
      />
    </>
  );
}
