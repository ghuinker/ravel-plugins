// Helpers for the git tests: a temp upstream repo and a temp space that is a git repo.
import { commitPaths } from "./git.ts";
import { type Installed, readInstalled } from "./installed.ts";
import type { Deps } from "./space.ts";

export const canRun =
  (await Deno.permissions.query({ name: "run" })).state === "granted";
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

export function git(cwd: string, ...args: string[]) {
  const done = new Deno.Command("git", {
    args: ["-c", "user.name=t", "-c", "user.email=t@t", ...args],
    cwd,
  }).outputSync();
  if (!done.success) throw new Error(decode(done.stderr));
  return decode(done.stdout).trim();
}

export const put = (dir: string, files: Record<string, string | null>) => {
  for (const [path, text] of Object.entries(files)) {
    if (text === null) Deno.removeSync(`${dir}/${path}`);
    else {
      Deno.mkdirSync(`${dir}/${path}`.replace(/\/[^/]*$/, ""), {
        recursive: true,
      });
      Deno.writeTextFileSync(`${dir}/${path}`, text);
    }
  }
};

export const read = (dir: string, path: string) =>
  Deno.readTextFileSync(`${dir}/${path}`);

export class Upstream {
  dir = Deno.makeTempDirSync();
  url = `file://${this.dir}`;
  constructor() {
    git(this.dir, "init", "-q", "-b", "main");
  }
  commit(files: Record<string, string | null>) {
    put(this.dir, files);
    git(this.dir, "add", "-A");
    git(this.dir, "commit", "-q", "-m", "c");
    return git(this.dir, "rev-parse", "HEAD");
  }
}

export const LINES = "one\ntwo\nthree\nfour\nfive\n";

/** A space at the upstream's current commit, as a git repo of its own, with the installed.json for it. */
export function space(
  up: Upstream,
  base: string,
  installed: Partial<Installed>,
  files: Record<string, string>,
) {
  const root = Deno.makeTempDirSync();
  git(root, "init", "-q", "-b", "main");
  put(root, { ".gitignore": "/plugins/ravel-plugins/\n", ...files });
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "config", "user.name", "t");
  git(root, "config", "user.email", "t@t");
  Deno.mkdirSync(`${root}/plugins`);
  git(root, "clone", "-q", "--depth", "1", up.url, "plugins/ravel-plugins");
  const all = {
    repo: up.url,
    clone: "plugins/ravel-plugins",
    apps: { a: { base } },
    lib: {},
    ...installed,
  };
  put(root, { "plugins/installed.json": JSON.stringify(all) });
  return root;
}

export const deps = (
  root: string,
  over: Partial<Deps> = {},
): Deps & { tested: string[]; resolved: string[][] } => {
  const seen = { tested: [] as string[], resolved: [] as string[][] };
  return {
    ...seen,
    resolve: (files) => {
      seen.resolved.push(files);
      return over.resolve?.(files) ?? Promise.resolve();
    },
    review: over.review ?? (() => Promise.resolve("SAFE")),
    test: (one) => {
      seen.tested.push(one.label);
      return over.test?.(one) ?? Promise.resolve({ ok: true, out: "" });
    },
    commit: (paths, message) => commitPaths(root, paths, message),
  };
};
