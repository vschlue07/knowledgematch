import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BrainCircuit, CheckCircle2, Clock, FileQuestion, RotateCcw, ThumbsUp, TriangleAlert, XCircle } from "lucide-react";
import { statusFromScore } from "@shared/knowledge";
import { useStore } from "@/store";
import { useAllQuestions } from "@/lib/analytics";
import { fmtDateTime, fmtDuration, pct } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/misc";
import { Delta, EmptyState, StatusBadge, scoreTextClass } from "@/components/common";
import { AnswerReview } from "@/components/AnswerReview";

const KIND_LABEL = { quiz: "Quiz", practice: "Übung", check: "Verständnistest" } as const;

export default function ResultPage() {
  const { sessionId } = useParams();
  const session = useStore((s) => s.sessions.find((x) => x.id === sessionId));
  const allAnswers = useStore((s) => s.answers);
  const subjects = useStore((s) => s.subjects);
  const topics = useStore((s) => s.topics);
  const questions = useAllQuestions();
  const answers = useMemo(() => {
    if (!session) return [];
    const own = allAnswers.filter((a) => a.sessionId === session.id);
    const order = new Map(session.questionIds.map((id, i) => [id, i]));
    return own.sort((a, b) => (order.get(a.questionId) ?? 0) - (order.get(b.questionId) ?? 0));
  }, [allAnswers, session]);

  if (!session) return <EmptyState icon={FileQuestion} title="Ergebnis nicht gefunden" description="Dieser Quizdurchlauf existiert nicht (mehr)." action={<Button asChild><Link to="/verlauf">Zum Lernverlauf</Link></Button>} />;

  const subject = subjects.find((s) => s.id === session.subjectId);
  const topicName = new Map(topics.map((t) => [t.id, t.name]));
  const wrong = answers.filter((a) => !a.isCorrect && a.given !== null && !(Array.isArray(a.given) && a.given.length === 0) && a.given !== "").length;
  const skipped = answers.length - session.correctAnswers - wrong;

  const perTopic = session.topicIds
    .map((tid) => {
      const own = answers.filter((a) => a.topicId === tid);
      if (!own.length) return null;
      const score = Math.round((own.reduce((x, a) => x + a.credit, 0) / own.length) * 100);
      return { tid, name: topicName.get(tid) ?? "Gelöschtes Thema", n: own.length, correct: own.filter((a) => a.isCorrect).length, score, before: session.knowledgeBefore[tid] ?? null, after: session.knowledgeAfter[tid] ?? null };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const strengths = perTopic.filter((t) => t.score >= 80);
  const weaknesses = perTopic.filter((t) => t.score < 50);

  return (
    <>
      <Link to="/verlauf" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Lernverlauf
      </Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="navy">{KIND_LABEL[session.kind]}</Badge>
            <span className="text-sm text-slate-500">{subject?.name ?? "Gelöschtes Fach"} · {fmtDateTime(session.completedAt)}</span>
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Ergebnis: {session.correctAnswers} von {session.totalQuestions} richtig
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Erreichte Punktzahl: <b className={scoreTextClass(session.score)}>{session.score} %</b>
            {answers.some((a) => !a.isCorrect && a.credit > 0) && " (inkl. Teilpunkte)"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="accent" asChild>
            <Link to={`/analyse${subject ? `?fach=${subject.id}` : ""}`}>
              <BrainCircuit /> Wissenslücken analysieren
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to={`/lernen?fach=${session.subjectId}`}>
              <RotateCcw /> Neues Quiz
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat icon={CheckCircle2} label="Richtig" value={session.correctAnswers} tone="text-good" />
        <MiniStat icon={XCircle} label="Falsch / teilweise" value={wrong} tone="text-bad" />
        <MiniStat icon={FileQuestion} label="Übersprungen" value={skipped} tone="text-slate-500" />
        <MiniStat icon={Clock} label="Benötigte Zeit" value={fmtDuration(session.durationSec)} tone="text-navy" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Ergebnis pro Thema</CardTitle>
            <CardDescription>Wie sich dieser Durchlauf auf deinen Wissensstand ausgewirkt hat</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-y border-slate-100 bg-slate-50/60 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2">Thema</th>
                  <th className="px-3 py-2 text-right">Richtig</th>
                  <th className="px-3 py-2 text-right">Ergebnis</th>
                  <th className="px-3 py-2 text-right">Wissensstand</th>
                  <th className="px-5 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {perTopic.map((t) => (
                  <tr key={t.tid} className="border-b border-slate-100">
                    <td className="px-5 py-3">
                      <Link to={`/themen/${t.tid}`} className="font-medium text-slate-900 hover:underline">{t.name}</Link>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{t.correct}/{t.n}</td>
                    <td className={`px-3 py-3 text-right font-semibold tabular-nums ${scoreTextClass(t.score)}`}>{t.score} %</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-600">
                      {pct(t.before)} → <b className="text-slate-900">{pct(t.after)}</b>{" "}
                      {t.before !== null && t.after !== null && <Delta value={t.after - t.before} />}
                    </td>
                    <td className="px-5 py-3"><StatusBadge status={statusFromScore(t.after)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><ThumbsUp className="h-4 w-4 text-good" /> Deine Stärken</CardTitle></CardHeader>
            <CardContent>
              {strengths.length ? (
                <ul className="space-y-1.5 text-sm">{strengths.map((t) => <li key={t.tid} className="flex justify-between"><span>{t.name}</span><b className="text-good">{t.score} %</b></li>)}</ul>
              ) : <p className="text-sm text-slate-500">In diesem Durchlauf hat kein Thema 80 % erreicht.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><TriangleAlert className="h-4 w-4 text-bad" /> Erkannte Schwächen</CardTitle></CardHeader>
            <CardContent>
              {weaknesses.length ? (
                <ul className="space-y-2 text-sm">
                  {weaknesses.map((t) => (
                    <li key={t.tid} className="flex items-center justify-between gap-2">
                      <span>{t.name} <b className="text-bad">{t.score} %</b></span>
                      <Button size="sm" variant="soft" asChild><Link to={`/ueben/${t.tid}`}>Gezielt üben</Link></Button>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-slate-500">Keine Themen unter 50 % – gut gemacht!</p>}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Alle Fragen im Detail</CardTitle>
          <CardDescription>Deine Antwort, die richtige Lösung und die Begründung</CardDescription>
        </CardHeader>
        <CardContent>
          <AnswerReview items={answers.map((a) => ({ question: questions.get(a.questionId), answer: a }))} />
        </CardContent>
      </Card>
    </>
  );
}

function MiniStat({ icon: Icon, label, value, tone }: { icon: typeof Clock; label: string; value: React.ReactNode; tone: string }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <Icon className={`h-5 w-5 ${tone}`} />
      <div>
        <div className="text-xs text-slate-500">{label}</div>
        <div className="text-xl font-semibold tabular-nums text-slate-900">{value}</div>
      </div>
    </Card>
  );
}
