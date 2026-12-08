// KnowledgeMatch API-Server: kapselt alle KI-Aufrufe serverseitig,
// damit der API-Schlüssel niemals im Browser landet.
import "dotenv/config";
import express, { type Request, type Response } from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { aiAvailable, aiModel, coach, explain, generateDocumentQuestions, generateQuestions, generateStudyNotes, gradeText, recommend, AiError } from "./ai";
import {
  StudyNotesRequestSchema,
  CoachRequestSchema,
  DocumentQuestionRequestSchema,
  ExplainRequestSchema,
  GradeRequestSchema,
  QuestionRequestSchema,
  RecommendationRequestSchema,
} from "../shared/schemas";
import { createRateLimiter, envInt, limitMessage } from "./rateLimit";
import type { z } from "zod/v4";

const app = express();
// Hinter einem Hosting-Proxy (Render, Railway, Nginx …) muss TRUST_PROXY gesetzt sein,
// sonst teilen sich alle Besucher die IP des Proxys – und damit ein gemeinsames KI-Limit.
if (process.env.TRUST_PROXY) {
  const v = process.env.TRUST_PROXY;
  app.set("trust proxy", /^\d+$/.test(v) ? Number(v) : v === "true" ? true : v);
}
// 1 MB, damit Unterlagen-Text (max. 60.000 Zeichen) für die Fragengenerierung übertragen werden kann.
app.use(express.json({ limit: "1mb" }));

const limiter = createRateLimiter({
  perIpPerHour: envInt(process.env.AI_LIMIT_PER_HOUR, 40),
  globalPerDay: envInt(process.env.AI_LIMIT_PER_DAY, 500),
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, ai: aiAvailable(), model: aiAvailable() ? aiModel : null });
});

function route<S extends z.ZodType, R>(schema: S, handler: (input: z.infer<S>) => Promise<R>) {
  return async (req: Request, res: Response) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Ungültige Anfrage", details: parsed.error.issues.slice(0, 5) });
      return;
    }
    if (!aiAvailable()) {
      res.status(503).json({ error: "KI nicht konfiguriert (ANTHROPIC_API_KEY fehlt)", fallback: true });
      return;
    }
    // Erst nach der Validierung zählen: ungültige Anfragen kosten nichts.
    const limit = limiter.check(req.ip ?? "unbekannt");
    if (!limit.ok) {
      res.setHeader("Retry-After", String(limit.retryAfterSec));
      res.status(429).json({ error: limitMessage(limit), fallback: true });
      return;
    }
    try {
      res.json(await handler(parsed.data));
    } catch (err) {
      const status = err instanceof AiError ? err.status : 502;
      console.error("[ai]", err instanceof Error ? err.message : err);
      res.status(status).json({ error: err instanceof Error ? err.message : "KI-Fehler", fallback: true });
    }
  };
}

app.post("/api/ai/questions", route(QuestionRequestSchema, generateQuestions));
app.post("/api/ai/document-questions", route(DocumentQuestionRequestSchema, generateDocumentQuestions));
app.post("/api/ai/study-notes", route(StudyNotesRequestSchema, generateStudyNotes));
app.post("/api/ai/grade", route(GradeRequestSchema, gradeText));
app.post("/api/ai/explain", route(ExplainRequestSchema, explain));
app.post("/api/ai/coach", route(CoachRequestSchema, coach));
app.post("/api/ai/recommendations", route(RecommendationRequestSchema, recommend));

// Produktionsmodus: gebautes Frontend ausliefern.
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, "../dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

// Lokal bewusst API_PORT statt PORT: PORT wird von manchen Startern für den Vite-Dev-Server gesetzt.
// In Produktion gibt der Hosting-Anbieter den Port über PORT vor.
const isProd = process.env.NODE_ENV === "production";
const port = Number((isProd ? process.env.PORT : undefined) ?? process.env.API_PORT ?? 8787);
if (isProd && !fs.existsSync(dist)) {
  console.error("[start] Ordner dist/ fehlt – vorher `npm run build` ausführen.");
  process.exit(1);
}
app.listen(port, () => {
  console.log(`KnowledgeMatch ${isProd ? "läuft" : "API läuft"} auf Port ${port} – KI: ${aiAvailable() ? aiModel : "deaktiviert (lokale Funktionen)"}`);
});
