import { appNames } from "@ravel/apps.ts";
import { secrets } from "@ravel/secrets.ts";
import { parsePersonal, type Personal } from "./personal.ts";
import type { Facts } from "./steps.ts";

const site = () => (Deno.env.get("RAVEL_SITE") ?? Deno.cwd()).replace(/\/+$/, "");
const ID = /^[A-Za-z0-9-]{8,64}$/;

const BASE = new Set(["settings", "theme", "tags", "ai", "shell", "tasks", "notes", "chats", "notifications", "updates", "settings-page", "home", "start", "gallery", "setup"]);

const read = (path: string) => {
  try {
    return Deno.readTextFileSync(`${site()}/${path}`);
  } catch {
    return "";
  }
};

export const readAboutText = () => read("about.md");

export const noteExists = (member: string) => ID.test(member) && read(`about/people/${member}.md`) !== "";

/** The steps Claude wrote for this member, or undefined for none or a file that fails the checks. */
export const readPersonal = (member: string): Personal | undefined => (ID.test(member) ? parsePersonal(read(`about/start/${member}.json`)) : undefined);

export const setupDone = () => !appNames().includes("setup");

function noteCount(): number {
  try {
    return [...Deno.readDirSync(`${site()}/about/people`)].filter((entry) => entry.isFile && entry.name.endsWith(".md")).length;
  } catch {
    return 0;
  }
}

/** True when the root app.ts lists a page other than the front page under `access`. */
export function accessShared(source: string): boolean {
  const block = /access:\s*\{([\s\S]*?)\n\s*\}/.exec(source)?.[1] ?? /access:\s*\{([^}]*)\}/.exec(source)?.[1] ?? "";
  return [...block.matchAll(/["'](\/[^"']*)["']\s*:/g)].some((match) => match[1] !== "/");
}

const TRACKER = /habit|track|workout|streak|spend|budget|money|journal|routine|mood|sleep|log|fitness|health/i;

/** The platform files Ravel ships for Claude, as file stems. */
function connectStems(): string[] {
  try {
    return [...Deno.readDirSync(`${site()}/.ravel/connect`)].filter((entry) => entry.isFile && entry.name.endsWith(".md")).map((entry) => entry.name.slice(0, -3));
  } catch {
    return [];
  }
}

export async function readFacts(): Promise<Facts> {
  const list = await secrets.list().catch(() => []);
  return {
    connected: list.filter((secret) => secret.status === "saved").map((secret) => secret.key),
    extraApps: appNames().filter((name) => !BASE.has(name)).length,
    noted: noteCount(),
    shared: accessShared(read("app.ts")),
    trackers: appNames().filter((name) => !BASE.has(name) && TRACKER.test(name)).length,
    stems: connectStems(),
  };
}
