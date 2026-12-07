import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, BookOpen, CalendarDays, Clock, Layers, Plus } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/store";
import { useSubjectViews } from "@/lib/analytics";
import { daysUntil, fmtDate, relativeDays } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { EmptyState, PageHeader, ScoreBar, scoreTextClass } from "@/components/common";
import { SubjectForm } from "@/components/SubjectForm";

export default function Subjects() {
  const views = useSubjectViews();
  const addSubject = useStore((s) => s.addSubject);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get("neu") === "1");

  const setDialog = (o: boolean) => {
    setOpen(o);
    if (!o && params.has("neu")) setParams({}, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Meine Fächer"
        description="Verwalte deine Prüfungsfächer und ihre Themen."
        actions={
          <Button onClick={() => setDialog(true)}>
            <Plus /> Fach anlegen
          </Button>
        }
      />

      {views.length === 0 ? (
        <EmptyState icon={BookOpen} title="Noch keine Fächer" description="Lege dein erstes Fach mit den relevanten Prüfungsthemen an." action={<Button onClick={() => setDialog(true)}><Plus /> Fach anlegen</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {views.map((v) => {
            const exam = v.subject.examDate ? daysUntil(v.subject.examDate) : null;
            return (
              <Card key={v.subject.id} className="flex flex-col p-5 transition-shadow hover:shadow-lift">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-slate-900">{v.subject.name}</h3>
                    <p className="truncate text-xs text-slate-500">{v.subject.program ?? "Kein Studiengang angegeben"}</p>
                  </div>
                  <span className={`text-2xl font-semibold tabular-nums ${scoreTextClass(v.score)}`}>{v.score === null ? "–" : `${v.score}%`}</span>
                </div>
                <ScoreBar score={v.score} className="mt-4" />
                <div className="mt-4 grid grid-cols-2 gap-y-2 text-sm text-slate-600">
                  <span className="flex items-center gap-1.5"><Layers className="h-4 w-4 text-slate-400" /> {v.topics.length} Themen</span>
                  <span className={`flex items-center gap-1.5 ${v.gaps ? "text-bad" : ""}`}><AlertTriangle className={`h-4 w-4 ${v.gaps ? "" : "text-slate-400"}`} /> {v.gaps} offene Lücken</span>
                  <span className="flex items-center gap-1.5"><Clock className="h-4 w-4 text-slate-400" /> {v.lastActivity ? relativeDays(v.lastActivity) : "noch nie"}</span>
                  <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-slate-400" />
                    {v.subject.examDate ? (exam! >= 0 ? `in ${exam} Tagen` : fmtDate(v.subject.examDate)) : "kein Termin"}
                  </span>
                </div>
                <div className="mt-5 flex-1" />
                <Button variant="outline" asChild>
                  <Link to={`/faecher/${v.subject.id}`}>Fach öffnen</Link>
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setDialog}>
        <DialogContent>
          <DialogHeader title="Neues Fach anlegen" description="Gib das Fach und die relevanten Prüfungsthemen an." />
          <SubjectForm
            submitLabel="Fach anlegen"
            onSubmit={(v) => {
              const id = addSubject({ name: v.name, program: v.program, description: v.description, examDate: v.examDate }, v.topics);
              setDialog(false);
              toast.success(`„${v.name}“ angelegt`, {
                description: v.topics.length
                  ? `${v.topics.length} ${v.topics.length === 1 ? "Thema" : "Themen"} hinzugefügt.`
                  : "Lade jetzt Vorlesungsfolien oder Skripte hoch – daraus entstehen Themen und Quizfragen.",
              });
              navigate(`/faecher/${id}`);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
