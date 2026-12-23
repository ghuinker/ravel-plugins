import { addDays } from "@ravel/date.ts";

export type Span = { from: string; to: string };

export function isDate(text: unknown): text is string {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

export function checkRange(from: string, to: string) {
  if (!isDate(from) || !isDate(to) || from > to) throw new Error(`Bad dates for checks: ${from} to ${to}`);
}

export const monthStart = (date: string) => `${date.slice(0, 8)}01`;

export function monthEnd(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** Every calendar month that overlaps from..to, in order. */
export function monthsIn(from: string, to: string): Span[] {
  const months: Span[] = [];
  for (let start = monthStart(from); start <= to; start = addDays(monthEnd(start), 1)) {
    months.push({ from: start, to: monthEnd(start) });
  }
  return months;
}

export function mergeSpans(spans: Span[]): Span[] {
  const merged: Span[] = [];
  for (const span of [...spans].sort((a, b) => a.from.localeCompare(b.from))) {
    const last = merged[merged.length - 1];
    if (last && span.from <= addDays(last.to, 1)) {
      if (span.to > last.to) last.to = span.to;
    } else {
      merged.push({ ...span });
    }
  }
  return merged;
}

export const covers = (merged: Span[], span: Span) => merged.some((have) => have.from <= span.from && have.to >= span.to);

/** The finished months in from..to, each cut to the viewed range. A month is finished once its last day is before today. */
export function finishedMonths(from: string, to: string, today: string): Span[] {
  return monthsIn(from, to)
    .filter((month) => month.to < today)
    .map((month) => ({ from: month.from > from ? month.from : from, to: month.to < to ? month.to : to }));
}

export const dayText = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const rangeDays = (span: Span) => span.from === span.to ? dayText(span.from) : `${dayText(span.from)} to ${dayText(span.to)}`;

export function rangeText(span: Span): string {
  return span.from === span.to ? span.from : `${span.from} to ${span.to}`;
}

/** Runs of consecutive dates in `days` as spans. */
export function runsOf(days: string[]): Span[] {
  return mergeSpans(days.map((day) => ({ from: day, to: day })));
}

export function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}
