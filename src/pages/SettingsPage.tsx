import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod/v4";
import { useNavigate } from "react-router-dom";
import { Bell, Bot, Database, LogOut, RotateCcw, Save, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/store";
import { checkAiHealth } from "@/lib/ai";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Badge, FieldError, Input, Label, Select, Switch, Textarea } from "@/components/ui/misc";
import { PageHeader } from "@/components/common";
import { BackupExportButton, BackupImportButton } from "@/components/Backup";
import { HelpTip } from "@/components/HelpTip";
import { fmtDateTime } from "@/lib/utils";

const schema = z.object({
  name: z.string().trim().min(2, "Mindestens 2 Zeichen").max(60),
  degreeProgram: z.string().trim().min(2, "Bitte angeben").max(80),
  semester: z.coerce.number().int().min(1, "Mindestens 1").max(20, "Maximal 20"),
  university: z.string().trim().max(100).optional(),
  learningGoals: z.string().trim().max(500, "Maximal 500 Zeichen").optional(),
  preferredDifficulty: z.enum(["easy", "medium", "hard", "mixed"]),
});

export default function SettingsPage() {
  const user = useStore((s) => s.user);
  const settings = useStore((s) => s.settings);
  const mode = useStore((s) => s.mode);
  const lastBackupAt = useStore((s) => s.lastBackupAt);
  const { updateUser, updateSettings, resetData, logout } = useStore.getState();
  const navigate = useNavigate();
  const [health, setHealth] = useState<{ ai: boolean; model: string | null } | null>(null);
  useEffect(() => {
    checkAiHealth(true).then(setHealth);
  }, []);

  const { register, handleSubmit, formState, reset } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: user.name, degreeProgram: user.degreeProgram, semester: user.semester, university: user.university ?? "", learningGoals: user.learningGoals ?? "", preferredDifficulty: user.preferredDifficulty },
  });

  return (
    <>
      <PageHeader title="Einstellungen" description="Profil, KI-Funktionen, Benachrichtigungen und Daten." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><UserRound className="h-4 w-4 text-accent" /> Profil</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={handleSubmit((v) => {
                updateUser({ ...v, university: v.university || undefined, learningGoals: v.learningGoals || undefined });
                reset(v);
                toast.success("Profil gespeichert");
              })}
            >
              <div className="space-y-1.5">
                <Label htmlFor="p-name">Name</Label>
                <Input id="p-name" {...register("name")} />
                <FieldError message={formState.errors.name?.message} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-uni">Universität (optional)</Label>
                <Input id="p-uni" {...register("university")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-degree">Studiengang</Label>
                <Input id="p-degree" {...register("degreeProgram")} />
                <FieldError message={formState.errors.degreeProgram?.message} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="p-sem">Semester</Label>
                  <Input id="p-sem" type="number" min={1} max={20} {...register("semester")} />
                  <FieldError message={formState.errors.semester?.message} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-diff">Bevorzugte Schwierigkeit</Label>
                  <Select id="p-diff" {...register("preferredDifficulty")}>
                    <option value="easy">Einfach</option>
                    <option value="medium">Mittel</option>
                    <option value="hard">Schwer</option>
                    <option value="mixed">Gemischt</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="p-goals">Lernziele</Label>
                <Textarea id="p-goals" rows={3} placeholder="z. B. Alle Prüfungen mit mindestens 2,0 bestehen" {...register("learningGoals")} />
                <FieldError message={formState.errors.learningGoals?.message} />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" disabled={!formState.isDirty}><Save /> Speichern</Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Bot className="h-4 w-4 text-accent" /> KI-Funktionen <HelpTip topic="aiData" /></CardTitle>
              <CardDescription>Fragengenerierung, Freitextbewertung, Erklärungen, Lerncoach</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <SettingRow label="KI-Funktionen aktivieren" hint="Ohne KI werden Demo-Inhalte und lokale Logik verwendet.">
                <Switch checked={settings.aiEnabled} onCheckedChange={(v) => { updateSettings({ aiEnabled: v }); toast.success(v ? "KI-Funktionen aktiviert" : "KI-Funktionen deaktiviert"); }} />
              </SettingRow>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-600">Server-Status</span>
                {health === null ? <Badge>wird geprüft…</Badge> : health.ai ? <Badge variant="good" className="min-w-0 whitespace-normal">Claude verbunden ({health.model})</Badge> : <Badge variant="warn" className="min-w-0 whitespace-normal">Kein API-Schlüssel – Demo-Fallback</Badge>}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Bell className="h-4 w-4 text-accent" /> Benachrichtigungen</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
              {([
                ["dailyReminder", "Tägliche Lernerinnerung", "Erinnert dich an deine geplante Lerneinheit."],
                ["weeklyReport", "Wöchentlicher Lernbericht", "Zusammenfassung deines Fortschritts."],
                ["examAlerts", "Prüfungswarnungen", "Hinweis, wenn vor einer Prüfung kritische Lücken bestehen."],
              ] as const).map(([key, label, hint]) => (
                <SettingRow key={key} label={label} hint={hint}>
                  <Switch checked={settings.notifications[key]} onCheckedChange={(v) => updateSettings({ notifications: { ...settings.notifications, [key]: v } })} />
                </SettingRow>
              ))}
              <p className="text-xs text-slate-400">Im Prototyp werden die Präferenzen gespeichert; der Versand erfolgt erst mit Backend-Anbindung.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Database className="h-4 w-4 text-accent" /> Daten & Konto</CardTitle>
              <CardDescription>{mode === "demo" ? "Demo-Modus mit Beispieldaten." : "Eigenes Profil ohne Konto."}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                <p>
                  Alle Daten – auch hochgeladene Unterlagen – liegen <span className="font-medium text-slate-800">nur in diesem Browser</span>. Beim Löschen des Browserverlaufs oder auf einem anderen Gerät sind sie nicht verfügbar.
                </p>
                <p className="mt-1.5 text-slate-500">{lastBackupAt ? `Letzte Sicherung: ${fmtDateTime(lastBackupAt)}` : "Noch keine Sicherung erstellt."}</p>
              </div>
              <BackupExportButton variant="outline" className="w-full justify-start" />
              <BackupImportButton variant="outline" className="w-full justify-start" />
              <ConfirmDialog
                trigger={<Button variant="outline" className="w-full justify-start"><RotateCcw /> {mode === "demo" ? "Demo-Daten zurücksetzen" : "Alle Daten löschen"}</Button>}
                title={mode === "demo" ? "Demo zurücksetzen?" : "Alle Daten löschen?"}
                description={mode === "demo" ? "Alle Änderungen und neuen Quizergebnisse werden verworfen. Der ursprüngliche Demo-Datensatz von Alex Müller wird wiederhergestellt." : "Alle Fächer, Themen, Unterlagen und Ergebnisse werden aus diesem Browser gelöscht. Wiederherstellen lässt sich das nur mit einer Sicherungsdatei."}
                confirmLabel="Zurücksetzen"
                destructive
                onConfirm={() => { resetData(); toast.success("Daten zurückgesetzt"); navigate("/"); }}
              />
              <Button variant="ghost" className="w-full justify-start text-slate-600" onClick={() => { logout(); toast("Abgemeldet", { description: "Deine Daten bleiben auf diesem Gerät gespeichert." }); navigate("/"); }}>
                <LogOut /> Abmelden
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function SettingRow({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="font-medium text-slate-800">{label}</div>
        <div className="text-xs text-slate-500">{hint}</div>
      </div>
      {children}
    </div>
  );
}
