import { addDays, daysApart } from "@ravel/date.ts";
import { clean } from "./clean.ts";
import { dayText, eachDay, rangeDays, runsOf } from "./dates.ts";
import { fmt, isMoney, plural } from "./format.ts";
import type { Finding, Rule, RuleContext, Unit } from "./types.ts";

const named = (label: string, rule: Rule): Rule => Object.assign(rule, { label });

const SHOWN = 4;
const NAMED = 3;
const plain = (channel: string) => channel.toLowerCase().replace(/[\s_-]+/g, "");

/** Another number's value in `unit`, so cents and dollars compare as the same amount. */
function amount(on: RuleContext, key: string, unit: Unit, from: string, to: string): number | undefined {
  const value = on.value(key, from, to);
  const have = on.unitOf(key);
  if (value === undefined || have === unit || !isMoney(have) || !isMoney(unit)) return value;
  return unit === "money" ? Math.round(value * 100) : value / 100;
}

/** "December 17", with the year when it isn't `today`'s. */
function since(day: string, today: string): string {
  const year = day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year, timeZone: "UTC" });
}

const EVER = "2000-01-01";

/**
 * The range has a row for every day. `daysWith` returns the days that have rows; end a month with `monthEnd`, since a date
 * like 11-31 is refused.
 * A gap with data on both sides counts from `minRun` days, so a quiet weekend passes; an outside total catches shorter ones.
 * A gap with no data after it, up to today, is data that hasn't arrived, in a finished range too: up to `late` days
 * pass, and a longer one is the owner's to see to.
 */
export function noMissingDays(daysWith: (from: string, to: string) => string[], { late = 4, minRun = 3 } = {}): Rule {
  return named("No missing days", (from, to, on) => {
    const have = new Set(daysWith(from, to));
    let missing = eachDay(from, to).filter((day) => !have.has(day));
    const found: Finding[] = [];
    if (!have.has(to) && !daysWith(addDays(to, 1), addDays(on.yesterday, 1)).length) {
      const last = [...have].sort().pop() ?? daysWith(EVER, addDays(from, -1)).sort().pop();
      missing = missing.filter((day) => !!last && day < last);
      if (daysApart(last ?? addDays(from, -1), on.yesterday) > late) {
        found.push({ kind: "late", text: last ? `Nothing has come in since ${since(last, on.yesterday)}.` : "Nothing has come in for these dates." });
      }
    }
    const long = runsOf(missing).filter((run) => eachDay(run.from, run.to).length >= minRun);
    if (long.length) {
      const count = missing.filter((day) => long.some((run) => day >= run.from && day <= run.to)).length;
      const list = long.slice(0, SHOWN).map(rangeDays).join(", ") + (long.length > SHOWN ? `, and ${long.length - SHOWN} more` : "");
      found.unshift({ text: `No data for ${plural(count, "day")}: ${list}.` });
    }
    return found.length ? found : undefined;
  });
}

/**
 * Nothing is counted twice: `repeats` returns the identifiers (order numbers, invoice numbers) that appear more than
 * once in the range. `what` is one of them, such as "order".
 */
export function noRepeats(repeats: (from: string, to: string) => (string | number)[], what: string): Rule {
  return named("No repeats", (from, to) => {
    const found = repeats(from, to);
    if (!found.length) return undefined;
    const list = found.slice(0, NAMED).map((id) => clean(id)).join(", ") + (found.length > NAMED ? ` and ${found.length - NAMED} more` : "");
    return `${plural(found.length, what)} ${found.length === 1 ? "is" : "are"} in there more than once: ${list}.`;
  });
}

/**
 * "all" is a total of the split channels, so rows for both count everything twice. Two channel names that differ only in
 * case, spaces, dashes or underscores ("google ads" and "google_ads") are one channel twice. `channels` returns the channels that have rows.
 */
export function noDoubleCount(channels: (from: string, to: string) => string[], what: string): Rule {
  return named("No double counting", (from, to) => {
    const found = channels(from, to);
    const split = found.filter((channel) => channel !== "all");
    if (found.includes("all") && split.length) {
      return `${what} has rows for "all" and for ${split.slice(0, SHOWN).map((channel) => clean(channel)).join(", ")}, so adding them counts the same ${what} twice.`;
    }
    const same = new Map<string, string[]>();
    for (const channel of split) same.set(plain(channel), [...(same.get(plain(channel)) ?? []), channel]);
    const twins = [...same.values()].find((names) => names.length > 1);
    if (twins) return `${what} has rows for ${twins.slice(0, SHOWN).map((name) => `"${clean(name)}"`).join(" and ")}, which look like the same channel, so adding them counts the same ${what} twice.`;
    return undefined;
  });
}

