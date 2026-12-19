import { appPaths } from "@ravel/apps.ts";

// plugins/installed.json: which commit of which repo each installed app and lib file came from.
export const OFFICIAL_REPO = "https://github.com/ghuinker/ravel-plugins.git";

export type Entry = {
  base: string;
  repo?: string;
  diverged?: { head: string; reason: string };
};
export type Installed = {
  repo: string;
  clone: string;
  apps: Record<string, Entry>;
  lib: Record<string, Entry>;
};

/** One installed app folder or lib file, with the entry in `installed.json` that records it. */
export type Item = {
  kind: "app" | "lib";
  name: string;
  label: string;
  path: string;
  prefix: string;
  entry: Entry;
};
export type Source = { repo: string; clone: string; items: Item[] };

export const INSTALLED = "plugins/installed.json";

/** The recorded installs, or null when the space has none. */
export function readInstalled(root: string): Installed | null {
  try {
    const found = JSON.parse(Deno.readTextFileSync(`${root}/${INSTALLED}`));
    return { ...found, apps: found.apps ?? {}, lib: found.lib ?? {} };
  } catch {
    return null;
  }
}

export const writeInstalled = (root: string, installed: Installed) =>
  Deno.writeTextFileSync(
    `${root}/${INSTALLED}`,
    JSON.stringify(installed, null, 2) + "\n",
  );

/** The last path segment of a repo URL without `.git`: `ravel-plugins`. */
export const repoName = (repo: string) =>
  repo.replace(/\/+$/, "").replace(/\.git$/, "").split(/[/:]/).pop() ?? repo;

const item = (kind: Item["kind"], name: string, entry: Entry): Item => {
  const path = kind === "app" ? `apps/${name}` : `lib/${name}`;
  const dir = kind === "app" ? appPaths().find((one) => one.app === name)?.dir ?? path : path;
  return {
    kind,
    name,
    label: path.replace(/^apps\//, ""),
    path: dir,
    prefix: kind === "app" ? `${path}/` : path,
    entry,
  };
};

/** The entries grouped by repo. An entry without its own `repo` comes from the top-level one, cloned in the top-level `clone`; any other repo is cloned in `plugins/<name>`. */
export function sources(installed: Installed): Source[] {
  const found = new Map<string, Source>();
  const all = [
    ...Object.entries(installed.apps).map(([name, entry]) =>
      item("app", name, entry)
    ),
    ...Object.entries(installed.lib).map(([name, entry]) =>
      item("lib", name, entry)
    ),
  ];
  for (const one of all) {
    const repo = one.entry.repo ?? installed.repo;
    const source = found.get(repo) ??
      {
        repo,
        clone: repo === installed.repo
          ? installed.clone
          : `plugins/${repoName(repo)}`,
        items: [],
      };
    source.items.push(one);
    found.set(repo, source);
  }
  return [...found.values()];
}

/** An entry is retried once the repo has moved past the head it failed at. */
export const shouldTry = (entry: Entry, head: string) =>
  entry.base !== head && entry.diverged?.head !== head;
