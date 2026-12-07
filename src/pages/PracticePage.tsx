import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, Check, ClipboardCheck, GraduationCap, History, LayoutDashboard, Lightbulb, RotateCcw, Sparkles, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { STATUS_LABEL, statusFromScore } from "@shared/knowledge";
import { useStore } from "@/store";
import { mistakesForTopic, useAllQuestions, useTopicViews } from "@/lib/analytics";
import { obtainExplanation, obtainQuestions, quizSource, type ExplanationResult } from "@/lib/learning";
import { cn, pct } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { LongTaskProgress, useLongTask } from "@/components/LongTask";
import { HelpTip } from "@/components/HelpTip";
import { Delta, EmptyState, SourceBadge, StatusBadge, scoreTextClass } from "@/components/common";
import { QuizRunner } from "@/components/QuizRunner";
import { AnswerReview } from "@/components/AnswerReview";

const STEPS = [
  { label: "Erklärung", icon: Lightbulb },
  { label: "Übungsfragen", icon: GraduationCap },
  { label: "Verständnistest", icon: ClipboardCheck },
  { label: "Fortschritt", icon: TrendingUp },
];

export default function PracticePage() {
  const { topicId } = useParams();
  const view = useTopicViews().find((v) => v.topic.id === topicId);
  const practice = useStore((s) => s.practice);
  const activeQuiz = useStore((s) => s.activeQuiz);
  const answers = useStore((s) => s.answers);
  const custom = useStore((s) => s.questions);
  const sessions = useStore((s) => s.sessions);
  const { setPractice, startQuiz, addQuestions } = useStore.getState();
  const questions = useAllQuestions();
  const navigate = useNavigate();
  const [explanation, setExplanation] = useState<ExplanationResult | null>(null);
  const task = useLongTask();
  const loadingQuestions = task.running;

  // Übungsablauf für dieses Thema initialisieren (oder fortsetzen)
  useEffect(() => {
    if (!view) return;
    if (!practice || practice.topicId !== view.topic.id) {
      setPractice({ topicId: view.topic.id, step: 0, startedAt: new Date().toISOString(), knowledgeBefore: view.score, lastTestScore: view.lastTestScore });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.topic.id]);

  // Abgeschlossene Übung beim Verlassen der Seite zurücksetzen, damit "Gezielt üben" später neu startet.
  useEffect(
    () => () => {
      if (useStore.getState().practice?.step === 3) useStore.getState().setPractice(null);
    },
    [],
  );

  const mistakes = useMemo(() => (topicId ? mistakesForTopic(topicId, answers, questions, 5).map((m) => m.question) : []), [topicId, answers, questions]);

  // Erklärung laden
  useEffect(() => {
    if (!view || !practice || practice.topicId !== view.topic.id || practice.step !== 0) return;
    let alive = true;
    setExplanation(null);
    obtainExplanation({ subjectName: view.subject.name, topicId: view.topic.id, topicName: view.topic.name, knowledge: practice.knowledgeBefore, mistakes, documents: useStore.getState().documents.filter((d) => d.topicId === view.topic.id) }).then((r) => alive && setExplanation(r));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.topic.id, practice?.step, practice?.topicId]);

  if (!view) return <EmptyState icon={BookOpen} title="Thema nicht gefunden" description="Dieses Thema existiert nicht (mehr)." action={<Button asChild><Link to="/faecher">Zu meinen Fächern</Link></Button>} />;
  if (!practice || practice.topicId !== view.topic.id) return <Skeleton className="h-96 w-full" />;

  const topicNames = { [view.topic.id]: view.topic.name };

  const startPractice = () =>
    task.run(async (hooks) => {
      const res = await obtainQuestions({ topicIds: [view.topic.id], count: 5, difficulty: "mixed", answers, custom, preferWrong: true, subjectName: view.subject.name, topicNames, focusMistakes: mistakes.map((m) => m.text), ...hooks });
      if (res.questions.length === 0) return void toast.error("Keine Übungsfragen verfügbar", { description: res.notice });
      if (res.notice) toast.info(res.notice);
      if (res.source === "ai") addQuestions(res.questions);
      const id = startQuiz({ kind: "practice", subjectId: view.subject.id, topicIds: [view.topic.id], difficulty: "mixed", questionIds: res.questions.map((q) => q.id), source: quizSource(res) });
      setPractice({ ...practice, step: 1, practiceQuizId: id });
    });

  const startCheck = () =>
    task.run(async (hooks) => {
      const practiceSession = sessions.find((s) => s.id === practice.practiceSessionId);
      const exclude = new Set(practiceSession?.questionIds ?? []);
      const res = await obtainQuestions({ topicIds: [view.topic.id], count: 5, difficulty: "mixed", answers, custom, exclude, subjectName: view.subject.name, topicNames, ...hooks });
      if (res.questions.length === 0) return void toast.error("Keine Testfragen verfügbar", { description: res.notice });
      if (res.notice) toast.info(res.notice);
      if (res.source === "ai") addQuestions(res.questions);
      const id = startQuiz({ kind: "check", subjectId: view.subject.id, topicIds: [view.topic.id], difficulty: "mixed", questionIds: res.questions.map((q) => q.id), source: quizSource(res) });
      setPractice({ ...practice, step: 2, checkQuizId: id });
    });

  const progress = (
    <LongTaskProgress task={task} expectedAiSec={25} className="mt-4 text-left" labels={{ ai: "Die KI erstellt 5 Fragen passend zu deinen Fehlern …", local: "Fragen werden zusammengestellt …" }} />
  );

  const restart = () => {
    setPractice({ topicId: view.topic.id, step: 0, startedAt: new Date().toISOString(), knowledgeBefore: view.score, lastTestScore: view.lastTestScore });
  };

  const practiceSession = sessions.find((s) => s.id === practice.practiceSessionId);
  const checkSession = sessions.find((s) => s.id === practice.checkSessionId);
  const quizRunning = (practice.step === 1 || practice.step === 2) && activeQuiz && (activeQuiz.id === practice.practiceQuizId || activeQuiz.id === practice.checkQuizId);

  return (
    <>
      <Link to={`/themen/${view.topic.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> {view.topic.name}
      </Link>
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-accent-700"><Sparkles className="h-3.5 w-3.5" /> Wissenslücke schließen <HelpTip topic="practice" /></div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{view.topic.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {view.subject.name} · Ausgangswert <b className={scoreTextClass(practice.knowledgeBefore)}>{pct(practice.knowledgeBefore)}</b>
          </p>
        </div>
        <Stepper step={practice.step} />
      </div>

      {practice.step === 0 && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Individuelle Erklärung</CardTitle>
                <CardDescription>Angepasst an deinen Wissensstand und deine bisherigen Fehler</CardDescription>
              </div>
              {explanation && <SourceBadge source={explanation.source} />}
            </CardHeader>
            <CardContent>
              {!explanation ? (
                <div className="space-y-3">
                  <p className="text-sm text-slate-500">Erklärung wird erstellt …</p>
                  <Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-3/4" />
                </div>
              ) : (
                <div className="space-y-4 text-[15px] leading-relaxed text-slate-700">
                  {explanation.explanation.split("\n\n").map((p, i) => <p key={i}>{p}</p>)}
                  {explanation.keyPoints.length > 0 && (
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4">
                      <div className="mb-2 text-sm font-semibold text-slate-900">Das Wichtigste</div>
                      <ul className="space-y-1.5 text-sm">
                        {explanation.keyPoints.map((k) => <li key={k} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{k}</li>)}
                      </ul>
                    </div>
                  )}
                  {explanation.example && (
                    <div className="rounded-lg border border-accent-100 bg-accent-50/40 p-4">
                      <div className="mb-2 text-sm font-semibold text-slate-900">Praxisbeispiel</div>
                      <p className="whitespace-pre-line text-sm">{explanation.example}</p>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
          <div className="space-y-6">
            <Card>
              <CardHeader><CardTitle>Deine bisherigen Fehler</CardTitle></CardHeader>
              <CardContent>
                {!explanation ? <Skeleton className="h-24 w-full" /> : explanation.mistakeAnalysis ? (
                  <p className="whitespace-pre-line text-sm text-slate-600">{explanation.mistakeAnalysis}</p>
                ) : <p className="text-sm text-slate-500">Keine falschen Antworten erfasst.</p>}
              </CardContent>
            </Card>
            <Card className="border-accent-200">
              <CardHeader>
                <CardTitle>Nächster Schritt</CardTitle>
                <CardDescription>5 Übungsfragen mit sofortigem Feedback – bevorzugt zu den Inhalten, die du falsch beantwortet hast.</CardDescription>
              </CardHeader>
              <CardContent>
                <Button className="w-full" variant="accent" onClick={startPractice} loading={loadingQuestions} disabled={!explanation}>
                  Übungsfragen starten {!loadingQuestions && <ArrowRight />}
                </Button>
                {progress}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {quizRunning && (
        <QuizRunner
          title={practice.step === 1 ? "Übungsfragen · sofortiges Feedback" : "Verständnistest · ohne Hilfen"}
          immediateFeedback={practice.step === 1}
          onFinished={(s) => {
            if (practice.step === 1) {
              setPractice({ ...practice, step: 2, practiceSessionId: s.id, practiceQuizId: undefined });
              toast.success(`Übung abgeschlossen: ${s.correctAnswers} von ${s.totalQuestions} richtig`);
            } else {
              setPractice({ ...practice, step: 3, checkSessionId: s.id, checkQuizId: undefined });
            }
          }}
          onCancel={() => setPractice({ ...practice, step: practice.step === 1 ? 0 : 2, practiceQuizId: undefined, checkQuizId: undefined })}
        />
      )}

      {(practice.step === 1 || practice.step === 2) && !quizRunning && (
        <Card className="mx-auto max-w-xl p-8 text-center">
          {practiceSession ? (
            <>
              <div className="mx-auto mb-3 w-fit rounded-full bg-green-50 p-3 text-good"><Check className="h-6 w-6" /></div>
              <h2 className="text-lg font-semibold text-slate-900">Übung abgeschlossen: {practiceSession.correctAnswers} von {practiceSession.totalQuestions} richtig</h2>
              <p className="mt-2 text-sm text-slate-500">Jetzt prüfen wir mit 5 neuen Fragen – ohne Hilfen –, ob du das Thema wirklich besser verstanden hast.</p>
              <Button className="mt-6" size="lg" onClick={startCheck} loading={loadingQuestions}>
                <ClipboardCheck /> Verständnistest starten
              </Button>
              {progress}
            </>
          ) : (
            <>
              <p className="text-sm text-slate-600">Die Übung wurde abgebrochen.</p>
              <Button className="mt-4" onClick={() => setPractice({ ...practice, step: 0 })}>Zurück zur Erklärung</Button>
            </>
          )}
        </Card>
      )}

      {practice.step === 3 && checkSession && (
        <ProgressComparison
          before={practice.knowledgeBefore}
          after={view.score}
          lastTest={practice.lastTestScore}
          checkScore={checkSession.score}
          practiceScore={practiceSession?.score ?? null}
          confidenceText={view.confidence === "high" ? "Wissensstand belastbar eingeschätzt" : "Noch wenige Daten – weitere Tests erhöhen die Aussagekraft"}
          onRestart={restart}
          onDashboard={() => { setPractice(null); navigate("/"); }}
          onHistory={() => { setPractice(null); navigate("/verlauf"); }}
          review={<AnswerReview items={answers.filter((a) => a.sessionId === checkSession.id).map((a) => ({ question: questions.get(a.questionId), answer: a }))} />}
        />
      )}
    </>
  );
}

function Stepper({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-1 sm:gap-2">
      {STEPS.map((s, i) => (
        <li key={s.label} className="flex items-center gap-1 sm:gap-2">
          <span className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", i === step ? "bg-navy text-white" : i < step ? "bg-green-50 text-good" : "bg-slate-100 text-slate-500")}>
            {i < step ? <Check className="h-3.5 w-3.5" /> : <s.icon className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">{s.label}</span>
          </span>
          {i < STEPS.length - 1 && <span className="h-px w-3 bg-slate-200 sm:w-5" />}
        </li>
      ))}
    </ol>
  );
}

function ProgressComparison(p: {
  before: number | null;
  after: number | null;
  lastTest: number | null;
  checkScore: number;
  practiceScore: number | null;
  confidenceText: string;
  review: React.ReactNode;
  onRestart: () => void;
  onDashboard: () => void;
  onHistory: () => void;
}) {
  const delta = p.before !== null && p.after !== null ? p.after - p.before : null;
  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <div className="grid divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-6">
            <div className="text-sm text-slate-500">Vorher</div>
            <div className={`mt-1 text-4xl font-semibold tabular-nums ${scoreTextClass(p.before)}`}>{pct(p.before)}</div>
            <div className="mt-2"><StatusBadge status={statusFromScore(p.before)} /></div>
          </div>
          <div className="p-6">
            <div className="text-sm text-slate-500">Nach dem Üben</div>
            <div className={`mt-1 text-4xl font-semibold tabular-nums ${scoreTextClass(p.after)}`}>{pct(p.after)}</div>
            <div className="mt-2"><StatusBadge status={statusFromScore(p.after)} /></div>
          </div>
          <div className="bg-slate-50/60 p-6">
            <div className="text-sm text-slate-500">Verbesserung</div>
            <div className="mt-1 text-4xl">{delta === null ? "–" : <Delta value={delta} suffix=" PP" />}</div>
            <div className="mt-2 text-xs text-slate-500">Prozentpunkte · {p.confidenceText}</div>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Testergebnisse im Vergleich</CardTitle><CardDescription>Berechnet aus deinen tatsächlichen Antworten</CardDescription></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Row label="Letzter Test vor der Übung" value={pct(p.lastTest)} />
            <Row label="Übungsfragen (mit Feedback)" value={pct(p.practiceScore)} />
            <Row label="Verständnistest (ohne Hilfen)" value={<b className={scoreTextClass(p.checkScore)}>{p.checkScore} %</b>} />
            {p.lastTest !== null && <Row label="Veränderung Testergebnis" value={<Delta value={p.checkScore - p.lastTest} />} />}
            <p className="pt-2 text-xs text-slate-500">
              Der Wissensstand berücksichtigt alle bisherigen Antworten. Übungsfragen zählen dabei nur halb, da du direkt vorher die Erklärung gesehen hast. Status jetzt: {STATUS_LABEL[statusFromScore(p.after)]}.
            </p>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Auswertung des Verständnistests</CardTitle></CardHeader>
          <CardContent>{p.review}</CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={p.onRestart}><RotateCcw /> Erneut üben</Button>
        <Button variant="outline" onClick={p.onHistory}><History /> Lernverlauf</Button>
        <Button onClick={p.onDashboard}><LayoutDashboard /> Zum Dashboard</Button>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0">
      <span className="text-slate-600">{label}</span>
      <span className="font-semibold tabular-nums text-slate-900">{value}</span>
    </div>
  );
}
