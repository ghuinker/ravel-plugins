import type { Unit } from "./types.ts";

export function fmt(value: number, unit: Unit): string {
  const text = Math.abs(value).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return `${value < 0 ? "-" : ""}${unit === "usd" ? "$" : ""}${text}${unit === "percent" ? "%" : ""}`;
}

/** A short form for big numbers on a small mark: 2.0M, 176K. Under 10,000 it is exact. */
export function fmtShort(value: number, unit: Unit): string {
  const size = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  const money = unit === "usd" ? "$" : "";
  const tail = unit === "percent" ? "%" : "";
  if (size >= 1e6) return `${sign}${money}${(size / 1e6).toFixed(1)}M${tail}`;
  if (size >= 1e5) return `${sign}${money}${Math.round(size / 1e3)}K${tail}`;
  if (size >= 1e4) return `${sign}${money}${(size / 1e3).toFixed(1)}K${tail}`;
  return fmt(value, unit);
}

export const dayText = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);
