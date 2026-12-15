// Running commands for the updater: git in the clone or the space, and the tests of one installed app or lib file.
export type Result = { ok: boolean; out: string };
export type Git = (cwd: string, args: string[]) => Promise<Result>;

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

async function exec(
  command: string,
  args: string[],
  cwd: string,
): Promise<Result> {
  const done = await new Deno.Command(command, {
    args,
    cwd,
    stdout: "piped",
    stderr: "piped",
    stdin: "null",
  }).output();
  return {
    ok: done.success,
    out: decode(done.stdout) + (done.success ? "" : decode(done.stderr)),
  };
}

export const git: Git = (cwd, args) => exec("git", args, cwd);

/** Runs git and returns its output, or throws with git's message. */
export async function must(
  run: Git,
  cwd: string,
  args: string[],
): Promise<string> {
  const done = await run(cwd, args);
  if (!done.ok) throw new Error(`git ${args[0]}: ${done.out.trim()}`);
  return done.out;
}

const exists = (path: string) => {
  try {
    Deno.statSync(path);
    return true;
  } catch {
    return false;
  }
};

const hasTests = (dir: string): boolean =>
  [...Deno.readDirSync(dir)].some((
    entry,
  ) => (entry.isDirectory
    ? hasTests(`${dir}/${entry.name}`)
    : /\.test\.[jt]sx?$/.test(entry.name))
  );

// The job runs with the live site's variables. With RAVEL_SITE set, sdk/db.ts opens the real database, which tests may not write to.
const LIVE_ENV = ["RAVEL_SITE", "RAVEL_DATA", "RAVEL_CORE_URL", "RAVEL_RUN", "RAVEL_MEMBER"];

/** Runs the tests of an app folder (`deno test -P apps/<name>`) or of `lib/<stem>.test.ts`; with none, it passes. */
export async function denoTest(
  root: string,
  path: string,
  isApp: boolean,
): Promise<Result> {
  const target = isApp ? path : path.replace(/\.[jt]s$/, ".test.ts");
  if (
    !exists(`${root}/${target}`) || (isApp && !hasTests(`${root}/${target}`))
  ) return { ok: true, out: "" };
  return await exec(
    "env",
    [...LIVE_ENV.flatMap((name) => ["-u", name]), Deno.execPath(), "test", "-P", target],
    root,
  );
}

/** Commits just these paths in the space's own repo; does nothing when the space isn't one or none of them changed. */
export async function commitPaths(
  root: string,
  paths: string[],
  message: string,
  run: Git = git,
): Promise<void> {
  if (!exists(`${root}/.git`)) return;
  const ignored = new Set(
    (await run(root, ["check-ignore", "--", ...paths])).out.split("\n"),
  );
  paths = paths.filter((path) => !ignored.has(path));
  if (!paths.length) return;
  await must(run, root, ["add", "-A", "--", ...paths]);
  if ((await run(root, ["diff", "--cached", "--quiet", "--", ...paths])).ok) {
    return;
  }
  await must(run, root, ["commit", "-q", "-m", message, "--", ...paths]);
}
