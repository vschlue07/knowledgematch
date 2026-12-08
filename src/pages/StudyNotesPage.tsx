import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Bot, Download, Eye, EyeOff, FileText, Info, Lightbulb, NotebookPen, Printer, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/store";
import { notesToMarkdown } from "@/lib/studyNotes";
import { fmtDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/misc";
import { EmptyState } from "@/components/common";
import { StudyNotesDialog } from "@/components/StudyNotesDialog";

const printCard = "print:break-inside-avoid print:border-slate-300 print:shadow-none";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function StudyNotesPage() {
  const { notesId } = useParams();
  const notes = useStore((s) => s.studyNotes.find((n) => n.id === notesId));
  const doc = useStore((s) => (notes ? s.documents.find((d) => d.id === notes.documentId) : undefined));
  const subject = useStore((s) => (notes ? s.subjects.find((x) => x.id === notes.subjectId) : undefined));
  const topic = useStore((s) => (notes ? s.topics.find((t) => t.id === notes.topicId) : undefined));
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [regenerate, setRegenerate] = useState(false);
  const navigate = useNavigate();

  if (!notes) {
    return (
      <EmptyState
        icon={NotebookPen}
        title="Lernzettel nicht gefunden"
        description="Dieser Lernzettel existiert nicht (mehr). Du kannst ihn unter „Meine Fächer“ bei deinen Lernmaterialien neu erstellen."
        action={<Button asChild><Link to="/faecher">Zu meinen Fächern</Link></Button>}
      />
    );
  }

  const allShown = notes.selfTest.length > 0 && revealed.size === notes.selfTest.length;
  const toggle = (i: number) =>
    setRevealed((r) => {
      const next = new Set(r);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  const fileBase = notes.docName.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 60) || "lernzettel";

  return (
    <article className="mx-auto max-w-4xl print:max-w-none">
      {subject && (
        <Link to={`/faecher/${subject.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900 print:hidden">
          <ArrowLeft className="h-4 w-4" /> {subject.name}
        </Link>
      )}

      <header className="mb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{notes.title}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
              <span className="inline-flex min-w-0 items-center gap-1"><FileText className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{notes.docName}</span></span>
              {topic && <span>Thema „{topic.name}“</span>}
              <span>erstellt {fmtDate(notes.createdAt)}</span>
              {notes.source === "ai" ? (
                <Badge variant="accent"><Bot className="h-3 w-3" /> mit KI erstellt</Badge>
              ) : (
                <Badge variant="neutral">ohne KI zusammengestellt</Badge>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="outline" onClick={() => window.print()}><Printer /> Drucken / PDF</Button>
            <Button variant="outline" onClick={() => download(`Lernzettel_${fileBase}.md`, notesToMarkdown(notes))}><Download /> Markdown</Button>
            {doc && <Button variant="outline" onClick={() => setRegenerate(true)}><RefreshCw /> Neu erstellen</Button>}
            <ConfirmDialog
              trigger={<Button variant="ghost" size="icon" aria-label="Lernzettel löschen" className="text-slate-400 hover:text-bad"><Trash2 /></Button>}
              title="Lernzettel löschen?"
              description="Der Lernzettel wird entfernt. Das Dokument bleibt erhalten, du kannst ihn jederzeit neu erstellen."
              confirmLabel="Löschen"
              destructive
              onConfirm={() => {
                useStore.getState().deleteStudyNotes(notes.id);
                toast.success("Lernzettel gelöscht");
                navigate(subject ? `/faecher/${subject.id}` : "/faecher");
              }}
            />
          </div>
        </div>
        {notes.source === "local" && (
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 print:hidden">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            Dieser Lernzettel wurde ohne KI aus den Sätzen deiner Unterlagen zusammengestellt. Mit aktivierter KI entsteht eine
            thematisch gegliederte Zusammenfassung in eigenen Worten mit Selbsttest-Fragen.
          </p>
        )}
      </header>

      <div className="space-y-6">
        <Card className={printCard}>
          <CardHeader><CardTitle>Überblick</CardTitle></CardHeader>
          <CardContent><p className="text-[15px] leading-relaxed text-slate-700">{notes.overview}</p></CardContent>
        </Card>

        {notes.sections.length > 3 && (
          <nav aria-label="Inhalt" className="rounded-xl border border-slate-200 bg-white px-5 py-4 print:hidden">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Inhalt</div>
            <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {notes.sections.map((s, i) => (
                <li key={i} className="min-w-0">
                  <a href={`#abschnitt-${i}`} className="block truncate text-slate-700 hover:text-accent">{i + 1}. {s.heading}</a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        {notes.sections.map((s, i) => (
          <Card key={i} id={`abschnitt-${i}`} className={`scroll-mt-6 ${printCard}`}>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <CardTitle className="min-w-0">{i + 1}. {s.heading}</CardTitle>
              {s.sourceRef && <Badge variant="neutral" className="shrink-0">{s.sourceRef}</Badge>}
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-[15px] leading-relaxed text-slate-700">
                {s.points.map((p, j) => (
                  <li key={j} className="flex gap-2.5">
                    <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                    <span className="min-w-0">{p}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}

        {notes.keyTerms.length > 0 && (
          <Card className={printCard}>
            <CardHeader><CardTitle>Schlüsselbegriffe</CardTitle></CardHeader>
            <CardContent>
              <dl className="divide-y divide-slate-100">
                {notes.keyTerms.map((k, i) => (
                  <div key={i} className="grid gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[200px_1fr] sm:gap-4 print:break-inside-avoid">
                    <dt className="font-semibold text-slate-900">{k.term}</dt>
                    <dd className="text-sm leading-relaxed text-slate-700">
                      {k.definition}
                      {k.sourceRef && <span className="ml-1.5 whitespace-nowrap text-xs text-slate-400">({k.sourceRef})</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        )}

        {notes.selfTest.length > 0 && (
          <Card className={printCard}>
            <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
              <CardTitle>Selbsttest</CardTitle>
              <Button
                size="sm"
                variant="ghost"
                className="print:hidden"
                onClick={() => setRevealed(allShown ? new Set() : new Set(notes.selfTest.map((_, i) => i)))}
              >
                {allShown ? <EyeOff /> : <Eye />} {allShown ? "Antworten verbergen" : "Alle Antworten zeigen"}
              </Button>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3">
                {notes.selfTest.map((q, i) => (
                  <li key={i} className="rounded-lg border border-slate-100 p-3 print:break-inside-avoid">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium text-slate-900">{i + 1}. {q.question}</p>
                      <Button size="sm" variant="outline" className="shrink-0 print:hidden" onClick={() => toggle(i)} aria-expanded={revealed.has(i)}>
                        {revealed.has(i) ? "Verbergen" : "Antwort"}
                      </Button>
                    </div>
                    <p className={`mt-2 border-l-2 border-accent/40 pl-3 text-sm leading-relaxed text-slate-700 ${revealed.has(i) ? "" : "hidden print:block"}`}>{q.answer}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        )}

        {notes.examTips.length > 0 && (
          <Card className={`border-accent-200 bg-accent-50/40 ${printCard}`}>
            <CardHeader><CardTitle className="flex items-center gap-2"><Lightbulb className="h-4 w-4 text-accent" /> Prüfungstipps</CardTitle></CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">
                {notes.examTips.map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>

      <StudyNotesDialog doc={regenerate ? doc ?? null : null} replacing onClose={() => setRegenerate(false)} />
    </article>
  );
}
