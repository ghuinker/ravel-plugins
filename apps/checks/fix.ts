import { rangeText } from "./dates.ts";
import { dayText, fmt } from "./format.ts";
import { NEVER_FIX, problemPieces } from "./reply.ts";
import type { Mark } from "./types.ts";

const span = (mark: Mark) => rangeText({ from: dayText(mark.from), to: dayText(mark.to) });

const exampleRow = (mark: Mark) => {
  const missing = mark.missing[0];
  if (!missing) return "";
  return ` One total looks like this: {"metric":"${mark.key}","from":"${missing.from}","to":"${missing.to}","value":<the source's own total>,"how":"report","note":"<which list or report>"}`;
};

/** The message the owner pastes to their own Claude to fix a flagged number. */
export function fixMessage(mark: Mark): string {
  const head = `The Checks page on my site flagged ${mark.label} (${mark.key}) for ${span(mark)}.`;
  const pieces = problemPieces(mark);
  if (mark.missing.length && !pieces.length) {
    const months = mark.missing.map((gap) => rangeText(gap)).join(", ");
    pieces.push(`It has no total from the source for: ${months}. Pull one total per finished month from ${mark.source}, taken from its own count or report, and send them in the "totals" argument. Do not add up the rows you are sending.${exampleRow(mark)}`);
  }
  return [head, ...pieces, NEVER_FIX].join(" ");
}

/** The message that opens a chat asking Claude to explain a gap without changing anything. */
export function explainMessage(mark: Mark): string {
  const totals = mark.gaps.map((gap) => `${rangeText(gap)}: the site says ${gap.page === undefined ? "nothing" : fmt(gap.page, mark.unit)}, the source total is ${fmt(gap.total, mark.unit)}`).join("; ");
  const state = mark.status === "problem" ? mark.problems.join(" ") : mark.reason ?? "";
  return `Explain the gap in ${mark.label} (${mark.key}) for ${span(mark)}. The site shows ${mark.value === undefined ? "no number" : fmt(mark.value, mark.unit)}.${totals ? ` Totals I have: ${totals}.` : ""}${state ? ` The check says: ${state}` : ""} Source: ${mark.source}. Say what you confirmed and what you are guessing. Change nothing.`;
}
