import { Component, Suspense, useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, BrainCircuit, GraduationCap, History, Info, LayoutDashboard, Menu, RefreshCw, Settings, X } from "lucide-react";
import { useStore } from "@/store";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { EmptyState } from "@/components/common";
import { prefetchPages } from "@/pages/lazy";
import { checkAiHealth } from "@/lib/ai";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/faecher", label: "Meine Fächer", icon: BookOpen },
  { to: "/analyse", label: "Wissensanalyse", icon: BrainCircuit },
  { to: "/lernen", label: "Lernmodus", icon: GraduationCap },
  { to: "/verlauf", label: "Lernverlauf", icon: History },
  { to: "/einstellungen", label: "Einstellungen", icon: Settings },
];

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#172554" />
        <path d="M9 22V10m0 6 7-6m-7 6 7 6" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="22" cy="16" r="3.2" fill="#7C3AED" />
      </svg>
      <span className="text-[15px] font-semibold tracking-tight text-slate-900">
        Knowledge<span className="text-accent">Match</span>
      </span>
    </div>
  );
}

function useAiStatus() {
  const enabled = useStore((s) => s.settings.aiEnabled);
  const [ai, setAi] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    checkAiHealth().then((h) => alive && setAi(h.ai));
    return () => {
      alive = false;
    };
  }, [enabled]);
  if (!enabled) return { label: "KI deaktiviert", tone: "bg-slate-400" };
  if (ai === null) return { label: "KI wird geprüft…", tone: "bg-slate-300" };
  return ai ? { label: "KI aktiv (Claude)", tone: "bg-good" } : { label: "Demo-KI (lokal)", tone: "bg-warn" };
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const user = useStore((s) => s.user);
  const mode = useStore((s) => s.mode);
  const status = useAiStatus();
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-6 pt-5">
        <Logo />
      </div>
      <nav className="flex-1 space-y-0.5 px-3" aria-label="Hauptnavigation">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive ? "bg-navy text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )
            }
          >
            <item.icon className="h-[18px] w-[18px]" />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="mx-3 mb-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 rounded-full", status.tone)} />
          {status.label}
        </div>
        {mode === "demo" && <div className="mt-1 text-slate-400">Demo-Modus · lokale Daten</div>}
      </div>
      <div className="border-t border-slate-200 p-3">
        <NavLink to="/einstellungen" onClick={onNavigate} className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-slate-100">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-navy to-accent text-sm font-semibold text-white">{initials || "?"}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-slate-900">{user.name}</div>
            <div className="truncate text-xs text-slate-500">
              {user.degreeProgram || "Studiengang"} · {user.semester}. Sem.
            </div>
          </div>
          <Settings className="h-4 w-4 text-slate-400" />
        </NavLink>
      </div>
    </div>
  );
}

/** Dauerhafter Hinweis, solange die Beispieldaten aktiv sind. */
function DemoBanner() {
  const mode = useStore((s) => s.mode);
  const userName = useStore((s) => s.user.name);
  const navigate = useNavigate();
  if (mode !== "demo") return null;
  return (
    <div role="status" className="border-b border-accent-200 bg-accent-50 print:hidden">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10">
        <p className="flex items-start gap-2 text-accent-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <span className="font-medium">Demo:</span> Du siehst die Beispieldaten von {userName}. Probier alles aus – mit „Eigene Fächer anlegen“ startest du mit einem leeren Profil.
          </span>
        </p>
        <Button
          size="sm"
          variant="accent"
          className="shrink-0 self-start sm:self-auto"
          onClick={() => {
            useStore.getState().logout();
            navigate("/?profil=1");
          }}
        >
          Eigene Fächer anlegen <ArrowRight />
        </Button>
      </div>
    </div>
  );
}

function PageLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Seite wird geladen">
      <Skeleton className="h-8 w-72" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid gap-4 pt-2 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 w-full" />)}
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

/** Fängt Fehler beim Laden einer Seite ab – typischerweise nach einem Update, wenn alte Dateien nicht mehr existieren. */
class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[seite]", error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <EmptyState
        icon={RefreshCw}
        title="Diese Seite konnte nicht geladen werden"
        description="Vermutlich gibt es eine neue Version von KnowledgeMatch oder die Verbindung war kurz weg. Deine Daten sind sicher – lade die Seite einfach neu."
        action={<Button onClick={() => window.location.reload()}><RefreshCw /> Neu laden</Button>}
      />
    );
  }
}

export function AppShell() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => prefetchPages(), []);
  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block print:hidden">
        <SidebarContent />
      </aside>

      {/* Mobile Topbar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden print:hidden">
        <Logo />
        <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" onClick={() => setOpen(true)} aria-label="Menü öffnen">
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 animate-fade-in bg-white shadow-lift">
            <button className="absolute right-3 top-4 rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => setOpen(false)} aria-label="Menü schließen">
              <X className="h-5 w-5" />
            </button>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <main className="lg:pl-64 print:pl-0">
        <DemoBanner />
        <div key={location.pathname} className="mx-auto max-w-7xl animate-fade-in px-4 py-6 sm:px-6 lg:px-10 lg:py-8 print:max-w-none print:animate-none print:p-0">
          <PageErrorBoundary>
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </PageErrorBoundary>
        </div>
      </main>
    </div>
  );
}
