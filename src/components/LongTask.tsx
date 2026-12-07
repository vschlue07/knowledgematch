import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Zap } from "lucide-react";
import type { TaskHooks, TaskStage } from "@/lib/learning";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface TaskState {
  stage: TaskStage;
  startedAt: number;
  stageStartedAt: number;
}

/** Steuert einen langen Vorgang (Fragen erstellen): Zwischenstände, Startzeit und „Ohne KI fortfahren“. */
export function useLongTask() {
  const [state, setState] = useState<TaskState | null>(null);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const run = useCallback(async <T,>(fn: (hooks: Required<TaskHooks>) => Promise<T>): Promise<T> => {
    const c = new AbortController();
    ctrl.current = c;
    const now = Date.now();
    setState({ stage: "checking", startedAt: now, stageStartedAt: now });
    try {
      return await fn({
        signal: c.signal,
        onStage: (stage) => setState((p) => (p && p.stage !== stage ? { ...p, stage, stageStartedAt: Date.now() } : p)),
      });
    } finally {
      if (ctrl.current === c) ctrl.current = null;
      setState(null);
    }
  }, []);

  const skipAi = useCallback(() => ctrl.current?.abort(), []);
  return { running: state !== null, state, run, skipAi };
}

export interface StageLabels {
  checking?: string;
  ai: string;
  local: string;
}

const DEFAULT_CHECKING = "Verbindung zur KI wird geprüft …";

function fmtElapsed(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, "0")} Min.` : `${s} Sek.`;
}

/**
 * Fortschrittsanzeige für Vorgänge ohne echten Prozentwert: zeigt den aktuellen Schritt,
 * die vergangene Zeit und einen geschätzten Balken. Bei der KI lässt sich jederzeit lokal weitermachen.
 */
export function LongTaskProgress({
  task,
  labels,
  expectedAiSec,
  slowHint,
  className,
}: {
  task: ReturnType<typeof useLongTask>;
  labels: StageLabels;
  /** Typische Dauer des KI-Schritts – steuert nur den geschätzten Balken. */
  expectedAiSec: number;
  /** Zusätzlicher Hinweis, wenn es länger dauert. */
  slowHint?: string;
  className?: string;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!task.state) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [task.state]);
  if (!task.state) return null;

  const { stage, startedAt, stageStartedAt } = task.state;
  const elapsed = Math.max(0, Math.round((now - startedAt) / 1000));
  const stageSec = Math.max(0, (now - stageStartedAt) / 1000);
  // Geschätzter Fortschritt: nähert sich 92 % an, erreicht 100 % erst wenn fertig.
  const pct = stage === "checking" ? 4 : stage === "local" ? 92 : 5 + 87 * (1 - Math.exp(-stageSec / expectedAiSec));
  const slow = stage === "ai" && stageSec > 12;
  const label = stage === "checking" ? labels.checking ?? DEFAULT_CHECKING : labels[stage];

  return (
    <div className={cn("rounded-lg border border-accent-100 bg-accent-50/50 p-4", className)} role="status" aria-live="polite">
      <div className="flex items-start gap-2.5 text-sm">
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="font-medium text-slate-800">{label}</div>
          <div className="mt-0.5 text-xs text-slate-500">
            {stage === "ai" ? `Läuft seit ${fmtElapsed(elapsed)} · üblich sind etwa ${expectedAiSec < 60 ? `${expectedAiSec} Sek.` : `${Math.round(expectedAiSec / 60)} Min.`}` : `Läuft seit ${fmtElapsed(elapsed)}`}
          </div>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white" aria-hidden>
        <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
      </div>
      {slow && (
        <div className="mt-3 flex flex-col gap-2 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p>{slowHint ?? "Die KI braucht gerade etwas länger."} Du kannst auch sofort ohne KI weitermachen.</p>
          <Button size="sm" variant="outline" className="shrink-0 self-start sm:self-auto" onClick={task.skipAi}>
            <Zap /> Ohne KI fortfahren
          </Button>
        </div>
      )}
    </div>
  );
}
