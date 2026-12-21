# connections

`/connections` (and the Connections section of `/settings`): what the site is connected to, with no secret values shown. The page, pane, catalog and facts are the SDK's (`@ravel/ui/connections.ts`, `@ravel/connections.ts`); this folder mounts them.

- `index.ts`: `connectionsPage(import.meta)`; `pane.ts`: the pane and its `remove` action; `settings.ts`: the Settings entry.
- Home card (`home.ts`): shows only while a connection needs the owner, and links here.
