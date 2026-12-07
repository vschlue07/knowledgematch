import { useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, BrainCircuit, Calculator } from "lucide-react";
import { KNOWLEDGE_PARAMS, isGap } from "@shared/knowledge";
import { useStore } from "@/store";
import { knowledgeTimeline, useSubjectViews, useTopicViews } from "@/lib/analytics";
import { pct } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/misc";
import { ConfidenceHint, EmptyState, PageHeader, ScoreBar, StatusBadge, scoreColor, scoreTextClass } from "@/components/common";
import { KnowledgeBarChart, TrendChart } from "@/components/charts";
import { WithHelp } from "@/components/HelpTip";

export default function Analysis() {
  const [params, setParams] = useSearchParams();
  const subjectFilter = params.get("fach") ?? "all";
  const allTopics = useTopicViews();
  const subjectViews = useSubjectViews();
  const answers = useStore((s) => s.answers);
  const sessions = useStore((s) => s.sessions);
  const navigate = useNavigate();
  const location = useLocation();

  const topics = useMemo(() => allTopics.filter((t) => subjectFilter === "all" || t.subject.id === subjectFilter), [allTopics, subjectFilter]);
  const tested = topics.filter((t) => t.score !== null);
  const sortedAsc = [...tested].sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
  const weakest = sortedAsc.slice(0, 3).filter((t) => isGap(t.score));
  const strongest = [...sortedAsc].reverse().filter((t) => !isGap(t.score)).slice(0, 3);
  const timeline = useMemo(() => knowledgeTimeline(topics.map((t) => t.topic.id), answers, sessions), [topics, answers, sessions]);

  useEffect(() => {
    if (location.hash === "#berechnung") document.getElementById("berechnung")?.scrollIntoView({ behavior: "smooth" });
  }, [location.hash]);

  if (allTopics.length === 0) {
    return (
      <>
        <PageHeader title="Wissensanalyse" />
        <EmptyState icon={BrainCircuit} title="Noch keine Daten" description="Lege Fächer an und absolviere ein Quiz – danach entsteht hier dein Wissensprofil." action={<Button asChild><Link to="/lernen">Zum Lernmodus</Link></Button>} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Wissensanalyse"
        description="Dein individuelles Wissensprofil – berechnet aus deinen tatsächlichen Antworten."
        actions={
          <Select value={subjectFilter} onChange={(e) => setParams(e.target.value === "all" ? {} : { fach: e.target.value }, { replace: true })} className="w-56" aria-label="Fach filtern">
            <option value="all">Alle Fächer</option>
            {subjectViews.map((s) => <option key={s.subject.id} value={s.subject.id}>{s.subject.name}</option>)}
          </Select>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle><WithHelp topic="knowledge">Wissensprofil</WithHelp></CardTitle>
          <CardDescription>Wissensstand, Status und Aussagekraft je Thema · schwache Themen sind hervorgehoben</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0 pb-2">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50/60 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <th className="px-5 py-2.5">Thema</th>
                <th className="px-3 py-2.5">Fach</th>
                <th className="w-52 px-3 py-2.5"><WithHelp topic="knowledge">Wissensstand</WithHelp></th>
                <th className="px-3 py-2.5"><WithHelp topic="status">Status</WithHelp></th>
                <th className="px-3 py-2.5"><WithHelp topic="confidence">Aussagekraft</WithHelp></th>
                <th className="px-5 py-2.5 text-right" />
              </tr>
            </thead>
            <tbody>
              {[...topics].sort((a, b) => (a.score ?? 101) - (b.score ?? 101)).map((t) => (
                <tr key={t.topic.id} className={`border-b border-slate-100 ${t.status === "critical" ? "bg-red-50/40" : t.status === "needs_work" ? "bg-amber-50/30" : ""}`}>
                  <td className="px-5 py-3">
                    <Link to={`/themen/${t.topic.id}`} className={`hover:underline ${isGap(t.score) ? "font-semibold text-slate-900" : "font-medium text-slate-800"}`}>{t.topic.name}</Link>
                  </td>
                  <td className="px-3 py-3 text-slate-500">{t.subject.name}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <ScoreBar score={t.score} className="flex-1" />
                      <span className={`w-10 text-right font-semibold tabular-nums ${scoreTextClass(t.score)}`}>{pct(t.score)}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3"><StatusBadge status={t.status} /></td>
                  <td className="px-3 py-3"><ConfidenceHint confidence={t.confidence} attempts={t.totalAttempts} />{t.confidence === "none" && <span className="text-xs text-slate-400">Keine Daten</span>}</td>
                  <td className="px-5 py-3 text-right">
                    {isGap(t.score) ? (
                      <Button size="sm" variant="soft" asChild><Link to={`/ueben/${t.topic.id}`}>Gezielt üben</Link></Button>
                    ) : t.score === null ? (
                      <Button size="sm" variant="ghost" asChild><Link to={`/lernen?thema=${t.topic.id}`}>Testen</Link></Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="min-w-0 xl:col-span-3">
          <CardHeader>
            <CardTitle>Wissensstand je Thema</CardTitle>
            <CardDescription>Klicke auf einen Balken, um das Thema zu öffnen</CardDescription>
          </CardHeader>
          <CardContent>
            <KnowledgeBarChart data={[...topics].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).map((t) => ({ id: t.topic.id, name: t.topic.name, score: t.score }))} onSelect={(id) => navigate(`/themen/${id}`)} />
          </CardContent>
        </Card>
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <RankCard title="Schwächste Themen" icon={<ArrowDownRight className="h-4 w-4 text-bad" />} items={weakest} empty="Keine Wissenslücken in dieser Auswahl." action />
          <RankCard title="Stärkste Themen" icon={<ArrowUpRight className="h-4 w-4 text-good" />} items={strongest} empty="Noch kein Thema mit mindestens 65 %." />
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="min-w-0 xl:col-span-3">
          <CardHeader>
            <CardTitle>Fortschrittsentwicklung</CardTitle>
            <CardDescription>Testergebnis je Lerneinheit und durchschnittlicher Wissensstand der ausgewählten Themen</CardDescription>
          </CardHeader>
          <CardContent>{timeline.length ? <TrendChart data={timeline} /> : <p className="py-16 text-center text-sm text-slate-500">Noch keine Quizdurchläufe.</p>}</CardContent>
        </Card>
        <Card className="min-w-0 xl:col-span-2">
          <CardHeader>
            <CardTitle>Gesamtübersicht nach Fächern</CardTitle>
            <CardDescription>Heatmap: jedes Feld ist ein Thema</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {subjectViews.map((s) => (
              <div key={s.subject.id}>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <Link to={`/faecher/${s.subject.id}`} className="font-medium text-slate-800 hover:underline">{s.subject.name}</Link>
                  <span className={`font-semibold tabular-nums ${scoreTextClass(s.score)}`}>{pct(s.score)}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {s.topics.map((t) => (
                    <Link key={t.topic.id} to={`/themen/${t.topic.id}`} title={`${t.topic.name}: ${pct(t.score)}`}
                      className="flex h-9 min-w-[44px] flex-1 items-center justify-center rounded-md text-xs font-semibold text-white transition-transform hover:scale-105"
                      style={{ background: scoreColor(t.score), opacity: t.score === null ? 0.5 : 0.55 + (Math.abs((t.score ?? 50) - 50) / 50) * 0.45 }}>
                      {t.score === null ? "–" : t.score}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card id="berechnung" className="mt-6 scroll-mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Calculator className="h-4 w-4 text-accent" /> So wird der Wissensstand berechnet</CardTitle>
          <CardDescription>Transparente Softwarelogik – keine KI-Schätzung</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 text-sm text-slate-600 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="rounded-lg bg-slate-50 p-4 font-mono text-[13px] text-slate-800">
              Wissensstand = (Σ g·p + 50 %·k) / (Σ g + k)
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li><b>p</b> = erreichte Punkte je Antwort (0–1; Teilpunkte bei Mehrfachauswahl und Freitext)</li>
              <li><b>g</b> = Gewicht = Schwierigkeit × Aktualität × Art</li>
              <li><b>k</b> = {KNOWLEDGE_PARAMS.priorWeight}: neutrale Vorannahme, damit wenige Antworten nicht zu 0 % oder 100 % führen (2 richtige Antworten ⇒ 75 %, nicht 100 %)</li>
            </ul>
          </div>
          <div className="space-y-2">
            <p><b>Schwierigkeit:</b> einfach ×{KNOWLEDGE_PARAMS.difficultyWeight.easy}, mittel ×{KNOWLEDGE_PARAMS.difficultyWeight.medium}, schwer ×{KNOWLEDGE_PARAMS.difficultyWeight.hard}</p>
            <p><b>Aktualität:</b> Halbwertszeit {KNOWLEDGE_PARAMS.halfLifeDays} Tage, mindestens {KNOWLEDGE_PARAMS.minRecencyFactor * 100} % Restgewicht</p>
            <p><b>Art:</b> Quiz und Verständnistest ×1, Übungsfragen (mit vorheriger Erklärung) ×{KNOWLEDGE_PARAMS.kindWeight.practice}</p>
            <p><b>Aussagekraft:</b> gewichtete Datenbasis unter {KNOWLEDGE_PARAMS.lowEvidence} ⇒ „Noch nicht ausreichend getestet“, ab {KNOWLEDGE_PARAMS.reliableEvidence} ⇒ „belastbar eingeschätzt“</p>
            <p><b>Status:</b> ≥ 80 % sehr gut · 65–79 % gut · 45–64 % Verbesserungsbedarf · &lt; 45 % kritische Wissenslücke</p>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

function RankCard({ title, icon, items, empty, action }: { title: string; icon: React.ReactNode; items: ReturnType<typeof useTopicViews>; empty: string; action?: boolean }) {
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2">{icon} {title}</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 && <p className="text-sm text-slate-500">{empty}</p>}
        {items.map((t) => (
          <div key={t.topic.id} className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <Link to={`/themen/${t.topic.id}`} className="block truncate text-sm font-medium text-slate-800 hover:underline">{t.topic.name}</Link>
              <ScoreBar score={t.score} className="mt-1" />
            </div>
            <span className={`w-10 text-right text-sm font-semibold tabular-nums ${scoreTextClass(t.score)}`}>{pct(t.score)}</span>
            {action && <Button size="sm" variant="soft" asChild><Link to={`/ueben/${t.topic.id}`}>Üben</Link></Button>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
