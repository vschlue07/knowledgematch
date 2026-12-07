import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Bot, BookOpen, Play, PlayCircle, Sparkles, Target } from "lucide-react";
import { toast } from "sonner";
import type { DifficultySetting } from "@shared/types";
import { isGap } from "@shared/knowledge";
import { useStore } from "@/store";
import { useTopicViews } from "@/lib/analytics";
import { obtainQuestions, quizSource } from "@/lib/learning";
import { pct } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Segmented, Select, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { EmptyState, PageHeader, StatusBadge, scoreTextClass } from "@/components/common";
import { Coach } from "@/components/Coach";
import { LongTaskProgress, useLongTask } from "@/components/LongTask";
import { WithHelp } from "@/components/HelpTip";
import { cn } from "@/lib/utils";

const COUNTS = [5, 10, 15, 20];
const DIFFS: { v: DifficultySetting; l: string }[] = [
  { v: "easy", l: "Einfach" },
  { v: "medium", l: "Mittel" },
  { v: "hard", l: "Schwer" },
  { v: "mixed", l: "Gemischt" },
];

export default function LearnMode() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "coach" ? "coach" : "quiz";
  return (
    <>
      <PageHeader title="Lernmodus" description="Teste dein Wissen mit einem Quiz oder sprich mit deinem persönlichen Lerncoach." />
      <Tabs value={tab} onValueChange={(v) => setParams(v === "coach" ? { tab: "coach" } : {}, { replace: true })}>
        <TabsList>
          <TabsTrigger value="quiz"><Play /> Quiz starten</TabsTrigger>
          <TabsTrigger value="coach"><Bot /> Lerncoach</TabsTrigger>
        </TabsList>
        <TabsContent value="quiz"><QuizSetup /></TabsContent>
        <TabsContent value="coach"><Coach /></TabsContent>
      </Tabs>
    </>
  );
}

