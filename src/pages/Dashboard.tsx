import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, BookOpen, Brain, CheckCircle2, Clock, Lightbulb, Plus, RefreshCw, Target } from "lucide-react";
import { isGap, mean } from "@shared/knowledge";
import { useStore } from "@/store";
import { totalLearningSeconds } from "@/lib/analytics";
import { useCoachData } from "@/lib/useCoachData";
import { buildContext, localRecommendations, type Recommendation } from "@/lib/coach";
import { aiApi, aiUsable } from "@/lib/ai";
import { fmtHours, relativeDays, pct, fmtDate } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, Skeleton } from "@/components/ui/misc";
import { EmptyState, SourceBadge, StatCard, StatusBadge, scoreTextClass } from "@/components/common";
import { KnowledgeBarChart } from "@/components/charts";
import { BackupReminder, GettingStarted } from "@/components/GettingStarted";
import { WithHelp } from "@/components/HelpTip";

const KIND_LABEL = { quiz: "Quiz", practice: "Übung", check: "Verständnistest" } as const;

export default function Dashboard() {
  const data = useCoachData();
  const { subjects, topics, sessions } = data;
  const user = useStore((s) => s.user);
  const aiEnabled = useStore((s) => s.settings.aiEnabled);
  const mode = useStore((s) => s.mode);
  const onboardingDismissed = useStore((s) => s.onboardingDismissed);
  const navigate = useNavigate();

  const tested = topics.filter((t) => t.score !== null);
  const overall = mean(topics.map((t) => t.score));
  const mastered = tested.filter((t) => (t.score ?? 0) >= 65).length;
  const gaps = topics.filter((t) => isGap(t.score)).sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
  const learnSec = totalLearningSeconds(sessions);
  const recent = [...sessions].sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 5);
  const subjectName = new Map(subjects.map((s) => [s.subject.id, s.subject.name]));
  const topicName = new Map(topics.map((t) => [t.topic.id, t.topic.name]));

  // Empfehlungen: regelbasiert sofort, KI-formuliert wenn verfügbar
  const localRecs = useMemo(() => localRecommendations(data), [data]);
  const [aiRecs, setAiRecs] = useState<Recommendation[] | null>(null);
  const [recLoading, setRecLoading] = useState(false);
  const sessionCount = sessions.length;
  const loadAiRecs = async () => {
    setRecLoading(true);
    try {
      if (!(await aiUsable())) {
        setAiRecs(null);
        return;
      }
      const r = await aiApi.recommendations({ context: buildContext(data) });
      const byName = new Map(topics.map((t) => [t.topic.name.toLowerCase(), t.topic.id]));
      const mapped = r.recommendations
        .map((x) => ({ topicId: byName.get(x.topic.toLowerCase()) ?? "", title: x.title, reason: x.reason, priority: "medium" as const }))
        .filter((x) => x.topicId);
      setAiRecs(mapped.length ? mapped.slice(0, 3) : null);
    } catch {
      setAiRecs(null);
    } finally {
      setRecLoading(false);
    }
  };
  useEffect(() => {
    loadAiRecs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionCount, aiEnabled]);
  const recs = aiRecs ?? localRecs;

  const hour = new Date().getHours();
  const greeting = hour < 11 ? "Guten Morgen" : hour < 18 ? "Hallo" : "Guten Abend";
  const firstName = user.name.split(" ")[0];

  const showChecklist = mode === "personal" && !onboardingDismissed;

  if (subjects.length === 0) {
    return (
      <>
        <Greeting text={`${greeting} ${firstName}, willkommen bei KnowledgeMatch!`} sub="Lege dein erstes Fach an, um deine Lernübersicht zu sehen." />
        <GettingStarted />
        {!showChecklist && <EmptyState
          icon={BookOpen}
          title="Noch keine Fächer"
          description="Lege ein Fach mit seinen Prüfungsthemen an. Danach kannst du ein erstes Quiz starten."
          action={
            <Button asChild>
              <Link to="/faecher?neu=1">
                <Plus /> Fach anlegen
              </Link>
            </Button>
          }
        />}
      </>
    );
  }

  return (
    <>
      <Greeting text={`${greeting} ${firstName}, bereit für deine nächste Lerneinheit?`} sub="Hier ist deine aktuelle Lernübersicht." />
      <GettingStarted />
      <BackupReminder />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Brain} label="Gesamtwissen" help="overall" value={pct(overall)} sub={`Durchschnitt über ${tested.length} getestete Themen`} tone="accent" />
        <StatCard icon={CheckCircle2} label="Beherrschte Themen" help="mastered" value={<>{mastered} <span className="text-lg font-medium text-slate-400">von {topics.length}</span></>} sub="Wissensstand ≥ 65 %" tone="good" />
        <StatCard icon={AlertTriangle} label="Wissenslücken" help="gaps" value={gaps.length} sub={`davon ${gaps.filter((g) => g.status === "critical").length} kritisch (< 45 %)`} tone="bad" />
        <StatCard icon={Clock} label="Lernzeit" value={fmtHours(learnSec)} sub={`${sessions.length} Lerneinheiten insgesamt`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="min-w-0 xl:col-span-3">
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle><WithHelp topic="knowledge">Wissensstand pro Fach</WithHelp></CardTitle>
              <CardDescription>Durchschnitt der Themen · klicke auf einen Balken für Details</CardDescription>
            </div>
            <Legend />
          </CardHeader>
          <CardContent>
            <KnowledgeBarChart data={subjects.map((s) => ({ id: s.subject.id, name: s.subject.name, score: s.score }))} onSelect={(id) => navigate(`/faecher/${id}`)} />
          </CardContent>
        </Card>

        <Card className="min-w-0 xl:col-span-2">
          <CardHeader>
            <CardTitle>Deine größten Wissenslücken</CardTitle>
            <CardDescription>Themen mit dem höchsten Verbesserungsbedarf</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {gaps.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Keine Wissenslücken – stark! Teste weitere Themen, um sicherzugehen.</p>}
            {gaps.slice(0, 3).map((g, i) => (
              <div key={g.topic.id} className="flex items-center gap-3 rounded-lg border border-slate-100 p-3 transition-colors hover:border-slate-200 hover:bg-slate-50/60">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <Link to={`/themen/${g.topic.id}`} className="block truncate text-sm font-medium text-slate-900 hover:underline">
                    {g.topic.name}
                  </Link>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                    <span className="truncate">{g.subject.name}</span>
                    <StatusBadge status={g.status} className="hidden sm:inline-flex" />
                  </div>
                </div>
                <span className={`text-lg font-semibold tabular-nums ${scoreTextClass(g.score)}`}>{g.score} %</span>
                <Button size="sm" variant="accent" asChild>
                  <Link to={`/ueben/${g.topic.id}`}>Jetzt üben</Link>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="min-w-0 xl:col-span-3">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-accent" /> Empfohlene nächste Schritte
              </CardTitle>
              <CardDescription>Abgeleitet aus deinen Quizergebnissen und Prüfungsterminen</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <SourceBadge source={aiRecs ? "ai" : "local"} />
              <Button size="icon" variant="ghost" onClick={loadAiRecs} disabled={recLoading} aria-label="Empfehlungen aktualisieren">
                <RefreshCw className={recLoading ? "animate-spin" : ""} />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {recLoading && !aiRecs ? (
              [0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)
            ) : recs.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Starte ein Quiz, damit wir dir Empfehlungen geben können.</p>
            ) : (
              recs.map((r) => (
                <div key={r.topicId + r.title} className="flex flex-col gap-3 rounded-lg border border-slate-100 bg-slate-50/50 p-4 sm:flex-row sm:items-center">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                      <Target className="h-4 w-4 shrink-0 text-accent" />
                      {r.title}
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      <span className="font-medium text-slate-600">Begründung: </span>
                      {r.reason}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={isGap(topics.find((t) => t.topic.id === r.topicId)?.score ?? null) ? `/ueben/${r.topicId}` : `/lernen?thema=${r.topicId}`}>
                      Starten <ArrowRight />
                    </Link>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 xl:col-span-2">
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle>Letzte Aktivitäten</CardTitle>
              <CardDescription>{recent[0] ? `Letzte Lerneinheit: ${fmtDate(recent[0].completedAt)}` : "Noch keine Lerneinheiten"}</CardDescription>
            </div>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/verlauf">Alle</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {recent.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Starte dein erstes Quiz im Lernmodus.</p>}
            {recent.map((s) => (
              <Link key={s.id} to={`/ergebnis/${s.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-slate-50">
                <div className={`flex h-10 w-12 shrink-0 items-center justify-center rounded-lg text-sm font-semibold tabular-nums ${s.score >= 80 ? "bg-green-50 text-good" : s.score >= 50 ? "bg-amber-50 text-amber-600" : "bg-red-50 text-bad"}`}>{s.score}%</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900">
                    {subjectName.get(s.subjectId) ?? "Gelöschtes Fach"}
                    <Badge variant={s.kind === "quiz" ? "navy" : "accent"} className="ml-2 align-middle">
                      {KIND_LABEL[s.kind]}
                    </Badge>
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {s.topicIds.length > 2 ? `${s.topicIds.length} Themen` : s.topicIds.map((t) => topicName.get(t)).filter(Boolean).join(", ")} · {s.correctAnswers}/{s.totalQuestions} richtig
                  </div>
                </div>
                <span className="shrink-0 text-xs text-slate-400">{relativeDays(s.completedAt)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Greeting({ text, sub }: { text: string; sub: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{text}</h1>
      <p className="mt-1 text-sm text-slate-500">{sub}</p>
    </div>
  );
}

function Legend() {
  return (
    <div className="hidden gap-3 text-xs text-slate-500 sm:flex">
      {[
        ["#16A34A", "≥ 80 %"],
        ["#F59E0B", "50–79 %"],
        ["#EF4444", "< 50 %"],
      ].map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2 w-2 rounded-full" style={{ background: c }} />
          {l}
        </span>
      ))}
    </div>
  );
}
