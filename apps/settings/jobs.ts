import { appModules, appPaths } from "@ravel/apps.ts";
const dirOf = (app: string) => appPaths().find((entry) => entry.app === app)?.dir ?? `apps/${app}`;
import { state } from "./define.ts";

const kv = state(import.meta);
const space = Deno.env.get("RAVEL_SITE") ?? Deno.cwd();
const key = (name: string) => `job-off.${name}`;

export const jobEnabled = (name: string) => kv.get(key(name)) !== "1";

/** An app's jobs minus the ones switched off, for its `app.ts`: `export const jobs = {...}` and `jobs: enabledJobs(jobs)`. */
export const enabledJobs = <T extends string | { path: string }>(jobs: Record<string, T>) => Object.fromEntries(Object.entries(jobs).filter(([name]) => jobEnabled(name)));

export type JobFile = { name: string; app: string; path: string; description: string };

const DESCRIPTION_LINE = /^\/\/\s*(.+)/;
const DESCRIPTION_CONST = /^export const description\s*=\s*("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/m;

/** A job's description is its `export const description = "..."`, or else the `//` comment on its first line. */
export function describeJob(source: string): string {
  const quoted = source.match(DESCRIPTION_CONST)?.[1];
  if (quoted) {
    try {
      return String(JSON.parse(quoted.startsWith("'") ? `"${quoted.slice(1, -1).replace(/\\'/g, "'").replace(/"/g, '\\"')}"` : quoted));
    } catch { /* falls through to the comment */ }
  }
  return source.split("\n")[0].match(DESCRIPTION_LINE)?.[1] ?? "";
}

function readDescription(path: string): string {
  try {
    return describeJob(Deno.readTextFileSync(`${space}/${path}.ts`));
  } catch {
    return "";
  }
}

// Each app's app.ts exports all its jobs as `jobs`, switched off or not. Read on call: app.ts files import this kit.
/** Every job in the space, by name. */
export async function listJobs(): Promise<JobFile[]> {
  const found = (await appModules<{ jobs?: Record<string, string | { path: string }> }>("app.ts"))
    .flatMap(({ app, mod }) => Object.entries(mod.jobs ?? {}).map(([name, entry]) => ({ name, app, path: `${dirOf(app)}/${(typeof entry === "string" ? entry : entry.path).replace(/^\.\//, "")}` })));
  return found.sort((a, b) => a.name.localeCompare(b.name)).map((job) => ({ ...job, description: readDescription(job.path) }));
}

export const isJobName = async (name: string) => (await listJobs()).some((job) => job.name === name);

/** Switches a job on or off and re-saves the app.ts that registers it, so Ravel drops or restores its schedule. */
export async function setJobEnabled(name: string, on: boolean): Promise<boolean> {
  const job = (await listJobs()).find((candidate) => candidate.name === name);
  if (!job) return false;
  kv.set(key(name), on ? "0" : "1");
  await Deno.utime(`${space}/${dirOf(job.app)}/app.ts`, new Date(), new Date());
  return true;
}
