import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, FileText, Loader2, NotebookPen, Presentation, Sparkles, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import type { DifficultySetting, StudyDocument, Subject, Topic } from "@shared/types";
import { useStore } from "@/store";
import { ACCEPTED_EXTENSIONS, extractDocument, topicNameFromFile } from "@/lib/extract";
import { obtainDocumentQuestions } from "@/lib/learning";
import { cn, fmtDate } from "@/lib/utils";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { ConfirmDialog, Dialog, DialogContent, DialogHeader } from "./ui/dialog";
import { Badge, Label, Segmented, Select } from "./ui/misc";
import { LongTaskProgress, useLongTask } from "./LongTask";
import { HelpTip } from "./HelpTip";
import { StudyNotesDialog } from "./StudyNotesDialog";

/** Gesamtbudget für gespeicherten Dokumenttext im Browser (localStorage ist begrenzt). */
const MAX_TOTAL_CHARS = 1_500_000;
const NEW_TOPIC = "__new";

const UNIT: Record<StudyDocument["fileType"], [string, string]> = {
  pdf: ["Seite", "Seiten"],
  pptx: ["Folie", "Folien"],
  docx: ["Abschnitt", "Abschnitte"],
  txt: ["Abschnitt", "Abschnitte"],
  md: ["Abschnitt", "Abschnitte"],
};