function QuizSetup() {
  const [params] = useSearchParams();
  const subjects = useStore((s) => s.subjects);
  const answers = useStore((s) => s.answers);
  const custom = useStore((s) => s.questions);
  const activeQuiz = useStore((s) => s.activeQuiz);
  const preferred = useStore((s) => s.user.preferredDifficulty);
  const views = useTopicViews();
  const navigate = useNavigate();

  const paramTopic = params.get("thema");
  const paramSubject = params.get("fach") ?? views.find((v) => v.topic.id === paramTopic)?.subject.id;
  const [subjectId, setSubjectId] = useState(paramSubject ?? subjects[0]?.id ?? "");
  const subjectTopics = useMemo(() => views.filter((v) => v.subject.id === subjectId), [views, subjectId]);
  const [selected, setSelected] = useState<string[]>(paramTopic ? [paramTopic] : subjectTopics.map((t) => t.topic.id));
  const [count, setCount] = useState(paramTopic ? 5 : 10);
  const [difficulty, setDifficulty] = useState<DifficultySetting>(preferred);
  const task = useLongTask();
  const loading = task.running;

  useEffect(() => {
    if (paramTopic && subjectTopics.some((t) => t.topic.id === paramTopic)) setSelected([paramTopic]);
    else setSelected(subjectTopics.map((t) => t.topic.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId]);

  if (subjects.length === 0) {
    return <EmptyState icon={BookOpen} title="Noch keine Fächer" description="Lege zuerst ein Fach mit Themen an, um ein Quiz zu starten." action={<Button asChild><Link to="/faecher?neu=1">Fach anlegen</Link></Button>} />;
  }
  const subject = subjects.find((s) => s.id === subjectId);
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const gapIds = subjectTopics.filter((t) => isGap(t.score)).map((t) => t.topic.id);

  const start = async () => {
    if (!subject || selected.length === 0) return toast.error("Bitte wähle mindestens ein Thema aus.");
    await task.run(async (hooks) => {
      const topicNames = Object.fromEntries(subjectTopics.map((t) => [t.topic.id, t.topic.name]));
      const res = await obtainQuestions({ topicIds: selected, count, difficulty, answers, custom, subjectName: subject.name, topicNames, ...hooks });
      if (res.questions.length === 0) {
        toast.error("Keine Fragen verfügbar", { description: res.notice });
        return;
      }
      if (res.source === "ai") useStore.getState().addQuestions(res.questions);
      if (res.notice) toast.info(res.notice);
      if (res.questions.length < count) toast.info(`Es stehen nur ${res.questions.length} passende Fragen zur Verfügung.`);
      useStore.getState().startQuiz({ kind: "quiz", subjectId: subject.id, topicIds: selected, difficulty, questionIds: res.questions.map((q) => q.id), source: quizSource(res) });
      navigate("/quiz");
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="min-w-0 lg:col-span-2">
        <CardHeader>
          <CardTitle><WithHelp topic="questionSource">Neues Quiz konfigurieren</WithHelp></CardTitle>
          <CardDescription>Die KI erstellt passende Prüfungsfragen – ohne KI werden der Demo-Katalog und Fragen aus deinen hochgeladenen Unterlagen verwendet.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {activeQuiz && activeQuiz.kind === "quiz" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent-200 bg-accent-50 px-4 py-3 text-sm">
              <span className="text-accent-700">Du hast ein angefangenes Quiz ({Object.keys(activeQuiz.responses).length}/{activeQuiz.questionIds.length} bearbeitet).</span>
              <Button size="sm" variant="accent" asChild><Link to="/quiz"><PlayCircle /> Fortsetzen</Link></Button>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="q-subject">Fach</Label>
            <Select id="q-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <Label>Themen ({selected.length} ausgewählt)</Label>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setSelected(subjectTopics.map((t) => t.topic.id))}>Alle</Button>
                {gapIds.length > 0 && <Button size="sm" variant="ghost" onClick={() => setSelected(gapIds)}><Target /> Nur Wissenslücken</Button>}
                <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Keine</Button>
              </div>
            </div>
            {subjectTopics.length === 0 ? <p className="text-sm text-slate-500">Dieses Fach hat noch keine Themen.</p> : (
              <div className="grid gap-2 sm:grid-cols-2">
                {subjectTopics.map((t) => {
                  const on = selected.includes(t.topic.id);
                  return (
                    <button key={t.topic.id} type="button" onClick={() => toggle(t.topic.id)} aria-pressed={on}
                      className={cn("flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors", on ? "border-accent bg-accent-50/60 ring-1 ring-accent" : "border-slate-200 hover:bg-slate-50")}>
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px]", on ? "border-accent bg-accent text-white" : "border-slate-300")}>{on && "✓"}</span>
                        <span className="truncate font-medium text-slate-800">{t.topic.name}</span>
                      </span>
                      <span className={`shrink-0 text-xs font-semibold tabular-nums ${scoreTextClass(t.score)}`}>{pct(t.score)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <Label>Anzahl der Fragen</Label>
              <Segmented options={COUNTS.map((c) => ({ v: c, l: String(c) }))} value={count} onChange={setCount} />
            </div>
            <div>
              <Label>Schwierigkeitsgrad</Label>
              <Segmented options={DIFFS} value={difficulty} onChange={setDifficulty} />
            </div>
          </div>

          <LongTaskProgress
            task={task}
            expectedAiSec={count > 10 ? 60 : 35}
            labels={{ ai: `Die KI erstellt ${count} Prüfungsfragen zu ${selected.length === 1 ? "deinem Thema" : `${selected.length} Themen`} …`, local: "Fragen werden zusammengestellt …" }}
          />
          <div className="flex justify-end">
            <Button size="lg" onClick={start} loading={loading} disabled={selected.length === 0}>
              {!loading && <Sparkles />} {loading ? "Fragen werden erstellt …" : "Quiz starten"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle><WithHelp topic="gaps">Wissenslücken in {subject?.name}</WithHelp></CardTitle>
          <CardDescription>Erklärung + 5 Übungsfragen + Verständnistest</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {subjectTopics.filter((t) => isGap(t.score)).length === 0 && <p className="text-sm text-slate-500">Keine Wissenslücken in diesem Fach.</p>}
          {subjectTopics.filter((t) => isGap(t.score)).sort((a, b) => (a.score ?? 0) - (b.score ?? 0)).map((t) => (
            <div key={t.topic.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-slate-900">{t.topic.name}</div>
                <div className="mt-1"><StatusBadge status={t.status} /></div>
              </div>
              <Button size="sm" variant="soft" asChild><Link to={`/ueben/${t.topic.id}`}>Gezielt üben</Link></Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
