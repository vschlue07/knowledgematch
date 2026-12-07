import * as React from "react";
import { Bot, Cpu, FileText, Info, type LucideIcon } from "lucide-react";
import { CONFIDENCE_LABEL, STATUS_LABEL, type Confidence, type KnowledgeStatus } from "@shared/knowledge";
import { Badge } from "./ui/misc";
import { cn } from "@/lib/utils";
import type { HelpKey } from "@/lib/help";
import { HelpTip } from "./HelpTip";

/** Farbskala laut Designvorgabe: ≥80 grün, 50–79 orange, <50 rot. */
export function scoreColor(score: number | null): string {
  if (score === null) return "#94A3B8";
  if (score >= 80) return "#16A34A";
  if (score >= 50) return "#F59E0B";
  return "#EF4444";
}
export function scoreTextClass(score: number | null): string {
  if (score === null) return "text-slate-400";
  if (score >= 80) return "text-good";
  if (score >= 50) return "text-amber-600";
  return "text-bad";
}

const statusVariant: Record<KnowledgeStatus, "good" | "okay" | "warn" | "bad" | "neutral"> = {
  very_good: "good",
  good: "okay",
  needs_work: "warn",
  critical: "bad",
  untested: "neutral",
};
export function StatusBadge({ status, className }: { status: KnowledgeStatus; className?: string }) {
  return (
    <Badge variant={statusVariant[status]} className={className}>
      <span className={cn("h-1.5 w-1.5 rounded-full", { good: "bg-good", okay: "bg-emerald-500", warn: "bg-warn", bad: "bg-bad", neutral: "bg-slate-400" }[statusVariant[status]])} />
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export function ConfidenceHint({ confidence, attempts, className }: { confidence: Confidence; attempts?: number; className?: string }) {
  if (confidence === "none") return null;
  const low = confidence === "low";
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", low ? "text-amber-700" : "text-slate-500", className)} title={attempts !== undefined ? `${attempts} Antworten` : undefined}>
      <Info className="h-3 w-3" />
      {CONFIDENCE_LABEL[confidence]}
    </span>
  );
}

export function ScoreBar({ score, className }: { score: number | null; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-slate-100", className)}>
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${score ?? 0}%`, background: scoreColor(score) }} />
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, sub, tone = "navy", help }: { icon: LucideIcon; label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "navy" | "accent" | "good" | "bad"; help?: HelpKey }) {
  const tones = { navy: "bg-navy-50 text-navy", accent: "bg-accent-50 text-accent", good: "bg-green-50 text-good", bad: "bg-red-50 text-bad" };
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card transition-shadow hover:shadow-lift">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-sm font-medium text-slate-500">
          {label}
          {help && <HelpTip topic={help} />}
        </span>
        <span className={cn("rounded-lg p-2", tones[tone])}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-slate-100 p-3 text-slate-500">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SourceBadge({ source }: { source: "ai" | "local" | "document" }) {
  if (source === "document")
    return (
      <Badge variant="navy">
        <FileText className="h-3 w-3" /> Aus deinen Unterlagen
      </Badge>
    );
  return source === "ai" ? (
    <Badge variant="accent">
      <Bot className="h-3 w-3" /> KI-generiert
    </Badge>
  ) : (
    <Badge variant="neutral">
      <Cpu className="h-3 w-3" /> Demo-Inhalt (lokal)
    </Badge>
  );
}

export function Delta({ value, suffix = " PP" }: { value: number; suffix?: string }) {
  const cls = value > 0 ? "text-good" : value < 0 ? "text-bad" : "text-slate-500";
  return <span className={cn("font-semibold tabular-nums", cls)}>{value > 0 ? "+" : ""}{value}{suffix}</span>;
}
