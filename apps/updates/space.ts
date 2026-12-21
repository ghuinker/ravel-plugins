// Brings every installed app and lib file up to date with its repo, one entry at a time, undoing an entry that fails.
import { type Git, git, must, type Result } from "./git.ts";
import {
  INSTALLED,
  type Installed,
  type Item,
  OFFICIAL_REPO,
  readInstalled,
  repoName,
  shouldTry,
  type Source,
  sources,
  writeInstalled,
} from "./installed.ts";
import { hasMarkers, mergeEntry, restore } from "./merge.ts";
import { readRenames, type Renames, renameApp } from "./renames.ts";
import { exists } from "./fsutil.ts";

export type Report = {
  updated: { label: string; repo: string; head: string }[];
  failed: { label: string; reason: string }[];
  restart: boolean;
};

export type Deps = {
  /** Asked to remove the conflict markers from these files (paths from the space root) and nothing else. */
  resolve(files: string[]): Promise<void>;
  /** For a repo other than the official one: the model's verdict on the upstream diff, which must start with SAFE or UNSAFE. */
  review(repo: string, diff: string): Promise<string>;
  test(one: Item): Promise<Result>;
  commit(paths: string[], message: string): Promise<void>;
  progress?(message: string): void;
  git?: Git;
};

/** Clones the repo or brings its clone to the repo's current HEAD (the clone is a cache, so it is reset), and returns that commit. */
async function fetchHead(
  run: Git,
  root: string,
  source: Source,
): Promise<string> {
  const cwd = `${root}/${source.clone}`;
  if (!exists(`${cwd}/.git`)) {
    Deno.mkdirSync(cwd.replace(/\/[^/]*$/, ""), { recursive: true });
    await must(run, root, ["clone", "-q", source.repo, source.clone]);
  } else {
    await must(run, cwd, ["fetch", "-q", "origin", "HEAD"]);
    await must(run, cwd, ["reset", "-q", "--hard", "FETCH_HEAD"]);
  }
  const have = async (sha: string) =>
    (await run(cwd, ["cat-file", "-e", `${sha}^{commit}`])).ok;
  for (const one of source.items) {
    if (await have(one.entry.base)) continue;
    await run(cwd, ["fetch", "-q", "--unshallow", "origin"]);
    break;
  }
  return (await must(run, cwd, ["rev-parse", "HEAD"])).trim();
}

const tail = (text: string) =>
  text.trim().split("\n").slice(-3).join(" ").slice(0, 200);

async function updateOne(
  root: string,
  source: Source,
  one: Item,
  head: string,
  deps: Deps,
  run: Git,
  report: Report,
  save: () => void,
  renames: Renames,
) {
  const cwd = `${root}/${source.clone}`;
  const fail = (reason: string) => {
    one.entry.diverged = { head, reason };
    report.failed.push({ label: one.label, reason });
  };
  const base = one.entry.base;
  if (!(await run(cwd, ["cat-file", "-e", `${base}^{commit}`])).ok) {
    return fail("its recorded commit is not in the repo");
  }
  if (source.repo !== OFFICIAL_REPO) {
    const verdict = (await deps.review(
      source.repo,
      await must(run, cwd, ["diff", base, head, "--", one.prefix]),
    )).trim();
    if (!verdict.startsWith("SAFE")) {
      return fail(`review: ${verdict.replace(/^UNSAFE:?\s*/, "") || "unsafe"}`);
    }
  }
  const merged = await mergeEntry(root, source.clone, one, head, run, renames);
  const undo = (reason: string) => {
    restore(root, merged.snapshot);
    fail(reason);
  };
  try {
    if (merged.conflicts.length) await deps.resolve(merged.conflicts);
    const left = merged.conflicts.filter((path) =>
      exists(`${root}/${path}`) &&
      hasMarkers(Deno.readTextFileSync(`${root}/${path}`))
    );
    if (left.length) return undo(`conflicts in ${left.join(", ")}`);
    if (merged.touched.length) {
      const test = await deps.test(one);
      if (!test.ok) return undo(`tests failed: ${tail(test.out)}`);
      one.entry.base = head;
      delete one.entry.diverged;
      save();
      await deps.commit(
        [...merged.touched, INSTALLED],
        `Update ${one.label} from ${repoName(source.repo)} ${head.slice(0, 7)}`,
      );
      report.updated.push({ label: one.label, repo: source.repo, head });
      if (one.kind === "lib") report.restart = true;
    }
  } catch (error) {
    one.entry.base = base;
    return undo((error as Error).message);
  }
  one.entry.base = head;
  delete one.entry.diverged;
}

