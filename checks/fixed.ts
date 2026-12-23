import { clean } from "./clean.ts";
import { monthEnd } from "./dates.ts";
import { fixedRows, saveFixed, takeFixed, type Fixed } from "./db.ts";
import { fmt } from "./format.ts";
import { midSentence } from "./rules.ts";

const FITS = 180;

/** What was wrong, in a few words, from a calculation problem of this kind. */
export function reasonOf(kind: string, problem: string): string {
  const repeated = /^(\d+) (.+?) (?:is|are) in there more than once/.exec(problem);
  if (kind === "rule:No repeats" && repeated) {
    return repeated[1] === "1" ? `one ${repeated[2]} was counted twice` : `${repeated[1]} ${repeated[2]} were counted twice`;
  }
  const doubled = /counts the same (.+) twice/.exec(problem);
  if (kind === "rule:No double counting" && doubled) return `${doubled[1]} was counted twice`;
  if (kind === "rule:No missing days") return "some days had no data";
  if (kind === "rule:Same channels") return "a channel was counted on one side only";
  if (kind === "rule:Parts add up") return "its parts didn't add up to the total";
  if (kind === "rule:Same last day") return "its two sides stopped on different days";
  if (kind === "error") return "there was an error in how it was worked out";
  return midSentence(problem.replace(/[.!?]+$/, ""));
}

function when({ from, to }: Fixed, today: string): string {
  const year = from.slice(0, 4);
  if (to !== monthEnd(from)) return year;
  const month = new Date(`${from}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  return year === today.slice(0, 4) ? month : `${month} ${year}`;
}

const sentence = (row: Fixed, today: string) =>
  `${when(row, today)} ${midSentence(clean(row.label, 60))} went from ${fmt(row.before, row.unit)} to ${fmt(row.after!, row.unit)}; ${clean(row.reason, 80)}.`;

const span = (row: Fixed) => Date.parse(row.to) - Date.parse(row.from);

/**
 * One note for every fixed number not yet told, a number with several problems named once. `undo` puts them back when
 * it can't be sent.
 */
export function fixedNote(today: string) {
  const mine = fixedRows().filter((row) => row.after !== null && takeFixed(row.id));
  if (!mine.length) return undefined;
  const numbers = new Map<string, Fixed>();
  for (const row of mine) {
    const known = numbers.get(row.metric);
    if (!known || span(row) < span(known)) numbers.set(row.metric, row);
  }
  const [first, ...rest] = [...numbers.values()].map((row) => sentence(row, today));
  const both = [first, ...rest].join(" ");
  const more = `${first} ${rest.length} more ${rest.length === 1 ? "number" : "numbers"} changed too.`;
  return {
    title: rest.length ? "Numbers were fixed" : "A number was fixed",
    body: !rest.length ? first : rest.length === 1 && both.length <= FITS ? both : more,
    undo: () => mine.forEach(saveFixed),
  };
}
