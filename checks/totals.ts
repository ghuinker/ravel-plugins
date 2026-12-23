import { allTotals, deletePersonTotals, insertTotals } from "./db.ts";
import { isDate } from "./dates.ts";
import { loadApps, siteToday, type Options } from "./env.ts";
import type { How, Total, TotalRow, Who } from "./types.ts";

const HOWS: How[] = ["list", "report", "query"];

/** The JSON Schema of the `totals` argument an MCP tool or hook passes to recordTotals. */
export const TOTALS_INPUT = {
  type: "array",
  description:
    "One total per number per finished month (or other finished period), taken from the source's own count or report. Do not add up the rows you are sending. Money is in dollars.",
  items: {
    type: "object",
    required: ["metric", "from", "to", "value", "how"],
    properties: {
      metric: { type: "string", description: 'The number\'s key, such as "sales.revenue".' },
      from: { type: "string", description: "First day, YYYY-MM-DD." },
      to: { type: "string", description: "Last day, YYYY-MM-DD. It must be before today." },
      value: { type: "number", description: "The source's own total for those days. Money in dollars." },
      how: { type: "string", enum: HOWS, description: "How you pulled it: from a list, a report or a query." },
      note: { type: "string", description: "Which list, report or query." },
    },
  },
} as const;

/** Takes back a person's own total for these dates (all its history), so a typo can be undone. Claude's totals stay. Returns how many rows went. */
export const removeTotal = (metric: string, from: string, to: string): number => deletePersonTotals(metric, from, to);

/** Validates every row, then writes them all, or writes nothing and throws one message that names each problem. */
export async function recordTotals(rows: TotalRow[], who: Who, opts: Options & { at?: number } = {}): Promise<{ saved: number; unchanged: number }> {
  if (!Array.isArray(rows) || !rows.length) throw new Error("Send at least one total.");
  const at = opts.at ?? Date.now();
  const today = opts.today ?? siteToday(at);
  const units = new Map((await loadApps(opts)).flatMap((app) => app.metrics.map((metric) => [metric.key, metric.unit])));
  const name = who.by === "claude" ? who.name?.trim() || "Claude" : who.name?.trim() ?? "";
  const errors: string[] = [];
  if (who.by !== "claude" && who.by !== "person") errors.push('"by" must be claude or person.');
  if (who.by === "person" && !name) errors.push("A total from a person needs their name.");

  const clean: Omit<Total, "id">[] = [];
  rows.forEach((row, index) => {
    const where = `Total ${index + 1}`;
    const problems: string[] = [];
    if (!row || typeof row !== "object") return errors.push(`${where} is not an object.`);
    if (typeof row.metric !== "string" || !units.has(row.metric)) {
      problems.push(`${JSON.stringify(row.metric)} is not a number with a check. Known: ${[...units.keys()].join(", ") || "none"}`);
    }
    if (!isDate(row.from)) problems.push(`from must be a date like 2026-01-01, not ${JSON.stringify(row.from)}`);
    if (!isDate(row.to)) problems.push(`to must be a date like 2026-11-30, not ${JSON.stringify(row.to)}`);
    if (isDate(row.from) && isDate(row.to)) {
      if (row.from > row.to) problems.push("from is after to");
      else if (row.to >= today) problems.push(`the period ends on ${row.to}, which is not over yet (today is ${today}); send it after its last day`);
    }
    if (typeof row.value !== "number" || !Number.isFinite(row.value)) problems.push("value must be a number");
    if (!HOWS.includes(row.how)) problems.push("how must be list, report or query");
    if (row.note !== undefined && typeof row.note !== "string") problems.push("note must be text");
    if (problems.length) return errors.push(`${where}: ${problems.join("; ")}.`);
    const unit = units.get(row.metric);
    const cents = Math.round(row.value * 100);
    const value = unit === "money" ? cents : unit === "dollars" ? cents / 100 : row.value;
    clean.push({ metric: row.metric, from: row.from, to: row.to, value, by: who.by, name, how: row.how, note: row.note?.trim() ?? "", at });
  });
  if (errors.length) throw new Error(`Nothing was saved. ${errors.join(" ")}`);

  const existing = allTotals();
  const fresh = clean.filter((row) => {
    const newest = existing.filter((t) => t.metric === row.metric && t.from === row.from && t.to === row.to && t.by === row.by).pop();
    return !(newest && newest.value === row.value && newest.how === row.how && newest.note === row.note && newest.name === row.name);
  });
  insertTotals(fresh);
  return { saved: fresh.length, unchanged: clean.length - fresh.length };
}
