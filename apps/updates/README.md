# updates

Keeps the installed base apps and lib files current with the repos they came
from (`ravel-plugins` and any other repo an entry names). It has no page and no
settings; the job `plugin-update` appears in Settings, Background Work, where it
can be switched off.

- `plugins/installed.json` records, per app and lib file, the commit it came
  from (`base`), and optionally its own `repo` (without one it uses the
  top-level `repo` and `clone`; any other repo is cloned in `plugins/<name>`).
  `diverged: { head, reason }` marks an update that failed; it is retried only
  after the repo moves past `head`.
- `update.ts` (job `plugin-update`, 3:00 in the home zone, `schedule.ts`): runs
  `updateSpace`, with Sonnet (`ctx.agent`, label `system`) resolving conflict
  markers, `claude()` reviewing diffs from any repo but the official one, and
  one notification (`updates.updated`) when something changed or failed.
- `space.ts`: `updateSpace(root, deps)` fetches each repo's clone (reset to the
  repo's HEAD; a shallow clone is unshallowed once if a base is missing), copies
  in lib files the space lacks (a restart is then needed), then merges each
  entry in turn. An entry is merged, tested, committed on its own and its `base`
  moved; if anything fails its files are restored from a snapshot and it is
  marked `diverged`. `reportText` words the notification. A failed test run's
  whole output is saved to `data/plugin-update/<label>.log` (`update.ts`), since
  the job log keeps only its end.
- `merge.ts`: the three-way merge per file with `git merge-file` (base and
  theirs come from `git show` in the clone). A file added upstream arrives
  unless the space has a different one (a conflict); a file deleted upstream
  goes only when the space's copy is unchanged; a file the owner deleted stays
  deleted.
- `installed.ts`: the `installed.json` shapes, `sources()` and `shouldTry()`.
  `git.ts`: the command runner, `denoTest` (`deno test -P apps/<name>`, or
  `lib/<stem>.test.ts`, without the live site's `RAVEL_` variables, so tests get
  a throwaway database; no tests passes) and `commitPaths`.
- Tests: `merge.test.ts` and `schedule.test.ts` run under `deno test -P apps`;
  `merge.git.test.ts`, `merge.repo.test.ts` and `git.test.ts` run git or deno and
  need `deno test -A apps/updates`.
