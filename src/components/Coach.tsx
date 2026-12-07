import { useEffect, useRef, useState } from "react";
import { Bot, Send, Trash2, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import type { ChatMessage } from "@shared/types";
import { LIMITS } from "@shared/schemas";
import { useStore } from "@/store";
import { useCoachData } from "@/lib/useCoachData";
import { buildContext, localCoachReply } from "@/lib/coach";
import { aiApi, aiUsable } from "@/lib/ai";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Textarea } from "./ui/misc";

const SUGGESTIONS = [
  "Warum habe ich Probleme mit Normalisierung?",
  "Erkläre mir die zweite Normalform.",
  "Was sollte ich als Nächstes lernen?",
  "Erstelle mir eine Übungsaufgabe zu Datenbanken.",
  "Welche Themen sollte ich vor meiner Prüfung wiederholen?",
];

function withSteps(reply: string, steps: string[]): string {
  return steps.length ? `${reply}\n\nNächste Schritte:\n${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : reply;
}

export function Coach() {
  const messages = useStore((s) => s.coachMessages);
  const setMessages = useStore((s) => s.setCoachMessages);
  const data = useCoachData();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<"ai" | "local" | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, loading]);

  const send = async (text: string) => {
    const content = text.trim().slice(0, LIMITS.chatMessage);
    if (!content || loading) return;
    const next: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      let reply: string;
      if (await aiUsable()) {
        try {
          const r = await aiApi.coach({ messages: next.slice(-LIMITS.chatHistory), context: buildContext(data) });
          reply = withSteps(r.reply, r.nextSteps);
          setSource("ai");
        } catch (e) {
          toast.warning("KI nicht erreichbar – lokaler Lerncoach antwortet.", { description: (e as Error).message });
          const r = localCoachReply(content, data);
          reply = withSteps(r.reply, r.nextSteps);
          setSource("local");
        }
      } else {
        await new Promise((r) => setTimeout(r, 450)); // kurze, natürliche Pause
        const r = localCoachReply(content, data);
        reply = withSteps(r.reply, r.nextSteps);
        setSource("local");
      }
      setMessages([...next, { role: "assistant", content: reply }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="flex h-[min(720px,calc(100vh-220px))] min-h-[480px] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-accent-50 p-2 text-accent"><Bot className="h-4 w-4" /></div>
          <div>
            <div className="text-sm font-semibold text-slate-900">Dein Lerncoach</div>
            <div className="text-xs text-slate-500">
              Kennt deine Fächer, Ergebnisse und Wissenslücken{source && ` · ${source === "ai" ? "Claude" : "lokaler Coach (Demo)"}`}
            </div>
          </div>
        </div>
        {messages.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setMessages([])}>
            <Trash2 /> Verlauf leeren
          </Button>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
        {messages.length === 0 && (
          <div className="mx-auto max-w-lg py-6 text-center">
            <p className="text-sm text-slate-600">Frag mich etwas zu deinem Lernstand. Ich antworte auf Basis deiner tatsächlichen Quizergebnisse – und sage dir offen, wenn die Daten nicht ausreichen.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 transition-colors hover:border-accent-200 hover:bg-accent-50 hover:text-accent-700">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
            <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", m.role === "user" ? "bg-navy text-white" : "bg-accent-50 text-accent")}>
              {m.role === "user" ? <UserIcon className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            </div>
            <div className={cn("max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed", m.role === "user" ? "rounded-tr-sm bg-navy text-white" : "rounded-tl-sm bg-slate-100 text-slate-800")}>{m.content}</div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-50 text-accent"><Bot className="h-4 w-4" /></div>
            <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm bg-slate-100 px-4 py-3">
              {[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${d}ms` }} />)}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="flex items-end gap-2 border-t border-slate-100 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <Textarea
          rows={1}
          value={input}
          maxLength={LIMITS.chatMessage}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder="Frag deinen Lerncoach … (Enter zum Senden)"
          className="min-h-[40px] resize-none"
        />
        <Button type="submit" size="icon" variant="accent" disabled={!input.trim() || loading} aria-label="Senden">
          <Send />
        </Button>
      </form>
    </Card>
  );
}