const listed = (names: string[]) => {
  const shown = names.length > SHOWN ? [...names.slice(0, SHOWN), `${names.length - SHOWN} more`] : names;
  return shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
};

export const midSentence = (label: string) => /^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label;

type Channels = { label: string; channels: (from: string, to: string) => string[] };

/**
 * Every channel with results has the input behind them, so "conversions / clicks" never counts conversions from a channel
 * with no clicks. A channel with input and no results yet passes. Each side has a plural `label` and returns its channels
 * with a value over 0 in the range. A side that only has "all" isn't split by channel, so the rule says nothing.
 */
export function sameChannels(results: Channels, inputs: Channels): Rule {
  return named("Same channels", (from, to) => {
    const [made, fed] = [results, inputs].map((side) => new Map(side.channels(from, to).map((channel) => [plain(channel), channel])));
    if ([made, fed].some((found) => found.size === 1 && found.has("all"))) return undefined;
    const alone = [...made].filter(([id]) => !fed.has(id)).map(([, name]) => clean(name));
    if (!alone.length) return undefined;
    return `${results.label} include ${listed(alone)}, which ${alone.length === 1 ? "has" : "have"} no ${midSentence(inputs.label)}.`;
  });
}

/** The parts add up to the total, within `tolerance` in the total's unit. Says nothing while one of them has no number. */
export function partsAddUp(parts: string[], total: string, tolerance = 0): Rule {
  return named("Parts add up", (from, to, on) => {
    const unit = on.unitOf(total);
    const sum = parts.map((part) => amount(on, part, unit, from, to));
    const whole = on.value(total, from, to);
    if (whole === undefined || sum.some((value) => value === undefined)) return undefined;
    const added = (sum as number[]).reduce((a, b) => a + b, 0);
    if (Math.abs(added - whole) <= tolerance + 1e-6) return undefined;
    return `${parts.map(on.label).join(" + ")} adds up to ${fmt(added, unit)}, but ${on.label(total)} is ${fmt(whole, unit)}.`;
  });
}

/** This number equals another one over the same dates. Either could be the right one, so the owner settles a difference. */
export function sameAs(other: string, tolerance = 0): Rule {
  return named("Same as another number", (from, to, on) => {
    const mine = on.value(on.key, from, to);
    const theirs = amount(on, other, on.unit, from, to);
    if (mine === undefined || theirs === undefined || Math.abs(mine - theirs) <= tolerance + 1e-6) return undefined;
    const apart = on.app(on.key) !== on.app(other);
    const at = (key: string) => apart ? `${on.label(key)} on the ${on.app(key).replace(/[-_]+/g, " ")} page` : on.label(key);
    return [{ kind: "differ", text: `${at(on.key)} is ${fmt(mine, on.unit)}, but ${at(other)} is ${fmt(theirs, on.unit)} for the same dates.` }];
  });
}

type Source = { label: string; lastDay: (from: string, to: string) => string | undefined };

/**
 * The parts of a ratio stop within `within` days of each other (3 unless an option says otherwise). A source that stops
 * early with nothing after the range, up to today, is late data for the owner; one that went on is a mistake in the
 * calculation.
 */
export function sameDates(...args: (Source | { within: number })[]): Rule {
  const sources = args.filter((arg) => "lastDay" in arg);
  const within = args.find((arg) => "within" in arg)?.within ?? 3;
  return named("Same last day", (from, to, on) => {
    const days = sources.map((source) => ({ source, label: source.label, day: source.lastDay(from, to) }));
    const latest = days.map((entry) => entry.day ?? "").sort().pop();
    if (!latest) return undefined;
    const early = days.filter((entry) => daysApart(entry.day ?? addDays(from, -1), latest) > within);
    if (!early.length) return undefined;
    const stopped = early.filter(({ source }) => !source.lastDay(addDays(to, 1), addDays(on.yesterday, 1)));
    const found = stopped.map(({ label, day }): Finding => ({
      kind: "late",
      text: day ? `Nothing has come in for ${label} since ${since(day, on.yesterday)}.` : `Nothing has come in for ${label} in these dates.`,
    }));
    if (stopped.length < early.length) {
      found.unshift({ text: `These stop on different days: ${days.map((entry) => `${entry.label} on ${entry.day ? dayText(entry.day) : "no day"}`).join(", ")}.` });
    }
    return found;
  });
}
