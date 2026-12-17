import type { Step } from "./steps.ts";

export type Personal = { round: 1 | 2; steps: Step[] };

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_STEPS = 4;
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max).trim() : "");

/** The steps Claude wrote for one member (about/start/<id>.json): round 1 or 2 and up to four steps. Anything unusable is undefined, so the card falls back to the built-in rules. */
export function parsePersonal(raw: string): Personal | undefined {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return undefined;
  const { round, steps } = data as { round?: unknown; steps?: unknown };
  if ((round !== 1 && round !== 2) || !Array.isArray(steps)) return undefined;
  const seen = new Set<string>();
  const out: Step[] = [];
  for (const item of steps) {
    if (out.length === MAX_STEPS) break;
    if (!item || typeof item !== "object") continue;
    const step = item as Record<string, unknown>;
    const id = typeof step.id === "string" ? step.id.trim() : "";
    const title = text(step.title, 80).replace(/\s+/g, " ");
    const hint = text(step.hint, 140).replace(/\s+/g, " ");
    const ask = text(step.ask, 600);
    if (id.length > 40 || !ID.test(id) || seen.has(id) || !title || !hint || !ask) continue;
    seen.add(id);
    out.push({ id, title, hint, ask });
  }
  return out.length ? { round, steps: out } : undefined;
}
