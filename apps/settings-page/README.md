# settings-page

`/settings/<section>` (also `/settings`): the owner's hub. The page lives in the SDK (`@ravel/ui/settings_page.ts`, documented in `sdk/ui/README.md`); this folder mounts it and updates with the binary.

- `app.ts`: routes, the `memory-change` job, the `settings` and `account` plugs and the nav entry.
- One few-line file per piece, each exporting the SDK piece built with its own `import.meta`: `frame.ts` (layout), `index.ts` (`/settings`, `Section`, `JobRuns`), `account.ts`, `account-username.ts`, `account-password.ts`, `zone.ts`, `support.ts`, `preferences.ts`, `memory.ts`, `instructions.ts`, `jobs.ts`, `job-runs.ts`, `memory-change.ts`, `account-menu.ts`. The rail's sections are these files by name, so keep the names.
- `settings.ts`: this app's own setting, tab bar haptics (read by the root `app.ts` for `ios`).
- `api.ts`: `readInstructions`, `listMemories` (used by `apps/patterns`) and `settings`.
- Appearance is `apps/theme/appearance.ts`, Notifications `apps/notifications/index.ts`, Tags `apps/tags/pane.ts`, Patterns `apps/patterns/pane.ts`: each app's `pane`.
- To add a setting, declare it in the app's own `settings.ts` (`define` from `@ravel/settings.ts`, panels from `@ravel/ui/settings_panel.ts`). Background Work lists every job any `app.ts` registers, grouped by app.
