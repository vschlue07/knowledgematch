import { Link } from "react-router-dom";
import { ArrowRight, Check, HardDrive, X } from "lucide-react";
import { useStore } from "@/store";
import { backupIsStale } from "@/lib/backup";
import { fmtDate, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BackupExportButton } from "@/components/Backup";

/** Checkliste für neue Nutzer mit eigenem Profil: führt in vier Schritten zum ersten Quiz und zur ersten Sicherung. */
export function GettingStarted() {
  const mode = useStore((s) => s.mode);
  const dismissed = useStore((s) => s.onboardingDismissed);
  const subjects = useStore((s) => s.subjects);
  const topicCount = useStore((s) => s.topics.length);
  const sessionCount = useStore((s) => s.sessions.length);
  const lastBackupAt = useStore((s) => s.lastBackupAt);
  if (mode !== "personal" || dismissed) return null;

  const first = subjects[0];
  const steps = [
    {
      done: subjects.length > 0,
      title: "Fach anlegen",
      text: "Zum Beispiel „Statistik“, gern mit Prüfungstermin.",
      action: <Button size="sm" asChild><Link to="/faecher?neu=1">Fach anlegen</Link></Button>,
    },
    {
      done: topicCount > 0,
      title: "Folien oder Skript hochladen",
      text: "Daraus entstehen Themen und Quizfragen. Alternativ Themen von Hand anlegen.",
      action: first ? <Button size="sm" asChild><Link to={`/faecher/${first.id}`}>Unterlagen hochladen</Link></Button> : null,
    },
    {
      done: sessionCount > 0,
      title: "Erstes Quiz machen",
      text: "Danach siehst du deinen Wissensstand pro Thema.",
      action: topicCount > 0 ? <Button size="sm" asChild><Link to="/lernen">Quiz starten</Link></Button> : null,
    },
    {
      done: lastBackupAt !== null,
      title: "Daten sichern",
      text: "Deine Daten liegen nur in diesem Browser. Eine Sicherungsdatei schützt vor Verlust.",
      action: <BackupExportButton size="sm" variant="outline" />,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.findIndex((s) => !s.done);
  const allDone = next === -1;

  return (
    <Card className="mb-6 overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-semibold text-slate-900">{allDone ? "Geschafft – du bist startklar!" : "Erste Schritte"}</h2>
          <p className="mt-0.5 text-sm text-slate-500">{doneCount} von {steps.length} erledigt</p>
        </div>
        <Button size="icon" variant="ghost" onClick={() => useStore.getState().dismissOnboarding()} aria-label="Checkliste ausblenden" title="Ausblenden">
          <X />
        </Button>
      </div>
      <div className="h-1 bg-slate-100">
        <div className="h-full bg-accent transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <ol className="divide-y divide-slate-100">
        {steps.map((s, i) => (
          <li key={s.title} className={cn("flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center", i === next && "bg-accent-50/40")}>
            <div className="flex flex-1 items-start gap-3">
              <span
                className={cn(
                  "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  s.done ? "bg-good text-white" : i === next ? "bg-accent text-white" : "bg-slate-100 text-slate-500",
                )}
                aria-hidden
              >
                {s.done ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <div>
                <div className={cn("text-sm font-medium", s.done ? "text-slate-500 line-through" : "text-slate-900")}>
                  {s.title}
                  <span className="sr-only">{s.done ? " (erledigt)" : " (offen)"}</span>
                </div>
                {!s.done && <p className="text-xs text-slate-500">{s.text}</p>}
              </div>
            </div>
            {!s.done && i === next && s.action && <div className="pl-9 sm:pl-0">{s.action}</div>}
          </li>
        ))}
      </ol>
      {allDone && (
        <div className="flex justify-end border-t border-slate-100 px-5 py-3">
          <Button size="sm" variant="ghost" onClick={() => useStore.getState().dismissOnboarding()}>
            Checkliste schließen <ArrowRight />
          </Button>
        </div>
      )}
    </Card>
  );
}

/** Erinnert ans Sichern, wenn es Lernfortschritt gibt und die letzte Sicherung älter als eine Woche ist. */
export function BackupReminder() {
  const mode = useStore((s) => s.mode);
  const dismissed = useStore((s) => s.onboardingDismissed);
  const lastBackupAt = useStore((s) => s.lastBackupAt);
  const latestActivity = useStore((s) => s.sessions.reduce((m, x) => (x.completedAt > m ? x.completedAt : m), ""));
  // Solange die Checkliste sichtbar ist, enthält sie den Sicherungsschritt bereits.
  if (mode !== "personal" || !dismissed || !latestActivity) return null;
  if (!backupIsStale(lastBackupAt) || (lastBackupAt && lastBackupAt >= latestActivity)) return null;
  return (
    <div role="status" className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2 text-amber-800">
        <HardDrive className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {lastBackupAt ? `Deine letzte Sicherung ist vom ${fmtDate(lastBackupAt)}.` : "Du hast deine Daten noch nie gesichert."} Sie liegen nur in diesem Browser – wird der Verlauf gelöscht, sind sie weg.
        </span>
      </p>
      <BackupExportButton size="sm" variant="outline" className="shrink-0" />
    </div>
  );
}
