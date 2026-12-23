import { dayText, rangeDays } from "./dates.ts";
import { fmt, fmtShort } from "./format.ts";
import { forOwnerKind, leadGap } from "./status.ts";
import type { Gap, Mark } from "./types.ts";

export const NEVER_FIX = "Never change a number to make it match.";

/** The words for a mark: its tooltip and the panel's badge. A big gap is shortened (2.0M) unless `exact` is set. */
export function shortLabel(mark: Mark, exact = false): string {
  if (mark.status === "matched") return "Matches the source";
  if (mark.inheritedOnly) return `Uses ${mark.inheritedFrom}`;
  if (mark.status === "off" || mark.status === "problem") {
    const lead = leadGap(mark);
    if (lead?.gap !== undefined) return `Off by ${(exact ? fmt : fmtShort)(Math.abs(lead.gap), mark.unit)}`;
    if (lead) return "Site has none";
    return mark.status === "off" ? "Off" : "Needs a look";
  }
  return mark.typedIn ? "Typed in" : "Not checked";
}

/** One sentence that says where the number stands. */
export function sentence(mark: Mark): string {
  if (mark.status === "matched") return `Matches the source${mark.through ? ` through ${dayText(mark.through)}` : ""}.`;
  if (mark.inheritedOnly) return `${mark.inherited.join(" ")} It has no problem of its own.`;
  const worst = leadGap(mark);
  if (worst) {
    const size = worst.gap === undefined ? "" : `Off by ${fmt(Math.abs(worst.gap), mark.unit)}. `;
    return `${size}${gapText(mark, worst)}`;
  }
  if (mark.status === "off") return mark.inherited[0] ?? "This number is off.";
  if (mark.status === "problem") return mark.problems[0] ?? mark.inherited[0] ?? "Something is wrong with this number.";
  if (mark.typedIn) return "This number is typed in by hand, so there is nothing to compare it with.";
  return `${mark.reason ?? "Not checked yet"}.`;
}

const gapText = (mark: Mark, gap: Gap) =>
  `For ${rangeDays(gap)} ${gap.page === undefined ? "the site has no number" : `the site says ${fmt(gap.page, mark.unit)}`} and ${mark.source} says ${fmt(gap.total, mark.unit)}.`;

const sentenced = (text: string) => /[.!?]$/.test(text) ? text : `${text}.`;

function advice(mark: Mark, kind: string): string {
  if (kind === "rule:No missing days") return `Get the rows for those days from ${mark.source} again.`;
  if (kind === "rule:No double counting" || kind === "rule:No repeats") return "Find where they are counted twice and fix the calculation or the import.";
  if (kind === "rule:Same channels") return "Count both sides over the same channels.";
  if (kind === "error") return "Fix the error in the code.";
  return `Check the rows behind this number against ${mark.source}.`;
}

/** What Claude has to fix: one entry per calculation problem of the number's own. */
export const problemPieces = (mark: Mark): string[] =>
  mark.problems.flatMap((text, index) => forOwnerKind(mark.problemKinds[index]) ? [] : [`${sentenced(text)} ${advice(mark, mark.problemKinds[index])}`]);

/** What only the owner can settle: a total the site doesn't match, two totals or places that differ, or data that hasn't arrived. */
export function ownerPieces(mark: Mark): string[] {
  const gaps = mark.gaps.filter((gap) => !gap.ok).map((gap) => `${mark.label}: ${gapText(mark, gap)}`);
  return [...gaps, ...mark.problems.filter((_, index) => forOwnerKind(mark.problemKinds[index])).map((text) => `${mark.label}: ${text}`)];
}

/** One sentence naming the number, dates and calculation problem, or undefined when its calculation is fine. */
export function fixSentence(mark: Mark): string | undefined {
  const problems = mark.problems.filter((_, index) => !forOwnerKind(mark.problemKinds[index]));
  if (!problems.length) return undefined;
  const joined = problems.map((text) => text.replace(/[.!?]+$/, "")).join("; ");
  return `${mark.label} (${mark.key}) is calculated wrong for ${rangeDays(mark)}: ${joined}.`;
}

/** The message that opens a chat asking Claude to explain a gap without changing anything. */
export function explainMessage(mark: Mark): string {
  const totals = mark.gaps.map((gap) => `${rangeDays(gap)}: the site says ${gap.page === undefined ? "nothing" : fmt(gap.page, mark.unit)}, the source total is ${fmt(gap.total, mark.unit)}`).join("; ");
  const state = mark.status === "problem" ? mark.problems.join(" ") : mark.reason ?? "";
  return `Explain what is wrong with ${mark.label} (${mark.key}) for ${rangeDays(mark)}. The site shows ${mark.value === undefined ? "no number" : fmt(mark.value, mark.unit)}.${totals ? ` Totals I have: ${totals}.` : ""}${state ? ` The check says: ${state}` : ""} Source: ${mark.source}. Say what you confirmed and what you are guessing. Change nothing.`;
}
