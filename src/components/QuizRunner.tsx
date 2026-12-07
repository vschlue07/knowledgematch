import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Flag, Loader2, SkipForward, Timer, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import type { GivenAnswer, Question, QuizSession } from "@shared/types";
import { useStore, type Grade } from "@/store";
import { useAllQuestions } from "@/lib/analytics";
import { gradeQuestion } from "@/lib/learning";
import { cn, fmtDuration } from "@/lib/utils";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge, Progress, Textarea } from "./ui/misc";
import { ConfirmDialog } from "./ui/dialog";
import { SourceBadge } from "./common";

const DIFF_LABEL = { easy: "Einfach", medium: "Mittel", hard: "Schwer" } as const;
const TYPE_LABEL = { single: "Eine Antwort", multiple: "Mehrere Antworten möglich", truefalse: "Wahr oder falsch", text: "Freitext" } as const;

function hasAnswer(g: GivenAnswer | undefined): boolean {
  if (g === null || g === undefined) return false;
  return Array.isArray(g) ? g.length > 0 : g.trim().length > 0;
}

export function QuizRunner({ immediateFeedback, onFinished, onCancel, title }: { immediateFeedback: boolean; onFinished: (s: QuizSession) => void; onCancel: () => void; title: string }) {
  const quiz = useStore((s) => s.activeQuiz)!;
  const { setResponse, confirmResponse, goTo, finishQuiz, cancelQuiz } = useStore.getState();
  const questions = useAllQuestions();
  const [grading, setGrading] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setElapsed((Date.now() - new Date(quiz.startedAt).getTime()) / 1000), 1000);
    return () => clearInterval(t);
  }, [quiz.startedAt]);

  const qid = quiz.questionIds[quiz.current];
  const q = questions.get(qid);
  const resp = quiz.responses[qid];
  const total = quiz.questionIds.length;
  const isLast = quiz.current === total - 1;
  const answeredCount = quiz.questionIds.filter((id) => quiz.responses[id]?.confirmed).length;
  const unanswered = quiz.questionIds.filter((id) => !hasAnswer(quiz.responses[id]?.given)).length;

  if (!q) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-slate-600">Diese Frage ist nicht mehr verfügbar (z. B. weil das Thema gelöscht wurde).</p>
        <Button className="mt-4" variant="outline" onClick={() => { cancelQuiz(); onCancel(); }}>Quiz beenden</Button>
      </Card>
    );
  }

  const confirm = async () => {
    if (!hasAnswer(resp?.given)) return;
    if (immediateFeedback) {
      setGrading(true);
      try {
        const g = await gradeQuestion(q, resp!.given);
        confirmResponse(qid, g);
      } finally {
        setGrading(false);
      }
    } else {
      confirmResponse(qid);
      if (!isLast) goTo(quiz.current + 1);
    }
  };

  const finish = async () => {
    setFinishing(true);
    try {
      const grades: Record<string, Grade> = {};
      await Promise.all(
        quiz.questionIds.map(async (id) => {
          const r = quiz.responses[id];
          const question = questions.get(id);
          if (!question) return;
          grades[id] = r?.grade ?? (hasAnswer(r?.given) ? await gradeQuestion(question, r!.given) : { credit: 0, isCorrect: false, gradedBy: "rule", feedback: "Übersprungen." });
        }),
      );
      const session = finishQuiz(grades);
      onFinished(session);
    } catch (e) {
      toast.error("Auswertung fehlgeschlagen", { description: (e as Error).message });
      setFinishing(false);
    }
  };

  const confirmed = Boolean(resp?.confirmed);
  const finishLabel = quiz.kind === "practice" ? "Übung abschließen" : quiz.kind === "check" ? "Test abschließen" : "Quiz abschließen";
  const showFeedback = immediateFeedback && confirmed && resp?.grade;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
          <div className="mt-0.5 text-lg font-semibold text-slate-900">
            Frage {quiz.current + 1} von {total}
          </div>
        </div>
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <SourceBadge source={quiz.source === "ai" ? "ai" : quiz.source === "document" ? "document" : "local"} />
          <span className="flex items-center gap-1 tabular-nums"><Timer className="h-4 w-4" /> {fmtDuration(elapsed)}</span>
          <ConfirmDialog
            trigger={<Button size="sm" variant="ghost"><X /> Abbrechen</Button>}
            title="Quiz abbrechen?"
            description="Deine bisherigen Antworten in diesem Durchlauf werden verworfen und nicht gewertet."
            confirmLabel="Quiz abbrechen"
            destructive
            onConfirm={() => { cancelQuiz(); onCancel(); }}
          />
        </div>
      </div>
      <Progress value={(answeredCount / total) * 100} />
      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Fragenübersicht">
        {quiz.questionIds.map((id, i) => {
          const r = quiz.responses[id];
          const g = r?.grade;
          return (
            <button
              key={id}
              onClick={() => goTo(i)}
              aria-label={`Frage ${i + 1}`}
              className={cn(
                "h-7 w-7 rounded-md border text-xs font-medium tabular-nums transition-colors",
                i === quiz.current ? "border-navy bg-navy text-white" :
                immediateFeedback && g ? (g.isCorrect ? "border-green-200 bg-green-50 text-good" : "border-red-200 bg-red-50 text-bad") :
                r?.confirmed ? "border-accent-200 bg-accent-50 text-accent-700" :
                hasAnswer(r?.given) ? "border-slate-300 bg-slate-100 text-slate-700" : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50",
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>

      <Card className="mt-5 p-6 sm:p-8">
        <div className="mb-4 flex flex-wrap gap-2">
          <Badge variant="navy">{TYPE_LABEL[q.type]}</Badge>
          <Badge>{DIFF_LABEL[q.difficulty]}</Badge>
          {q.sourceRef && <Badge>Quelle: {q.sourceRef}</Badge>}
        </div>
        <h2 className="whitespace-pre-line text-lg font-semibold leading-snug text-slate-900">{q.text}</h2>
        <div className="mt-6">
          <AnswerInput q={q} given={resp?.given ?? null} locked={confirmed} reveal={Boolean(showFeedback)} onChange={(g) => setResponse(qid, g)} />
        </div>

        {showFeedback && resp?.grade && <Feedback q={q} grade={resp.grade} />}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => goTo(quiz.current - 1)} disabled={quiz.current === 0}>
              <ArrowLeft /> Zurück
            </Button>
            {!confirmed && !isLast && (
              <Button variant="ghost" onClick={() => goTo(quiz.current + 1)}>
                <SkipForward /> Überspringen
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            {!confirmed && (
              <Button variant={isLast && !immediateFeedback ? "outline" : "default"} onClick={confirm} disabled={!hasAnswer(resp?.given)} loading={grading}>
                <Check /> Antwort bestätigen
              </Button>
            )}
            {confirmed && !isLast && (
              <Button onClick={() => goTo(quiz.current + 1)}>
                Nächste Frage <ArrowRight />
              </Button>
            )}
            {isLast &&
              (unanswered > 0 ? (
                <ConfirmDialog
                  trigger={<Button variant="accent" disabled={finishing}>{finishing ? <Loader2 className="animate-spin" /> : <Flag />} {finishLabel}</Button>}
                  title="Abschließen?"
                  description={unanswered === 1 ? "1 Frage ist noch unbeantwortet und wird als falsch gewertet." : `${unanswered} Fragen sind noch unbeantwortet und werden als falsch gewertet.`}
                  confirmLabel="Trotzdem abschließen"
                  onConfirm={finish}
                />
              ) : (
                <Button variant="accent" onClick={finish} loading={finishing}>
                  {!finishing && <Flag />} {finishLabel}
                </Button>
              ))}
          </div>
        </div>
      </Card>
      {finishing && <p className="mt-3 text-center text-sm text-slate-500">Antworten werden ausgewertet …</p>}
      {!immediateFeedback && <p className="mt-3 text-center text-xs text-slate-400">Die Auflösung siehst du nach dem Abschluss. Du kannst jederzeit zwischen den Fragen wechseln – deine Antworten bleiben erhalten.</p>}
    </div>
  );
}

function AnswerInput({ q, given, locked, reveal, onChange }: { q: Question; given: GivenAnswer; locked: boolean; reveal: boolean; onChange: (g: GivenAnswer) => void }) {
  if (q.type === "text") {
    return (
      <div>
        <Textarea
          rows={5}
          maxLength={2000}
          value={typeof given === "string" ? given : ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={locked}
          placeholder="Deine Antwort in 1–3 Sätzen …"
        />
        <div className="mt-1 text-right text-xs text-slate-400">{typeof given === "string" ? given.length : 0} / 2000</div>
      </div>
    );
  }
  const selected = Array.isArray(given) ? given : [];
  const multi = q.type === "multiple";
  const toggle = (i: number) => {
    if (locked) return;
    if (multi) onChange(selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i].sort());
    else onChange([i]);
  };
  return (
    <div className={cn("grid gap-2.5", q.type === "truefalse" && "sm:grid-cols-2")} role={multi ? "group" : "radiogroup"}>
      {q.options.map((opt, i) => {
        const isSel = selected.includes(i);
        const isCorrect = q.correct.includes(i);
        const state = reveal ? (isCorrect ? "correct" : isSel ? "wrong" : "idle") : isSel ? "selected" : "idle";
        return (
          <button
            key={i}
            type="button"
            role={multi ? "checkbox" : "radio"}
            aria-checked={isSel}
            disabled={locked}
            onClick={() => toggle(i)}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-all",
              state === "idle" && "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
              state === "selected" && "border-accent bg-accent-50 ring-1 ring-accent",
              state === "correct" && "border-green-300 bg-green-50",
              state === "wrong" && "border-red-300 bg-red-50",
              locked && "cursor-default",
            )}
          >
            <span
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center border text-[11px] font-semibold",
                multi ? "rounded" : "rounded-full",
                state === "selected" ? "border-accent bg-accent text-white" : state === "correct" ? "border-good bg-good text-white" : state === "wrong" ? "border-bad bg-bad text-white" : "border-slate-300 text-slate-500",
              )}
            >
              {state === "correct" ? <Check className="h-3 w-3" /> : state === "wrong" ? <X className="h-3 w-3" /> : multi ? (isSel ? <Check className="h-3 w-3" /> : null) : String.fromCharCode(65 + i)}
            </span>
            <span className="text-slate-800">{opt}</span>
          </button>
        );
      })}
    </div>
  );
}

function Feedback({ q, grade }: { q: Question; grade: Grade }) {
  const partial = !grade.isCorrect && grade.credit > 0;
  return (
    <div className={cn("mt-5 animate-fade-in rounded-lg border p-4 text-sm", grade.isCorrect ? "border-green-200 bg-green-50/60" : partial ? "border-amber-200 bg-amber-50/60" : "border-red-200 bg-red-50/60")}>
      <div className="flex items-center gap-2 font-semibold">
        {grade.isCorrect ? <CheckCircle2 className="h-4 w-4 text-good" /> : <XCircle className={cn("h-4 w-4", partial ? "text-amber-600" : "text-bad")} />}
        {grade.isCorrect ? "Richtig!" : partial ? `Teilweise richtig (${Math.round(grade.credit * 100)} %)` : "Leider falsch"}
      </div>
      {grade.feedback && q.type === "text" && <p className="mt-1.5 text-slate-700">{grade.feedback}</p>}
      {q.type === "text" && q.sampleAnswer && <p className="mt-2 text-slate-700"><span className="font-medium">Musterlösung: </span>{q.sampleAnswer}</p>}
      <p className="mt-2 text-slate-700"><span className="font-medium">Erklärung: </span>{q.explanation}</p>
      {!grade.isCorrect && q.commonMistakes && q.commonMistakes !== "—" && <p className="mt-1.5 text-slate-600"><span className="font-medium">Typischer Fehler: </span>{q.commonMistakes}</p>}
    </div>
  );
}
