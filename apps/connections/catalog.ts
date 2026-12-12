import type { SecretInfo } from "@ravel/secrets.ts";

/** Names for the platform files in contract/connect/, by file name. A file with no entry here is shown in title case. */
const LABELS: Record<string, string> = {
  shopify: "Shopify",
  "shopify-storefront": "Shopify storefront",
  hubspot: "HubSpot",
  google: "Google (Sheets, Drive, Calendar, Gmail)",
  "google-analytics": "Google Analytics",
  "google-ads": "Google Ads",
  klaviyo: "Klaviyo",
  mailchimp: "Mailchimp",
  "meta-ads": "Meta Ads",
  instagram: "Instagram",
  tiktok: "TikTok",
  stripe: "Stripe",
  slack: "Slack",
  impact: "Impact",
  airtable: "Airtable",
  notion: "Notion",
  strava: "Strava",
  garmin: "Garmin",
  oura: "Oura",
  "apple-health": "Apple Health",
  ical: "Calendar feeds (iCal)",
  "bank-csv": "Bank export (CSV)",
};

const title = (stem: string) => stem.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");

export const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

export type Platform = { stem: string; label: string; yours: boolean; connected: boolean };

/** The tool names an about.md lists under its Tools heading. */
export function toolsFromAbout(markdown: string): string[] {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => /^#{2,}\s+tools/i.test(line));
  if (start < 0) return [];
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,}\s/.test(line)) break;
    for (const part of line.replace(/^\s*(?:[-*+]|\d+\.)\s*/, "").split(/,|;/)) {
      const name = part.trim().replace(/[.:]+$/, "");
      if (name) out.push(name);
    }
  }
  return out;
}

const hit = (stem: string, label: string, tool: string) => {
  const t = norm(tool);
  if (t.length < 3) return false;
  const names = [norm(stem), norm(label.split(" (")[0])];
  return names.some((name) => name.includes(t) || t.includes(name));
};

/** The platforms the owner can connect, with the ones their about.md names first and the ones already connected marked. */
export function platforms(stems: string[], tools: string[], secretKeys: string[]): Platform[] {
  const keys = secretKeys.map(norm);
  const list = [...new Set(stems)].sort().map((stem) => {
    const label = LABELS[stem] ?? title(stem);
    const base = norm(stem.split("-")[0]);
    return { stem, label, yours: tools.some((tool) => hit(stem, label, tool)), connected: keys.some((key) => key.includes(base)) };
  });
  return [...list.filter((item) => item.yours), ...list.filter((item) => !item.yours)];
}

export type Status = { label: string; tone: "good" | "warn" | "bad" | "neutral" };

const FAILED = /^[45]\d\d\b|error|fail|refus|denied|timed? ?out|unauthori[sz]ed|^exit (status )?[1-9]/i;

/** True when a use's outcome reads as a failure (an HTTP 4xx or 5xx, or an error text). */
export const failed = (outcome: string) => FAILED.test(outcome.trim());

export function statusOf(info: Pick<SecretInfo, "status" | "uses">): Status {
  if (info.status === "waiting") return { label: "Waiting for you", tone: "warn" };
  if (info.status === "needs re-entering") return { label: "Needs a new key", tone: "warn" };
  if (info.status === "not connected") return { label: "Not connected", tone: "neutral" };
  const latest = info.uses[0];
  if (latest && failed(latest.outcome)) return { label: "Last use failed", tone: "bad" };
  return { label: "Ready", tone: "good" };
}

/** Whether the owner has something to do about this secret. */
export const needsOwner = (info: Pick<SecretInfo, "status" | "uses">) => ["warn", "bad"].includes(statusOf(info).tone);

export type Group = "services" | "logins" | "email";

const SKIP = /^browser-.+-(login|code)$/;

/** The group a secret belongs to; null for the ones this page doesn't list (a browser's sign-in form and its 2FA code). */
export function groupOf(key: string): Group | null {
  if (SKIP.test(key)) return null;
  if (key === "mail") return "email";
  if (key.startsWith("browser-")) return "logins";
  return "services";
}

/** The name shown for a secret: its title, or the service named in a saved login's key. */
export function nameOf(info: Pick<SecretInfo, "key" | "title">): string {
  if (info.key === "mail") return "Email sending";
  if (info.key.startsWith("browser-")) return `${LABELS[info.key.slice(8)] ?? title(info.key.slice(8))} sign-in`;
  return info.title || title(info.key);
}

export function grouped<T extends Pick<SecretInfo, "key">>(list: T[]): Record<Group, T[]> {
  const out: Record<Group, T[]> = { services: [], logins: [], email: [] };
  for (const info of list) {
    const group = groupOf(info.key);
    if (group) out[group].push(info);
  }
  return out;
}

/** The most recent use, as a day: "today", "yesterday" or the date. */
export function lastUsed(info: Pick<SecretInfo, "uses">, now = Date.now()): string {
  const at = info.uses[0]?.at;
  if (!at) return "";
  const then = new Date(at);
  const days = Math.floor((now - then.getTime()) / 86_400_000);
  if (days < 1) return "today";
  if (days < 2) return "yesterday";
  return then.toISOString().slice(0, 10);
}

export const reconnectAsk = (name: string) => `Reconnect ${name}: ask me for a fresh key.`;
export const connectAsk = (label: string) => `Connect my ${label.split(" (")[0]}`;
