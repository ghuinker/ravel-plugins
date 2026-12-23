import type { Unit } from "./types.ts";

const number = (size: number, least = 0) => size.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: least });

export const isMoney = (unit: Unit) => unit === "money" || unit === "dollars";

const dollarsIn = (value: number, unit: Unit) => unit === "money" ? value / 100 : value;

/** A value as people read it. Money in either unit shows as dollars. */
export function fmt(value: number, unit: Unit): string {
  const sign = value < 0 ? "-" : "";
  const size = Math.abs(value);
  if (isMoney(unit)) {
    const cents = Math.round(unit === "money" ? size : size * 100);
    return `${sign}$${number(cents / 100, cents % 100 ? 2 : 0)}`;
  }
  return `${sign}${number(size)}${unit === "percent" ? "%" : ""}`;
}

/** A short form for a big gap: 2.0M, 176K. Under 10,000 it is exact. */
export function fmtShort(value: number, unit: Unit): string {
  const size = Math.abs(dollarsIn(value, unit));
  const head = `${value < 0 ? "-" : ""}${isMoney(unit) ? "$" : ""}`;
  const tail = unit === "percent" ? "%" : "";
  if (size >= 1e6) return `${head}${(size / 1e6).toFixed(1)}M${tail}`;
  if (size >= 1e5) return `${head}${Math.round(size / 1e3)}K${tail}`;
  if (size >= 1e4) return `${head}${(size / 1e3).toFixed(1)}K${tail}`;
  return fmt(value, unit);
}

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);
