import { mergeSpans, rangeText, type Span } from "./dates.ts";
import { checksOn } from "./enabled.ts";
import { loadApps, makeEnv, siteToday, type Options } from "./env.ts";
import { fmt, plural } from "./format.ts";
import { markFor } from "./status.ts";
import type { Gap, Mark } from "./types.ts";

export const OFF_REPLY = "Checks are turned off on this site, so nothing was checked. The rows and totals you sent are saved. Do not turn checks on yourself; the owner does that in Settings.";

export const NEVER_FIX = "Never change a number to make it match.";

const ZERO = "with 0 for any day that had none";

function gapPiece(mark: Mark, gap: Gap): string {
  const by = gap.by === "person" ? gap.name : "Claude";
  const how = gap.note ? `${gap.how}: ${gap.note}` : gap.how;
  const page = gap.page === undefined ? "has no number" : `says ${fmt(gap.page, mark.unit)}`;
  const size = gap.gap === undefined ? "" : ` (off by ${fmt(Math.abs(gap.gap), mark.unit)})`;
  return `For ${rangeText(gap)} the site ${page} and the source total is ${fmt(gap.total, mark.unit)}${size}, sent by ${by} from a ${how}. Pull ${mark.label} again from ${mark.source} for those dates and send it again, ${ZERO}.`;
}

function problemPiece(mark: Mark, kind: string, raw: string): string {
  const text = /[.!?]$/.test(raw) ? raw : `${raw}.`;
  if (kind === "rule:No missing days") return `${text} Pull the daily rows again from ${mark.source} for those days and send them, ${ZERO}.`;
  if (kind === "rule:No double counting") {
    return text.includes("same channel") ? `${text} Send each channel once, under one spelling.` : `${text} Send either the "all" rows or the split rows, not both.`;
  }
  if (kind === "disagree") return `${text} Do not send either one again. Tell the owner and ask which is right.`;
  if (kind === "error") return `${text} Tell the owner about this error and change no numbers.`;
  return `${text} Check the rows behind these numbers against ${mark.source}.`;
}

export function problemPieces(mark: Mark): string[] {
  const pieces = [
    ...mark.gaps.filter((gap) => !gap.ok).map((gap) => gapPiece(mark, gap)),
    ...mark.problems.map((text, index) => problemPiece(mark, mark.problemKinds[index], text)),
  ];
  if (!pieces.length) {
    const used = mark.uses.filter((use) => use.status !== "matched").map((use) => `${use.label} (${use.key})`);
    pieces.push(`It is calculated from ${used.join(" and ")}. ${mark.inherited.join(" ")} Fix ${used.length === 1 ? "that number" : "those numbers"} first.`);
  }
  return pieces;
}

const problemLine = (mark: Mark) => `- ${mark.label} (${mark.key}): ${problemPieces(mark).join(" ")}`;

function monthsText(spans: Span[]): string {
  return mergeSpans(spans).map((span) => {
    const first = span.from.slice(0, 7);
    const last = span.to.slice(0, 7);
    return first === last ? first : `${first} to ${last}`;
  }).join(", ");
}

/** The plain-text answer to a push: what passed, each problem with its numbers and dates and its own fix, the totals still missing, and the end rule. */
export async function pushReply(app: string, from: string, to: string, opts: Options = {}): Promise<string> {
  if (!(opts.enabled ?? checksOn())) return OFF_REPLY;
  const apps = await loadApps(opts);
  const env = makeEnv(apps, opts.today ?? siteToday());
  const marks = [...env.metrics.values()].filter((metric) => metric.app === app && !env.stopped.has(metric.key)).map((metric) => markFor(env, metric.key, from, to));
  if (!marks.length) return `No checks are set up for ${app}. ${NEVER_FIX}`;
  const bad = marks.filter((mark) => mark.status === "problem" || mark.status === "off");
  const matched = marks.filter((mark) => mark.status === "matched").length;
  const open = marks.length - matched - bad.length;
  const tail = [bad.length ? `${bad.length} need${bad.length === 1 ? "s" : ""} a look` : "", open ? `${open} not checked yet` : ""].filter(Boolean);
  const lines = [`Checks for ${app}, ${rangeText({ from, to })}: ${matched} of ${plural(marks.length, "number")} matched the source${tail.length ? `, ${tail.join(", ")}` : ""}.`];
  lines.push(...bad.map(problemLine));

  const needing = marks.filter((mark) => mark.missing.length);
  if (needing.length) {
    const first = needing[0];
    const span = first.missing[0];
    const row = `{"metric":"${first.key}","from":"${span.from}","to":"${span.to}","value":<the source's own total>,"how":"report","note":"<which list or report>"}`;
    lines.push(`No total yet, or only part covered: ${needing.map((mark) => `${mark.label} (${mark.key}) is missing ${monthsText(mark.missing)}`).join("; ")}.`);
    lines.push(`Send one total per number per finished month in the "totals" argument, taken from the source's own count or report. Do not add up the rows you are sending. One total looks like this: ${row}`);
  }
  lines.push(NEVER_FIX);
  return lines.join("\n");
}
