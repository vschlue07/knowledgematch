// Begrenzt KI-Anfragen, damit eine öffentlich erreichbare Instanz keine unkontrollierten
// API-Kosten verursacht: pro Besucher (IP) je Stunde und für alle zusammen je Tag.
// Bewusst im Speicher: genügt für eine einzelne Server-Instanz; nach einem Neustart beginnen die Zähler neu.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface RateLimitOptions {
  perIpPerHour: number;
  globalPerDay: number;
  now?: () => number;
}

export type RateLimitResult = { ok: true; remaining: number } | { ok: false; scope: "ip" | "global"; retryAfterSec: number };

export function createRateLimiter({ perIpPerHour, globalPerDay, now = Date.now }: RateLimitOptions) {
  const hits = new Map<string, number[]>();
  let global: number[] = [];
  let calls = 0;

  function prune(t: number) {
    global = global.filter((x) => t - x < DAY);
    for (const [ip, list] of hits) {
      const kept = list.filter((x) => t - x < HOUR);
      if (kept.length) hits.set(ip, kept);
      else hits.delete(ip);
    }
  }

  return {
    check(ip: string): RateLimitResult {
      const t = now();
      if (++calls % 200 === 0) prune(t);

      global = global.filter((x) => t - x < DAY);
      if (globalPerDay > 0 && global.length >= globalPerDay) {
        return { ok: false, scope: "global", retryAfterSec: Math.ceil((global[0] + DAY - t) / 1000) };
      }
      const list = (hits.get(ip) ?? []).filter((x) => t - x < HOUR);
      if (perIpPerHour > 0 && list.length >= perIpPerHour) {
        hits.set(ip, list);
        return { ok: false, scope: "ip", retryAfterSec: Math.ceil((list[0] + HOUR - t) / 1000) };
      }
      list.push(t);
      hits.set(ip, list);
      global.push(t);
      return { ok: true, remaining: perIpPerHour > 0 ? perIpPerHour - list.length : Infinity };
    },
  };
}

export function limitMessage(r: Extract<RateLimitResult, { ok: false }>): string {
  const min = Math.max(1, Math.ceil(r.retryAfterSec / 60));
  const wait = min >= 90 ? `ca. ${Math.round(min / 60)} Std.` : `ca. ${min} Min.`;
  return r.scope === "ip"
    ? `KI-Limit erreicht – wieder verfügbar in ${wait}`
    : `Tageslimit der KI erreicht – wieder verfügbar in ${wait}`;
}

/** Liest eine nicht-negative Ganzzahl aus einer Umgebungsvariable (0 = unbegrenzt). */
export function envInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value.trim() !== "" && Number.isInteger(n) && n >= 0 ? n : fallback;
}
