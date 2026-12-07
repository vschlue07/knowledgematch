import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Play, Sparkles, XCircle } from "lucide-react";
import { KNOWLEDGE_PARAMS, isGap } from "@shared/knowledge";
import { useStore } from "@/store";
import { knowledgeTimeline, mistakesForTopic, useAllQuestions, useTopicViews } from "@/lib/analytics";
import { fmtDate, pct } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfidenceHint, EmptyState, ScoreBar, StatusBadge, scoreTextClass } from "@/components/common";
import { TrendChart } from "@/components/charts";

export default function TopicDetail() {
  const { topicId } = useParams();
  const view = useTopicViews().find((v) => v.topic.id === topicId);
  const answers = useStore((s) => s.answers);
  const sessions = useStore((s) => s.sessions);
  const questions = useAllQuestions();
  const timeline = useMemo(() => (topicId ? knowledgeTimeline([topicId], answers, sessions) : []), [topicId, answers, sessions]);
  const mistakes = useMemo(() => (topicId ? mistakesForTopic(topicId, answers, questions, 6) : []), [topicId, answers, questions]);

  if (!view) return <EmptyState icon={BookOpen} title="Thema nicht gefunden" description="Dieses Thema existiert nicht (mehr)." action={<Button asChild><Link to="/faecher">Zu meinen Fächern</Link></Button>} />;

  // Themen-spezifisches Ergebnis je Sitzung (nicht das Gesamtergebnis der Sitzung)
  const topicTimeline = timeline.map((p) => {
    const own = answers.filter((a) => a.sessionId === p.sessionId && a.topicId === topicId);
    return { ...p, score: own.length ? Math.round((own.reduce((x, a) => x + a.credit, 0) / own.length) * 100) : p.score };
  });

  return (
    <>
      <Link to={`/faecher/${view.subject.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> {view.subject.name}
      </Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{view.topic.name}</h1>
          <p className="mt-1 text-sm text-slate-500">{view.topic.description ?? view.subject.name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant={isGap(view.score) ? "accent" : "outline"} asChild>
            <Link to={`/ueben/${view.topic.id}`}><Sparkles /> Gezielt üben</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to={`/lernen?thema=${view.topic.id}`}><Play /> Quiz zu diesem Thema</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Wissensstand</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-5xl font-semibold tabular-nums ${scoreTextClass(view.score)}`}>{pct(view.score)}</div>
            <ScoreBar score={view.score} className="mt-4 h-2" />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <StatusBadge status={view.status} />
            </div>
            <div className="mt-2"><ConfidenceHint confidence={view.confidence} /></div>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <Stat label="Beantwortete Fragen" value={view.totalAttempts} />
              <Stat label="Davon richtig" value={view.correctAttempts} />
              <Stat label="Trefferquote (roh)" value={pct(view.rawAccuracy)} />
              <Stat label="Letzter Test" value={pct(view.lastTestScore)} />
              <Stat label="Datenbasis (gewichtet)" value={view.evidence.toLocaleString("de-DE")} />
              <Stat label="Zuletzt getestet" value={view.lastAssessedAt ? fmtDate(view.lastAssessedAt) : "–"} />
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Entwicklung</CardTitle>
            <CardDescription>Ergebnis in diesem Thema je Lerneinheit und daraus berechneter Wissensstand</CardDescription>
          </CardHeader>
          <CardContent>
            {topicTimeline.length === 0 ? <p className="py-16 text-center text-sm text-slate-500">Noch keine Ergebnisse zu diesem Thema.</p> : <TrendChart data={topicTimeline} />}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Fehleranalyse</CardTitle>
            <CardDescription>Zuletzt falsch beantwortete Fragen und typische Fehler</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {mistakes.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Keine falschen Antworten erfasst.</p>}
            {mistakes.map(({ question, answer }) => (
              <div key={question.id} className="rounded-lg border border-slate-100 p-3">
                <div className="flex gap-2 text-sm font-medium text-slate-900">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
                  {question.text}
                </div>
                <p className="mt-1.5 pl-6 text-sm text-slate-500">{question.explanation}</p>
                {question.commonMistakes && question.commonMistakes !== "—" && <p className="mt-1 pl-6 text-xs text-amber-700">Typischer Fehler: {question.commonMistakes}</p>}
                <p className="mt-1 pl-6 text-xs text-slate-400">{fmtDate(answer.createdAt)}{answer.credit > 0 ? ` · teilweise richtig (${Math.round(answer.credit * 100)} %)` : ""}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>So entsteht der Wert</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-600">
            <p>Jede Antwort wird gewichtet mit:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Schwierigkeit (einfach {KNOWLEDGE_PARAMS.difficultyWeight.easy}, mittel {KNOWLEDGE_PARAMS.difficultyWeight.medium}, schwer {KNOWLEDGE_PARAMS.difficultyWeight.hard})</li>
              <li>Aktualität (Halbwertszeit {KNOWLEDGE_PARAMS.halfLifeDays} Tage)</li>
              <li>Art (Übungsfragen zählen halb)</li>
            </ul>
            <p>
              Eine neutrale Vorannahme von 50 % mit dem Gewicht von {KNOWLEDGE_PARAMS.priorWeight} Antworten verhindert, dass wenige Fragen zu Extremwerten führen.
            </p>
            <Link to="/analyse#berechnung" className="text-accent-700 hover:underline">Details zur Berechnung →</Link>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">{value}</dd>
    </div>
  );
}
