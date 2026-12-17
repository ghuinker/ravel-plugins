import { addDays } from "../../lib/time.ts";
import { eachDay, rangeText, runsOf } from "./dates.ts";
import { plural } from "./format.ts";
import type { Lookup, Rule } from "./types.ts";

const named = (label: string, rule: Rule): Rule => Object.assign(rule, { label });

const SHOWN = 4;
const plain = (channel: string) => channel.toLowerCase().replace(/[\s_-]+/g, "");

/**
 * The range has no hole of `minRun` days or more in a row (a day with nothing should be sent as 0). `daysWith` returns the days that have rows.
 * A gap of one or two days passes, since a quiet weekend sends no rows; an outside total is what catches those.
 * When the range ends yesterday, up to `lag` missing days at its end are ignored, since the push for the latest days comes later. A range that ended earlier counts every long hole.
 */
export function noMissingDays(daysWith: (from: string, to: string) => string[], lag = 2, minRun = 3): Rule {
  return named("No missing days", (from, to, _lookup, _key, yesterday) => {
    const have = new Set(daysWith(from, to));
    let missing = eachDay(from, to).filter((day) => !have.has(day));
    let tail = 0;
    while (tail < missing.length && missing[missing.length - 1 - tail] === addDays(to, -tail)) tail++;
    if (to === yesterday && tail > 0 && tail <= lag) missing = missing.slice(0, missing.length - tail);
    const long = runsOf(missing).filter((run) => eachDay(run.from, run.to).length >= minRun);
    if (!long.length) return undefined;
    missing = missing.filter((day) => long.some((run) => day >= run.from && day <= run.to));
    const runs = long.map(rangeText);
    const list = runs.slice(0, SHOWN).join(", ") + (runs.length > SHOWN ? `, and ${runs.length - SHOWN} more` : "");
    return `No rows for ${plural(missing.length, "day")}: ${list}. A day with none must be sent as 0.`;
  });
}

/**
 * "all" is a total of the split channels, so rows for both count everything twice. Two channel names that differ only in case, spaces, dashes or underscores ("google ads" and "google_ads") are the same channel sent twice.
 * `channels` returns the channels that have rows.
 */
export function noDoubleCount(channels: (from: string, to: string) => string[], metric: string): Rule {
  return named("No double counting", (from, to) => {
    const found = channels(from, to);
    const split = found.filter((channel) => channel !== "all");
    if (found.includes("all") && split.length) {
      return `${metric} has rows for "all" and for ${split.join(", ")}, so adding them counts the same ${metric} twice.`;
    }
    const same = new Map<string, string[]>();
    for (const channel of split) same.set(plain(channel), [...(same.get(plain(channel)) ?? []), channel]);
    const twins = [...same.values()].find((names) => names.length > 1);
    if (twins) return `${metric} has rows for ${twins.map((name) => `"${name}"`).join(" and ")}, which look like the same channel, so adding them counts the same ${metric} twice.`;
    return undefined;
  });
}

/** The parts add up to the total, within `tolerance`. Says nothing while one of them has no number. */
export function partsAddUp(parts: string[], total: string, tolerance = 0): Rule {
  return named("Parts add up", (from, to, lookup: Lookup) => {
    const sum = parts.map((part) => lookup(part, from, to));
    const whole = lookup(total, from, to);
    if (whole === undefined || sum.some((value) => value === undefined)) return undefined;
    const added = (sum as number[]).reduce((a, b) => a + b, 0);
    if (Math.abs(added - whole) <= tolerance + 1e-6) return undefined;
    return `${parts.join(" + ")} adds up to ${added.toLocaleString("en-US")}, but ${total} is ${whole.toLocaleString("en-US")}.`;
  });
}

/** This number equals another one over the same dates. */
export function sameAs(other: string, tolerance = 0): Rule {
  return named(`Same as ${other}`, (from, to, lookup, key) => {
    const mine = lookup(key, from, to);
    const theirs = lookup(other, from, to);
    if (mine === undefined || theirs === undefined || Math.abs(mine - theirs) <= tolerance + 1e-6) return undefined;
    return `${key} is ${mine.toLocaleString("en-US")}, but ${other} is ${theirs.toLocaleString("en-US")} for the same dates.`;
  });
}

/** The parts of a ratio all stop on the same last day. Each source returns its last day with data. */
export function sameDates(...sources: { label: string; lastDay: (from: string, to: string) => string | undefined }[]): Rule {
  return named("Same last day", (from, to) => {
    const days = sources.map((source) => ({ label: source.label, day: source.lastDay(from, to) }));
    if (new Set(days.map((entry) => entry.day)).size <= 1) return undefined;
    return `These stop on different days: ${days.map((entry) => `${entry.label} on ${entry.day ?? "no day"}`).join(", ")}.`;
  });
}