function uniqueName(name: string, existing: string[]) {
  const lower = new Set(existing.map((n) => n.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;
  let i = 2;
  while (lower.has(`${name} (${i})`.toLowerCase())) i++;
  return `${name} (${i})`;
}

interface UploadItem {
  key: string;
  name: string;
  status: "working" | "done" | "error";
  message: string;
}

export function DocumentsCard({ subject, topics }: { subject: Subject; topics: Topic[] }) {
  const allDocuments = useStore((s) => s.documents);
  const questions = useStore((s) => s.questions);
  const studyNotes = useStore((s) => s.studyNotes);
  const documents = allDocuments.filter((d) => d.subjectId === subject.id);
  const [target, setTarget] = useState<string>(NEW_TOPIC);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [quizDoc, setQuizDoc] = useState<StudyDocument | null>(null);
  const [notesDoc, setNotesDoc] = useState<StudyDocument | null>(null);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  const update = (key: string, patch: Partial<UploadItem>) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const handleFiles = async (files: FileList | File[]) => {
    const list = [...files];
    if (list.length === 0) return;
    for (const file of list) {
      const key = `${file.name}-${file.size}-${Date.now()}-${Math.random()}`;
      const item: UploadItem = { key, name: file.name, status: "working", message: "Wird gelesen …" };
      setUploads((u) => [item, ...u].slice(0, 6));
      try {
        const res = await extractDocument(file, (m) => update(key, { message: m }));
        const store = useStore.getState();
        const used = store.documents.reduce((n, d) => n + d.charCount, 0);
        if (used + res.charCount > MAX_TOTAL_CHARS) {
          throw new Error("Der lokale Speicher für Unterlagen ist voll. Lösche ältere Dokumente und versuche es erneut.");
        }
        let topicId = target;
        if (target === NEW_TOPIC) {
          const names = store.topics.filter((t) => t.subjectId === subject.id).map((t) => t.name);
          topicId = store.addTopic(subject.id, uniqueName(topicNameFromFile(file.name), names));
        }
        store.addDocument({
          subjectId: subject.id,
          topicId,
          name: file.name.slice(0, 200),
          fileType: res.fileType,
          sizeBytes: file.size,
          sections: res.sections,
          charCount: res.charCount,
          truncated: res.truncated,
        });
        const unit = UNIT[res.fileType];
        update(key, {
          status: "done",
          message: `${res.sections.length} ${res.sections.length === 1 ? unit[0] : unit[1]} gelesen${res.truncated ? " · gekürzt (Text sehr lang)" : ""}`,
        });
      } catch (e) {
        update(key, { status: "error", message: (e as Error).message || "Die Datei konnte nicht gelesen werden." });
      }
    }
  };

  const topicName = (id: string) => topics.find((t) => t.id === id)?.name ?? "—";

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>Lernmaterialien</CardTitle>
        <CardDescription>Lade Vorlesungsfolien oder Skripte hoch – KnowledgeMatch erstellt daraus Quizfragen und Lernzettel zu genau deinem Stoff.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <div className="space-y-1.5">
            <Label htmlFor="doc-topic">Thema zuordnen</Label>
            <Select id="doc-topic" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value={NEW_TOPIC}>Neues Thema aus Dateiname</option>
              {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
            <p className="text-xs text-slate-500">Die Datei wird in deinem Browser ausgelesen; gespeichert wird nur der Text. Bei aktiver KI wird der Text zur Fragen- und Lernzettel-Erstellung an den Server gesendet.</p>
          </div>
          <label
            htmlFor="doc-input"
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); void handleFiles(e.dataTransfer.files); }}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
              dragging ? "border-accent bg-accent-50/60" : "border-slate-200 hover:border-accent/50 hover:bg-slate-50",
            )}
          >
            <UploadCloud className="h-8 w-8 text-accent" />
            <span className="text-sm font-medium text-slate-800">Dateien hierher ziehen oder klicken zum Auswählen</span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              PDF, PowerPoint (.pptx), Word (.docx), TXT oder Markdown · max. 30 MB
              <HelpTip topic="uploadFormats" label="Welche Dateien funktionieren?" />
            </span>
            <input
              id="doc-input"
              ref={inputRef}
              type="file"
              multiple
              accept={[...ACCEPTED_EXTENSIONS, "application/pdf"].join(",")}
              className="sr-only"
              onChange={(e) => { if (e.target.files) void handleFiles(e.target.files); e.target.value = ""; }}
            />
          </label>
        </div>

        {uploads.length > 0 && (
          <ul className="space-y-1.5" aria-live="polite">
            {uploads.map((u) => (
              <li key={u.key} className={cn("flex items-start gap-2 rounded-lg px-3 py-2 text-sm", u.status === "error" ? "bg-red-50 text-red-700" : "bg-slate-50 text-slate-700")}>
                {u.status === "working" ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-accent" /> : u.status === "done" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-good" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
                <span className="min-w-0"><span className="font-medium">{u.name}</span> – {u.message}</span>
              </li>
            ))}
          </ul>
        )}

        {documents.length === 0 ? (
          <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Noch keine Unterlagen hochgeladen.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
            {documents.map((d) => {
              const count = questions.filter((q) => q.documentId === d.id).length;
              const notes = studyNotes.find((n) => n.documentId === d.id);
              const unit = UNIT[d.fileType];
              const Icon = d.fileType === "pptx" ? Presentation : FileText;
              return (
                <li key={d.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy"><Icon className="h-4 w-4" /></div>
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-900" title={d.name}>{d.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>{d.sections.length} {d.sections.length === 1 ? unit[0] : unit[1]}</span>
                        <span>{d.charCount.toLocaleString("de-DE")} Zeichen</span>
                        <span>{count} {count === 1 ? "Frage" : "Fragen"} erstellt</span>
                        <span>hochgeladen {fmtDate(d.createdAt)}</span>
                        {d.truncated && <Badge variant="warn">gekürzt</Badge>}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      aria-label="Thema des Dokuments"
                      value={d.topicId}
                      onChange={(e) => { useStore.getState().updateDocument(d.id, { topicId: e.target.value }); toast.success(`Zugeordnet zu „${topicName(e.target.value)}“`); }}
                      className="w-48"
                    >
                      {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </Select>
                    <Button size="sm" variant="accent" onClick={() => setQuizDoc(d)}>
                      <Sparkles /> Quiz erstellen
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => (notes ? navigate(`/lernzettel/${notes.id}`) : setNotesDoc(d))}>
                      <NotebookPen /> {notes ? "Lernzettel öffnen" : "Lernzettel"}
                    </Button>
                    <ConfirmDialog
                      trigger={<Button size="icon" variant="ghost" aria-label="Dokument löschen" className="text-slate-400 hover:text-bad"><Trash2 /></Button>}
                      title={`„${d.name}“ entfernen?`}
                      description={`Der gespeicherte Text${notes ? " und der Lernzettel werden" : " wird"} gelöscht. Bereits erstellte Fragen und deine Ergebnisse bleiben erhalten.`}
                      confirmLabel="Entfernen"
                      destructive
                      onConfirm={() => { useStore.getState().deleteDocument(d.id); toast.success("Dokument entfernt"); }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <StudyNotesDialog doc={notesDoc} onClose={() => setNotesDoc(null)} />
      <DocumentQuizDialog doc={quizDoc} subject={subject} topicName={quizDoc ? topicName(quizDoc.topicId) : ""} onClose={() => setQuizDoc(null)} />
    </Card>
  );
}

const DIFFS: { v: DifficultySetting; l: string }[] = [
  { v: "easy", l: "Einfach" },
  { v: "medium", l: "Mittel" },
  { v: "hard", l: "Schwer" },
  { v: "mixed", l: "Gemischt" },
];

function DocumentQuizDialog({ doc, subject, topicName, onClose }: { doc: StudyDocument | null; subject: Subject; topicName: string; onClose: () => void }) {
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState<DifficultySetting>("mixed");
  const task = useLongTask();
  const loading = task.running;
  const navigate = useNavigate();

  const start = async () => {
    if (!doc) return;
    await task.run(async (hooks) => {
      const store = useStore.getState();
      const existing = store.questions.filter((q) => q.documentId === doc.id);
      const res = await obtainDocumentQuestions({ doc, subjectName: subject.name, topicName, count, difficulty, existing, ...hooks });
      if (res.questions.length === 0) {
        toast.error("Keine Fragen erstellt", { description: res.notice });
        return;
      }
      if (res.notice) toast.info(res.notice);
      store.addQuestions(res.questions);
      store.startQuiz({
        kind: "quiz",
        subjectId: subject.id,
        topicIds: [doc.topicId],
        difficulty,
        questionIds: res.questions.map((q) => q.id),
        source: res.source === "ai" ? "ai" : "document",
      });
      onClose();
      navigate("/quiz");
    });
  };

  return (
    <Dialog open={Boolean(doc)} onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent>
        <DialogHeader title="Quiz aus Unterlagen erstellen" description={doc ? `${doc.name} · Thema „${topicName}“` : undefined} />
        <div className="space-y-5">
          <div>
            <Label>Anzahl der Fragen</Label>
            <Segmented options={[5, 10, 15, 20].map((c) => ({ v: c, l: String(c) }))} value={count} onChange={setCount} />
          </div>
          <div>
            <Label>Schwierigkeitsgrad</Label>
            <Segmented options={DIFFS} value={difficulty} onChange={setDifficulty} />
          </div>
          {loading ? (
            <LongTaskProgress
              task={task}
              expectedAiSec={doc && doc.charCount > 30_000 ? 90 : 45}
              labels={{ ai: `Die KI liest „${doc?.name ?? ""}“ und schreibt ${count} Fragen …`, local: "Fragen werden lokal aus deinen Unterlagen erstellt …" }}
              slowHint="Bei umfangreichen Unterlagen kann das bis zu 3 Minuten dauern."
            />
          ) : (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Mit KI entstehen Verständnis- und Anwendungsfragen mit Fundstelle. Ohne KI erzeugt KnowledgeMatch lokal Lückentext-, Wahr/Falsch-, Mehrfachauswahl- und Definitionsfragen direkt aus den Sätzen deiner Unterlagen. Die Fragen werden dem Thema hinzugefügt und auch in späteren Quizzes verwendet.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={loading}>Abbrechen</Button>
            <Button onClick={start} loading={loading}>
              {!loading && <Sparkles />} {loading ? "Fragen werden erstellt …" : "Fragen erstellen & starten"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
