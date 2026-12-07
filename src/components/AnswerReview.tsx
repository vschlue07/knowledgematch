import { CheckCircle2, CircleDashed, MinusCircle, XCircle } from "lucide-react";
import type { Question, QuizAnswer } from "@shared/types";
import { Badge } from "./ui/misc";
import { cn } from "@/lib/utils";
import { useStore } from "@/store";

function givenText(q: Question, a: QuizAnswer): string {
  if (a.given === null || (Array.isArray(a.given) && a.given.length === 0) || a.given === "") return "Übersprungen";
  if (typeof a.given === "string") return a.given;
  return a.given.map((i) => q.options[i] ?? "?").join(" · ");
}

/** Einzelauswertung: gegebene vs. richtige Antwort inkl. Begründung. */
export function AnswerReview({ items }: { items: { question: Question | undefined; answer: QuizAnswer }[] }) {
  const documents = useStore((s) => s.documents);
  const docName = (id?: string) => documents.find((d) => d.id === id)?.name;
  return (
    <ol className="space-y-3">
      {items.map(({ question: q, answer: a }, i) => {
        if (!q) return null;
        const skipped = a.given === null || (Array.isArray(a.given) && a.given.length === 0) || a.given === "";
        const partial = !a.isCorrect && a.credit > 0;
        const Icon = skipped ? CircleDashed : a.isCorrect ? CheckCircle2 : partial ? MinusCircle : XCircle;
        return (
          <li key={a.id} className={cn("rounded-lg border p-4", a.isCorrect ? "border-slate-100" : partial ? "border-amber-100 bg-amber-50/30" : "border-red-100 bg-red-50/30")}>
            <div className="flex gap-3">
              <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", skipped ? "text-slate-400" : a.isCorrect ? "text-good" : partial ? "text-amber-500" : "text-bad")} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="whitespace-pre-line font-medium text-slate-900">
                    {i + 1}. {q.text}
                  </p>
                  {partial && <Badge variant="warn">{Math.round(a.credit * 100)} % Punkte</Badge>}
                </div>
                <dl className="mt-2 grid gap-1 text-sm">
                  <div className="flex gap-2">
                    <dt className="w-32 shrink-0 text-slate-500">Deine Antwort:</dt>
                    <dd className={cn(skipped ? "italic text-slate-400" : a.isCorrect ? "text-good" : "text-slate-800")}>{givenText(q, a)}</dd>
                  </div>
                  {!a.isCorrect && (
                    <div className="flex gap-2">
                      <dt className="w-32 shrink-0 text-slate-500">Richtig wäre:</dt>
                      <dd className="text-good">{q.type === "text" ? q.sampleAnswer : q.correct.map((c) => q.options[c]).join(" · ")}</dd>
                    </div>
                  )}
                </dl>
                {a.feedback && q.type === "text" && !skipped && <p className="mt-2 text-sm text-slate-600"><span className="font-medium">Bewertung{a.gradedBy === "ai" ? " (KI)" : ""}: </span>{a.feedback}</p>}
                <p className="mt-2 text-sm text-slate-600">
                  <span className="font-medium">{a.isCorrect ? "Warum das richtig ist: " : "Erklärung: "}</span>
                  {q.explanation}
                </p>
                {!a.isCorrect && q.commonMistakes && q.commonMistakes !== "—" && <p className="mt-1 text-sm text-amber-700"><span className="font-medium">Typischer Fehler: </span>{q.commonMistakes}</p>}
                {q.sourceRef && (
                  <p className="mt-1 text-xs text-slate-500">
                    Nachlesen: {docName(q.documentId) ? `${docName(q.documentId)} · ` : ""}{q.sourceRef}
                  </p>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