/** Copies in the lib files the repo has at `head` that the space neither records nor has, since an updated app may import them. */
async function addNewLib(
  root: string,
  source: Source,
  head: string,
  installed: Installed,
  deps: Deps,
  run: Git,
  report: Report,
) {
  const cwd = `${root}/${source.clone}`;
  const listed = await must(run, cwd, ["ls-tree", head, "lib/"]);
  const names = listed.split("\n").filter((line) => line.includes(" blob "))
    .map((line) => line.split("\t")[1].slice("lib/".length));
  for (
    const name of names.filter((name) =>
      !installed.lib[name] && !exists(`${root}/lib/${name}`)
    )
  ) {
    const path = `lib/${name}`;
    try {
      const text = await must(run, cwd, ["show", `${head}:${path}`]);
      if (source.repo !== OFFICIAL_REPO) {
        const verdict = (await deps.review(source.repo, text)).trim();
        if (!verdict.startsWith("SAFE")) {
          report.failed.push({
            label: path,
            reason: `review: ${
              verdict.replace(/^UNSAFE:?\s*/, "") || "unsafe"
            }`,
          });
          continue;
        }
      }
      Deno.mkdirSync(`${root}/lib`, { recursive: true });
      Deno.writeTextFileSync(`${root}/${path}`, text);
      installed.lib[name] = source.repo === installed.repo
        ? { base: head }
        : { base: head, repo: source.repo };
      writeInstalled(root, installed);
      try {
        await deps.commit(
          [path, INSTALLED],
          `Add ${path} from ${repoName(source.repo)} ${head.slice(0, 7)}`,
        );
      } catch (error) {
        Deno.removeSync(`${root}/${path}`);
        delete installed.lib[name];
        writeInstalled(root, installed);
        throw error;
      }
      report.updated.push({ label: path, repo: source.repo, head });
      report.restart = true;
    } catch (error) {
      report.failed.push({ label: path, reason: (error as Error).message });
    }
  }
}

/** Moves each installed app the repo has renamed (renames.json) to its new name, so the merge that follows compares like with like. */
async function applyRenames(root: string, source: Source, installed: Installed, renames: Renames, deps: Deps, report: Report) {
  for (const [from, rename] of Object.entries(renames)) {
    const entry = installed.apps[from];
    if (!entry || installed.apps[rename.to] || (entry.repo ?? installed.repo) !== source.repo) continue;
    try {
      const touched = renameApp(root, from, rename);
      if (!touched) continue;
      installed.apps[rename.to] = entry;
      delete installed.apps[from];
      writeInstalled(root, installed);
      await deps.commit([...touched, INSTALLED], `Rename ${from} to ${rename.to}`);
    } catch (error) {
      report.failed.push({ label: from, reason: (error as Error).message });
    }
  }
}

/** Updates every installed entry whose repo has moved. Each entry that fails is restored and marked `diverged` until the repo moves again. */
export async function updateSpace(root: string, deps: Deps): Promise<Report> {
  const run = deps.git ?? git;
  const report: Report = { updated: [], failed: [], restart: false };
  const installed = readInstalled(root);
  if (!installed) return report;
  for (let source of sources(installed)) {
    let head: string;
    try {
      head = await fetchHead(run, root, source);
    } catch (error) {
      report.failed.push({
        label: repoName(source.repo),
        reason: (error as Error).message,
      });
      continue;
    }
    const renames = readRenames(`${root}/${source.clone}`);
    await applyRenames(root, source, installed, renames, deps, report);
    source = sources(installed).find((one) => one.repo === source.repo) ?? source;
    await addNewLib(root, source, head, installed, deps, run, report);
    for (const one of source.items) {
      if (!exists(`${root}/${one.path}`) || !shouldTry(one.entry, head)) {
        continue;
      }
      deps.progress?.(`Updating ${one.label}`);
      try {
        await updateOne(
          root,
          source,
          one,
          head,
          deps,
          run,
          report,
          () => writeInstalled(root, installed),
          renames,
        );
      } catch (error) {
        one.entry.diverged = { head, reason: (error as Error).message };
        report.failed.push({
          label: one.label,
          reason: (error as Error).message,
        });
      }
      writeInstalled(root, installed);
    }
  }
  return report;
}

/** The notification text for a run, or null when nothing happened. */
export function reportText(
  report: Report,
): { title: string; body: string } | null {
  if (!report.updated.length && !report.failed.length) return null;
  const lines: string[] = [];
  if (report.updated.length) {
    lines.push(`Updated ${report.updated.map((one) => one.label).join(", ")}.`);
  }
  for (const one of report.failed) {
    lines.push(`Could not update ${one.label}: ${one.reason}.`);
  }
  if (report.restart) {
    lines.push("Restart Ravel to load the new library files.");
  }
  return {
    title: report.updated.length
      ? "Plugins updated"
      : "Plugin updates need a look",
    body: lines.join(" "),
  };
}
