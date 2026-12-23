// An app lists its numbers in checks.ts (`export const metrics: Metric[]`, named by `plugs = { checks: "./checks" }` in its
// app.ts) and puts `badge(key)` after each one. A number that passes shows nothing. README.md has the rest.
export { loadChecks } from "./page.ts";
export type { Checks } from "./page.ts";
export { actions, card } from "./card.ts";
export { evaluate } from "./evaluate.ts";
export type { Evaluation } from "./evaluate.ts";
export { noDoubleCount, noMissingDays, noRepeats, partsAddUp, sameAs, sameChannels, sameDates } from "./rules.ts";
export { recordTotals, removeTotal, TOTALS_INPUT } from "./totals.ts";
export { perLoad } from "./load.ts";
export { monthEnd, monthStart } from "./dates.ts";
export { NEVER_FIX, sentence, shortLabel } from "./words.ts";
export type { Options } from "./env.ts";
export type { ChecksFile, Gap, Mark, Metric, Rule, RuleContext, Status, Total, TotalRow, Unit, Who } from "./types.ts";
