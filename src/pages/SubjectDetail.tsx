import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, CalendarDays, ChevronRight, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { isGap } from "@shared/knowledge";
import { useStore } from "@/store";
import { useSubjectViews } from "@/lib/analytics";
import { daysUntil, fmtDate, pct } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ConfirmDialog, Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { Input } from "@/components/ui/misc";
import { ConfidenceHint, EmptyState, ScoreBar, StatusBadge, scoreTextClass } from "@/components/common";
import { SubjectForm } from "@/components/SubjectForm";
import { DocumentsCard } from "@/components/DocumentsCard";

export default function SubjectDetail() {
  const { subjectId } = useParams();
  const view = useSubjectViews().find((v) => v.subject.id === subjectId);
  const { updateSubject, deleteSubject, addTopic, deleteTopic } = useStore.getState();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [newTopic, setNewTopic] = useState("");

  if (!view) {
    return <EmptyState icon={BookOpen} title="Fach nicht gefunden" description="Dieses Fach existiert nicht (mehr)." action={<Button asChild><Link to="/faecher">Zu meinen Fächern</Link></Button>} />;
  }
  const { subject, topics } = view;
  const exam = subject.examDate ? daysUntil(subject.examDate) : null;

  const submitTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newTopic.trim();
    if (name.length < 2) return toast.error("Der Themenname ist zu kurz.");
    if (topics.some((t) => t.topic.name.toLowerCase() === name.toLowerCase())) return toast.error("Dieses Thema existiert bereits.");
    addTopic(subject.id, name);
    setNewTopic("");
    toast.success(`Thema „${name}“ hinzugefügt`);
  };

  return (
    <>
      <Link to="/faecher" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Meine Fächer
      </Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{subject.name}</h1>
          <p className="mt-1 text-sm text-slate-500">{subject.description ?? subject.program ?? "Keine Beschreibung"}</p>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-slate-600">
            <span>
              Ø Wissensstand <b className={scoreTextClass(view.score)}>{pct(view.score)}</b>
            </span>
            <span>{topics.length} Themen</span>
            <span className={view.gaps ? "text-bad" : ""}>{view.gaps} Wissenslücken</span>
            {subject.examDate && (
              <span className="flex items-center gap-1">
                <CalendarDays className="h-4 w-4 text-slate-400" /> Prüfung {fmtDate(subject.examDate)}
                {exam !== null && exam >= 0 && <span className="text-slate-400">(in {exam} Tagen)</span>}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate(`/lernen?fach=${subject.id}`)} disabled={topics.length === 0}>
            <Play /> Quiz starten
          </Button>
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil /> Bearbeiten
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="outline" className="text-bad hover:text-bad">
                <Trash2 /> Löschen
              </Button>
            }
            title={`„${subject.name}“ löschen?`}
            description="Das Fach, alle Themen sowie alle zugehörigen Quizergebnisse werden unwiderruflich gelöscht."
            confirmLabel="Endgültig löschen"
            destructive
            onConfirm={() => {
              deleteSubject(subject.id);
              toast.success("Fach gelöscht");
              navigate("/faecher");
            }}
          />
        </div>
      </div>

      <Card>
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Themen</CardTitle>
            <CardDescription>Klicke auf ein Thema für Details, Fehleranalyse und gezielte Übungen.</CardDescription>
          </div>
          <form onSubmit={submitTopic} className="flex w-full gap-2 sm:w-auto">
            <Input value={newTopic} onChange={(e) => setNewTopic(e.target.value)} placeholder="Neues Thema" maxLength={120} className="sm:w-56" />
            <Button type="submit" variant="outline">
              <Plus /> Hinzufügen
            </Button>
          </form>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {topics.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">Noch keine Themen. Füge oben ein Thema hinzu oder lade unten Vorlesungsunterlagen hoch.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-y border-slate-100 bg-slate-50/60 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-2.5">Thema</th>
                    <th className="px-3 py-2.5 w-48">Wissensstand</th>
                    <th className="px-3 py-2.5 text-right">Fragen</th>
                    <th className="px-3 py-2.5 text-right">Letzter Test</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Aktionen</th>
                  </tr>
                </thead>
                <tbody>
                  {topics.map((t) => (
                    <tr key={t.topic.id} className={`border-b border-slate-100 transition-colors hover:bg-slate-50/60 ${t.status === "critical" ? "bg-red-50/30" : ""}`}>
                      <td className="px-5 py-3">
                        <Link to={`/themen/${t.topic.id}`} className="font-medium text-slate-900 hover:underline">
                          {t.topic.name}
                        </Link>
                        <div className="mt-0.5"><ConfidenceHint confidence={t.confidence} /></div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <ScoreBar score={t.score} className="flex-1" />
                          <span className={`w-10 text-right font-semibold tabular-nums ${scoreTextClass(t.score)}`}>{pct(t.score)}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">{t.totalAttempts}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">{pct(t.lastTestScore)}</td>
                      <td className="px-3 py-3"><StatusBadge status={t.status} /></td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          {isGap(t.score) && (
                            <Button size="sm" variant="soft" asChild>
                              <Link to={`/ueben/${t.topic.id}`}>Gezielt üben</Link>
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" asChild aria-label="Thema öffnen">
                            <Link to={`/themen/${t.topic.id}`}><ChevronRight /></Link>
                          </Button>
                          <ConfirmDialog
                            trigger={<Button size="icon" variant="ghost" aria-label="Thema löschen" className="text-slate-400 hover:text-bad"><Trash2 /></Button>}
                            title={`Thema „${t.topic.name}“ löschen?`}
                            description="Das Thema und alle zugehörigen Antworten werden gelöscht. Dies kann nicht rückgängig gemacht werden."
                            confirmLabel="Löschen"
                            destructive
                            onConfirm={() => {
                              deleteTopic(t.topic.id);
                              toast.success("Thema gelöscht");
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <DocumentsCard subject={subject} topics={topics.map((t) => t.topic)} />

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader title="Fach bearbeiten" />
          <SubjectForm
            initial={subject}
            withTopics={false}
            submitLabel="Speichern"
            onSubmit={(v) => {
              updateSubject(subject.id, { name: v.name, program: v.program, description: v.description, examDate: v.examDate });
              setEditOpen(false);
              toast.success("Änderungen gespeichert");
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
