import { useNavigate } from "react-router-dom";
import { NotebookPen } from "lucide-react";
import { toast } from "sonner";
import type { StudyDocument } from "@shared/types";
import { useStore } from "@/store";
import { obtainStudyNotes } from "@/lib/studyNotes";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogHeader } from "./ui/dialog";
import { LongTaskProgress, useLongTask } from "./LongTask";

/** Erstellt (bzw. ersetzt) den Lernzettel zu einem Dokument und öffnet ihn anschließend. */
export function StudyNotesDialog({ doc, onClose, replacing = false }: { doc: StudyDocument | null; onClose: () => void; replacing?: boolean }) {
  const task = useLongTask();
  const loading = task.running;
  const navigate = useNavigate();
  const subjects = useStore((s) => s.subjects);
  const topics = useStore((s) => s.topics);

  const start = async () => {
    if (!doc) return;
    await task.run(async (hooks) => {
      const subjectName = subjects.find((s) => s.id === doc.subjectId)?.name ?? "";
      const topicName = topics.find((t) => t.id === doc.topicId)?.name ?? "";
      const res = await obtainStudyNotes({ doc, subjectName, topicName, ...hooks });
      if (res.notes.sections.length === 0) {
        toast.error("Kein Lernzettel erstellt", { description: res.notice ?? "Im Dokument wurde zu wenig zusammenhängender Text gefunden." });
        return;
      }
      if (res.notice) toast.info(res.notice);
      useStore.getState().saveStudyNotes(res.notes);
      toast.success(replacing ? "Lernzettel neu erstellt" : "Lernzettel erstellt");
      onClose();
      navigate(`/lernzettel/${res.notes.id}`);
    });
  };

  return (
    <Dialog open={Boolean(doc)} onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent>
        <DialogHeader title={replacing ? "Lernzettel neu erstellen" : "Lernzettel erstellen"} description={doc?.name} />
        <div className="space-y-5">
          {loading ? (
            <LongTaskProgress
              task={task}
              expectedAiSec={doc && doc.charCount > 30_000 ? 90 : 50}
              labels={{ ai: `Die KI liest „${doc?.name ?? ""}“ und schreibt deinen Lernzettel …`, local: "Lernzettel wird lokal aus deinen Unterlagen zusammengestellt …" }}
              slowHint="Bei umfangreichen Unterlagen kann das bis zu 3 Minuten dauern."
            />
          ) : (
            <div className="space-y-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <p>
                <strong className="text-slate-800">Mit KI:</strong> eine thematisch gegliederte Zusammenfassung in ganzen Sätzen, Schlüsselbegriffe mit Definition,
                Selbsttest-Fragen und Prüfungstipps – jeweils mit Fundstelle.
              </p>
              <p>
                <strong className="text-slate-800">Ohne KI:</strong> KnowledgeMatch stellt die Kernaussagen und Definitionen aus deinen Unterlagen nach Folientiteln bzw.
                Kapiteln geordnet zusammen.
              </p>
              {replacing && <p>Der bisherige Lernzettel zu diesem Dokument wird ersetzt.</p>}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={loading}>Abbrechen</Button>
            <Button onClick={start} loading={loading}>
              {!loading && <NotebookPen />} {loading ? "Lernzettel wird erstellt …" : "Lernzettel erstellen"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
