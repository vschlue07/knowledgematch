import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HelpCircle, X } from "lucide-react";
import { HELP, type HelpKey } from "@/lib/help";
import { cn } from "@/lib/utils";

const MARGIN = 8;
const WIDTH = 320;

/**
 * Kleines „?“ neben einem Begriff. Ein Klick (oder Enter/Leertaste) öffnet eine kurze Erklärung;
 * Escape, ein Klick daneben oder Scrollen schließt sie. Funktioniert mit Maus, Touch und Tastatur.
 */
export function HelpTip({ topic, className, label }: { topic: HelpKey; className?: string; label?: string }) {
  const help = HELP[topic];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(WIDTH, vw - 2 * MARGIN);
    const left = Math.min(Math.max(r.left + r.width / 2 - width / 2, MARGIN), vw - width - MARGIN);
    // Unten ist mehr Platz → darunter, sonst darüber
    setPos(r.bottom < vh * 0.6 ? { left, top: r.bottom + 6, width } : { left, bottom: vh - r.top + 6, width });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label ?? `Erklärung: ${help.title}`}
        className={cn("inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full align-middle text-slate-400 transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40", open && "text-accent", className)}
      >
        <HelpCircle className="h-4 w-4" />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-label={help.title}
            className="fixed z-[60] animate-fade-in rounded-xl border border-slate-200 bg-white p-4 text-left text-sm font-normal normal-case tracking-normal text-slate-600 shadow-lift"
            style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: pos.width }}
          >
            <div className="mb-1.5 flex items-start justify-between gap-2">
              <div className="font-semibold text-slate-900">{help.title}</div>
              <button type="button" onClick={() => setOpen(false)} className="-mr-1 -mt-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Erklärung schließen">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2 leading-relaxed">{help.body}</div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Überschrift mit angehängtem Hilfe-Symbol. */
export function WithHelp({ children, topic }: { children: ReactNode; topic: HelpKey }) {
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <HelpTip topic={topic} />
    </span>
  );
}
