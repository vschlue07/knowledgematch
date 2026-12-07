import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, History } from "lucide-react";
import { useStore } from "@/store";
import { knowledgeTimeline, totalLearningSeconds } from "@/lib/analytics";
import { fmtDateTime, fmtDuration, fmtHours } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Select } from "@/components/ui/misc";
import { EmptyState, PageHeader, scoreTextClass } from "@/components/common";
import { TrendChart } from "@/components/charts";

const KIND_LABEL = { quiz: "Quiz", practice: "Übung", check: "Verständnistest" } as const;

export default function HistoryPage() {
  const sessions = useStore((s) => s.sessions);
  const answers = useStore((s) => s.answers);
  const subjects = useStore((s) => s.subjects);
  const topics = useStore((s) => s.topics);
  const navigate = useNavigate();
  const [filter, setFilter] = useState("all");

  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const topicName = new Map(topics.map((t) => [t.id, t.name]));
  const filtered = useMemo(() => sessions.filter((s) => filter === "all" || s.subjectId === filter).sort((a, b) => b.completedAt.localeCompare(a.completedAt)), [sessions, filter]);
  const topicIds = useMemo(() => topics.filter((t) => filter === "all" || t.subjectId === filter).map((t) => t.id), [topics, filter]);
  const timeline = useMemo(() => knowledgeTimeline(topicIds, answers, sessions.filter((s) => filter === "all" || s.subjectId === filter)), [topicIds, answers, sessions, filter]);

  if (sessions.length === 0) {
    return (
      <>
        <PageHeader title="Lernverlauf" />
        <EmptyState icon={History} title="Noch keine Lerneinheiten" description="Hier erscheinen alle Quizdurchläufe, Übungen und Verständnistests." action={<Button asChild><Link to="/lernen">Erstes Quiz starten</Link></Button>} />
      </>
    );
  }

  const avg = filtered.length ? Math.round(filtered.reduce((x, s) => x + s.score, 0) / filtered.length) : 0;

  return (
    <>
      <PageHeader
        title="Lernverlauf"
        description={`${filtered.length} Lerneinheiten · ${fmtHours(totalLearningSeconds(filtered))} Lernzeit · Ø ${avg} % Punktzahl`}
        actions={
          <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-56" aria-label="Fach filtern">
            <option value="all">Alle Fächer</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>Leistung über die Zeit</CardTitle>
          <CardDescription>Punktzahl je Lerneinheit und daraus berechneter durchschnittlicher Wissensstand</CardDescription>
        </CardHeader>
        <CardContent>{timeline.length ? <TrendChart data={timeline} height={280} /> : <p className="py-12 text-center text-sm text-slate-500">Keine Daten für diese Auswahl.</p>}</CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Alle Durchläufe</CardTitle>
          <CardDescription>Klicke auf einen Eintrag, um das Ergebnis erneut anzusehen</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0 pb-2">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50/60 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <th className="px-5 py-2.5">Datum</th>
                <th className="px-3 py-2.5">Art</th>
                <th className="px-3 py-2.5">Fach</th>
                <th className="px-3 py-2.5">Thema</th>
                <th className="px-3 py-2.5 text-right">Punktzahl</th>
                <th className="px-3 py-2.5 text-right">Fragen</th>
                <th className="px-3 py-2.5 text-right">Dauer</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} onClick={() => navigate(`/ergebnis/${s.id}`)} className="cursor-pointer border-b border-slate-100 transition-colors hover:bg-slate-50">
                  <td className="whitespace-nowrap px-5 py-3 text-slate-600">{fmtDateTime(s.completedAt)}</td>
                  <td className="px-3 py-3"><Badge variant={s.kind === "quiz" ? "navy" : "accent"}>{KIND_LABEL[s.kind]}</Badge></td>
                  <td className="px-3 py-3 font-medium text-slate-800">{subjectName.get(s.subjectId) ?? "Gelöscht"}</td>
                  <td className="max-w-[240px] truncate px-3 py-3 text-slate-600">{s.topicIds.length > 2 ? `${s.topicIds.length} Themen` : s.topicIds.map((t) => topicName.get(t) ?? "–").join(", ")}</td>
                  <td className={`px-3 py-3 text-right font-semibold tabular-nums ${scoreTextClass(s.score)}`}>{s.score} %</td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-600">{s.correctAnswers}/{s.totalQuestions}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-600">{fmtDuration(s.durationSec)}</td>
                  <td className="px-5 py-3 text-right text-slate-400"><ChevronRight className="inline h-4 w-4" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
