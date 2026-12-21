# ravel-plugins

Apps for a Ravel space, laid out like one: copy `apps/<name>/` into a space's `apps/` and the `lib/` files it
imports into its `lib/`. Imports (`@app/...`, `../../lib/...`) work unchanged.

## Base

Every other app here assumes these are installed:

- `settings`: the settings store, time zones and job switches.
- `tags`: tags on tasks, notes and chats, filed by Haiku, with nightly tag ideas.
- `shell`: the layout every page renders in, built from RavelUI (sidebar, tab bar with More, space switcher, back button) and the top-right avatar with the account menu. Apps add to it through the `account` plug (menu sections) and the `top` plug (buttons beside the avatar).
- `theme`: space themes, site mode, dials, the backdrop and the `theme/` writer.
- `ai`: the chat panel on every page.

## Apps

- `home`: greeting, date and ask box over a grid of cards other apps add (`home` plug).
- `tasks`: tasks with tags, swipe rows and quick add.
- `notes`: notes with rich text and tags.
- `chats`: the `/chats` page, past chats and usage.
- `notifications`: thin folder over the SDK's notification types, gate, quiet hours and inbox (`/notifications`, also in the account menu).
- `updates`: the nightly `plugin-update` job that merges upstream changes into the installed apps and lib files.
- `settings-page`: the `/settings` hub.
- `connections`: the `/connections` page and the Connections section of `/settings`: services, saved logins, email and Claude's tools the site is connected to (no secret values shown), plus tiles to connect something new.
- `gallery`: `/gallery`, "What Ravel can do": examples grouped by what people do, each with a picture and a button that opens a new chat with the sentence that asks for it.
- `start`: a "Start here" card on Home with four to six next steps for the member looking at it, each with their own ticks.
- `checks`: marks next to the numbers on a page that show whether each matches its source, a panel with the source, definition and totals, a `/checks` page, and a Settings switch to turn them off (needs `settings`).
- `snow`: ski resorts' forecasts, snowpack, runs open, parking and a run map, refreshed at 5am, noon and 5pm, with powder alerts and ski checklists (needs `notes`). Reads ski trips from a `calendar` app and ski days from a `workouts` app when those exist.

## lib

Empty: plugs, dates and time zones, tag picking and the Home card helpers are in the SDK (`@ravel/plugs.ts`, `@ravel/date.ts`, `@ravel/ui/tag_pick.ts`, `@ravel/ui/home_card.ts`).

## Updates

A space that installed an app or lib file from a repo records the commit it came from (`base`) in `plugins/installed.json`. The `updates` app's job `plugin-update` runs nightly at 3:00 in the owner's home zone and, for every recorded entry:

- merges what changed upstream since `base` into the space's copy, file by file, with `git merge-file` (base and new version come from the clone with `git show`), so the owner's own edits stay. A file added upstream arrives unless the space has a different one there; a file deleted upstream goes only when the space's copy is unchanged;
- asks Claude to resolve conflict markers when the merge leaves any, then runs the app's tests (`lib/<name>.test.ts` for a lib file) and commits the touched files in the space's git repo;
- on a conflict it cannot resolve or a failing test, restores the files and records `diverged: { head, reason }` on the entry. It tries again only after the repo moves past `head`;
- copies in lib files that are new upstream, and says a restart is needed when a lib file changed;
- sends one notification listing what updated and what could not.

Each entry may carry its own `repo`, so apps from other repos update the same way; without one it uses the top-level `repo`. Before merging an entry from any repo other than `ghuinker/ravel-plugins`, Claude reviews the upstream diff with no tools and a verdict other than SAFE marks the entry diverged. Apps new upstream are not installed, and apps the owner deleted are skipped.
