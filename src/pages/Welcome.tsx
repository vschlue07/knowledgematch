import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod/v4";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, BrainCircuit, FileUp, HardDrive, ListChecks, Sparkles, Target, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/store";
import { requestPersistentStorage } from "@/lib/backup";
import { Logo } from "@/components/layout/AppShell";
import { BackupImportButton } from "@/components/Backup";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/misc";

const schema = z.object({
  name: z.string().trim().min(2, "Bitte gib deinen Namen ein").max(60),
  degreeProgram: z.string().trim().min(2, "Bitte gib deinen Studiengang ein").max(80),
  semester: z.coerce.number().int().min(1, "Mindestens 1").max(20, "Maximal 20"),
});
type FormValues = z.infer<typeof schema>;

export default function Welcome() {
  const startDemo = useStore((s) => s.startDemo);
  const startPersonal = useStore((s) => s.startPersonal);
  const hasData = useStore((s) => s.subjects.length > 0);
  const userName = useStore((s) => s.user.name);
  const mode = useStore((s) => s.mode);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // ?profil=1 öffnet das Formular direkt (z. B. aus dem Demo-Banner)
  const [showForm, setShowForm] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const { register, handleSubmit, formState, setFocus } = useForm<z.input<typeof schema>, unknown, FormValues>({ resolver: zodResolver(schema), defaultValues: { semester: 1 } });

  // Der Parameter kann auch erst nach dem ersten Rendern ankommen (Navigation als Transition).
  const wantsForm = params.get("profil") === "1";
  useEffect(() => {
    if (!wantsForm) return;
    setShowForm(true);
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsForm]);

  useEffect(() => {
    if (!showForm) return;
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setFocus("name");
  }, [showForm, setFocus]);

  const demo = () => {
    startDemo();
    navigate("/");
    toast.success("Demo gestartet", { description: "Du siehst die Beispieldaten von Alex Müller. Probier alles aus – du kannst nichts kaputt machen." });
  };
  const resume = () => {
    useStore.setState({ initialized: true });
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto flex max-w-6xl flex-col px-6 py-8">
        <Logo />
        <div className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-2 lg:py-20">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-200 bg-accent-50 px-3 py-1 text-xs font-medium text-accent-700">
              <Sparkles className="h-3.5 w-3.5" /> KI-gestützte Prüfungsvorbereitung
            </span>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
              Erkenne, was du <span className="text-accent">noch lernen musst</span>.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600">
              Lade deine Vorlesungsfolien hoch, teste dich mit Quizfragen daraus und sieh pro Thema, wo du stehst – damit du deine Lernzeit dort investierst, wo sie wirkt.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {hasData ? (
                <>
                  <Button size="lg" onClick={resume}>
                    Weiter als {userName} <ArrowRight />
                  </Button>
                  <Button size="lg" variant="outline" onClick={demo}>
                    Demo ansehen
                  </Button>
                </>
              ) : (
                <>
                  <Button size="lg" onClick={() => setShowForm(true)}>
                    Mit eigenen Fächern starten <ArrowRight />
                  </Button>
                  <Button size="lg" variant="outline" onClick={demo}>
                    Demo ansehen
                  </Button>
                </>
              )}
            </div>
            <p className="mt-3 text-sm text-slate-500">
              {hasData ? (
                <button className="underline-offset-4 hover:underline" onClick={() => setShowForm((v) => !v)}>
                  Neues, leeres Profil anlegen
                </button>
              ) : (
                "Die Demo zeigt ein fertiges Beispielprofil – ohne Anmeldung, ohne Kosten."
              )}
              {" · "}
              <BackupImportButton variant="link" className="h-auto p-0 text-sm font-normal text-slate-500">
                Sicherung wiederherstellen
              </BackupImportButton>
            </p>
            {showForm && (
              <form
                ref={formRef}
                className="mt-6 grid max-w-xl gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:grid-cols-3"
                onSubmit={handleSubmit((v) => {
                  startPersonal(v);
                  void requestPersistentStorage();
                  navigate("/");
                  toast.success(`Willkommen, ${v.name}!`, { description: "Die Checkliste auf dem Dashboard führt dich durch die ersten Schritte." });
                })}
              >
                <div className="space-y-1.5 sm:col-span-3">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" placeholder="z. B. Sam Schneider" {...register("name")} />
                  <FieldError message={formState.errors.name?.message} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="degree">Studiengang</Label>
                  <Input id="degree" placeholder="z. B. BWL" {...register("degreeProgram")} />
                  <FieldError message={formState.errors.degreeProgram?.message} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="semester">Semester</Label>
                  <Input id="semester" type="number" min={1} max={20} {...register("semester")} />
                  <FieldError message={formState.errors.semester?.message} />
                </div>
                <div className="sm:col-span-3">
                  {hasData && mode === "personal" && (
                    <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      Achtung: Ein neues Profil ersetzt die Daten von {userName} in diesem Browser. Sichere sie vorher, falls du sie behalten möchtest.
                    </p>
                  )}
                  <Button type="submit" variant="accent">
                    Profil anlegen
                  </Button>
                  <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
                    <HardDrive className="mt-px h-3.5 w-3.5 shrink-0" />
                    Kein Konto nötig: Deine Daten bleiben in diesem Browser. Über „Daten sichern“ kannst du sie jederzeit als Datei mitnehmen.
                  </p>
                </div>
              </form>
            )}

            <div className="mt-10 max-w-xl">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">So funktioniert’s</h2>
              <ol className="mt-3 grid gap-3 sm:grid-cols-3">
                {[
                  { icon: ListChecks, title: "1. Fach anlegen", text: "z. B. „Statistik“ mit Prüfungstermin." },
                  { icon: FileUp, title: "2. Folien hochladen", text: "PDF, PowerPoint oder Word – daraus entstehen Quizfragen." },
                  { icon: Target, title: "3. Quiz machen", text: "Du siehst sofort, welche Themen noch sitzen müssen." },
                ].map((s) => (
                  <li key={s.title} className="rounded-lg border border-slate-200 bg-white p-3">
                    <s.icon className="h-4 w-4 text-accent" />
                    <div className="mt-2 text-sm font-medium text-slate-900">{s.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500">{s.text}</div>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="grid gap-4">
            {[
              { icon: FileUp, title: "Quizfragen aus deinen Unterlagen", text: "Aus Vorlesungsfolien und Skripten entstehen Prüfungsfragen – mit Hinweis, auf welcher Folie die Antwort steht." },
              { icon: Target, title: "Wissensprofil pro Thema", text: "Nachvollziehbare Bewertung aus Richtigkeit, Schwierigkeit, Datenbasis und Aktualität." },
              { icon: BrainCircuit, title: "Wissenslücken erkennen", text: "Kritische Themen werden priorisiert – inklusive Begründung und Prüfungstermin." },
              { icon: TrendingUp, title: "Gezielt üben & Fortschritt messen", text: "Erklärung, fünf Übungsfragen, Verständnistest und echter Vorher-Nachher-Vergleich." },
            ].map((f) => (
              <div key={f.title} className="flex gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
                <div className="h-fit rounded-lg bg-accent-50 p-2.5 text-accent">
                  <f.icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">{f.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="text-center text-xs text-slate-400">Prototyp für eine Präsentation im Fach Wirtschaftsinformatik · Demo-Daten sind fiktiv</p>
      </div>
    </div>
  );
}
