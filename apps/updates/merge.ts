// The three-way merge of one installed app or lib file: base = the file at the recorded commit, ours = the space's copy,
// theirs = the file at the repo's new head.
import { type Git, must } from "./git.ts";
import type { Item } from "./installed.ts";
import { type Renames, specifierRewriter } from "./renames.ts";

export type Change = { status: "A" | "M" | "D"; path: string; basePath?: string };
export type Snapshot = Map<string, string | null>;
export type Merged = {
  status: "clean" | "conflict" | "noop";
  touched: string[];
  conflicts: string[];
  snapshot: Snapshot;
};

export const hasMarkers = (text: string) =>
  /^<<<<<<< /m.test(text) && /^>>>>>>> /m.test(text);

const readText = (path: string): string | null => {
  try {
    return Deno.readTextFileSync(path);
  } catch {
    return null;
  }
};

/** The files under `prefix` that differ between two commits of the clone. */
export async function changedPaths(
  run: Git,
  clone: string,
  base: string,
  head: string,
  prefix: string,
): Promise<Change[]> {
  const out = await must(run, clone, [
    "diff",
    "--name-status",
    "--no-renames",
    base,
    head,
    "--",
    prefix,
  ]);
  return out.split("\n").filter(Boolean).map((line) => {
    const [status, path] = line.split("\t");
    return { status: status as Change["status"], path };
  });
}

type MovedFrom = { prefix: string; rewrite: (text: string) => string };

/** Set when the repo renamed this app after the recorded commit: the base side lives under the old folder and names it in its imports. */
async function movedFrom(run: Git, cwd: string, one: Item, renames: Renames): Promise<MovedFrom | null> {
  if (one.kind !== "app") return null;
  const has = async (prefix: string) => (await run(cwd, ["ls-tree", "-r", "--name-only", one.entry.base, "--", prefix])).out.trim() !== "";
  for (const [old, rename] of Object.entries(renames)) {
    if (rename.to !== one.name || !(await has(`apps/${old}/`)) || await has(one.prefix)) continue;
    return { prefix: `apps/${old}/`, rewrite: specifierRewriter(old, rename.to) };
  }
  return null;
}

/** The files of a renamed app that differ between its old folder at the base commit and its new folder at head, matched by name inside the folder. */
async function changedAcrossRename(run: Git, cwd: string, one: Item, head: string, from: MovedFrom): Promise<Change[]> {
  const list = async (sha: string, prefix: string) =>
    (await must(run, cwd, ["ls-tree", "-r", "--name-only", sha, "--", prefix])).split("\n").filter(Boolean);
  const before = new Set((await list(one.entry.base, from.prefix)).map((path) => path.slice(from.prefix.length)));
  const after = new Set((await list(head, one.prefix)).map((path) => path.slice(one.prefix.length)));
  const changes: Change[] = [];
  for (const name of [...new Set([...before, ...after])].sort()) {
    const basePath = `${from.prefix}${name}`;
    const path = `${one.prefix}${name}`;
    if (!after.has(name)) changes.push({ status: "D", path, basePath });
    else if (!before.has(name)) changes.push({ status: "A", path });
    else {
      const old = await must(run, cwd, ["show", `${one.entry.base}:${basePath}`]);
      const now = await must(run, cwd, ["show", `${head}:${path}`]);
      if ((name.endsWith(".ts") ? from.rewrite(old) : old) !== now) changes.push({ status: "M", path, basePath });
    }
  }
  return changes;
}

/** Puts every file of a snapshot back as it was; a file that did not exist is deleted. */
export function restore(root: string, snapshot: Snapshot) {
  for (const [path, text] of snapshot) {
    if (text === null) {
      Deno.removeSync(`${root}/${path}`);
      continue;
    }
    Deno.mkdirSync(`${root}/${path}`.replace(/\/[^/]*$/, ""), {
      recursive: true,
    });
    Deno.writeTextFileSync(`${root}/${path}`, text);
  }
}

async function mergeText(
  run: Git,
  root: string,
  base: string,
  ours: string,
  theirs: string,
): Promise<{ text: string; conflict: boolean }> {
  const dir = Deno.makeTempDirSync({ dir: `${root}/plugins` });
  try {
    for (
      const [name, text] of [["base", base], ["ours", ours], ["theirs", theirs]]
    ) Deno.writeTextFileSync(`${dir}/${name}`, text);
    const done = await run(dir, [
      "merge-file",
      "-p",
      "-L",
      "yours",
      "-L",
      "base",
      "-L",
      "upstream",
      "ours",
      "base",
      "theirs",
    ]);
    if (!done.ok && !hasMarkers(done.out)) {
      throw new Error(`git merge-file: ${done.out.trim()}`);
    }
    return { text: done.out, conflict: !done.ok };
  } finally {
    Deno.removeSync(dir, { recursive: true });
  }
}

/**
 * Merges what changed upstream between the item's base and `head` into the space's files. Every file it writes is in the snapshot first,
 * so `restore` can undo it. A file the owner deleted stays deleted; a file deleted upstream goes only when the space's copy is unchanged.
 */
export async function mergeEntry(
  root: string,
  clone: string,
  one: Item,
  head: string,
  run: Git,
  renames: Renames = {},
): Promise<Merged> {
  const cwd = `${root}/${clone}`;
  const local = (path: string) =>
    one.kind === "app" && path.startsWith(one.prefix) ? `${one.path}/${path.slice(one.prefix.length)}` : path;
  const result: Merged = {
    status: "noop",
    touched: [],
    conflicts: [],
    snapshot: new Map(),
  };
  const show = async (sha: string, path: string) =>
    await must(run, cwd, ["show", `${sha}:${path}`]);
  const write = (repoPath: string, text: string | null) => {
    const path = local(repoPath);
    result.snapshot.set(path, readText(`${root}/${path}`));
    result.touched.push(path);
    if (text === null) return Deno.removeSync(`${root}/${path}`);
    Deno.mkdirSync(`${root}/${path}`.replace(/\/[^/]*$/, ""), {
      recursive: true,
    });
    Deno.writeTextFileSync(`${root}/${path}`, text);
  };
  const from = await movedFrom(run, cwd, one, renames);
  const apply = async ({ status, path: repoPath, basePath }: Change) => {
    const path = local(repoPath);
    const ours = readText(`${root}/${path}`);
    const old = status === "A" ? "" : await show(one.entry.base, basePath ?? repoPath);
    const base = from && repoPath.endsWith(".ts") ? from.rewrite(old) : old;
    if (status === "D") {
      if (ours === base) write(repoPath, null);
      return;
    }
    const theirs = await show(head, repoPath);
    if (ours === theirs) return;
    if (ours === null) {
      if (status === "A") write(repoPath, theirs);
      return;
    }
    if (ours === base) return write(repoPath, theirs);
    const merged = await mergeText(run, root, base, ours, theirs);
    write(repoPath, merged.text);
    if (merged.conflict) result.conflicts.push(path);
  };
  try {
    const changes = from
      ? await changedAcrossRename(run, cwd, one, head, from)
      : await changedPaths(run, cwd, one.entry.base, head, one.prefix);
    for (const change of changes) await apply(change);
  } catch (error) {
    restore(root, result.snapshot);
    throw error;
  }
  if (result.touched.length) {
    result.status = result.conflicts.length ? "conflict" : "clean";
  }
  return result;
}
