# connections

`/connections` (and the Connections section of `/settings`): what the site is connected to, with no secret values shown.

- Services, Saved logins (`browser-<service>`; the `-login` and `-code` secrets stay hidden) and Email, from `secrets.list()`. Each row shows a status (Ready, Waiting for you, Needs a new key, Last use failed), when it was last used, and Reconnect (opens a chat) and Remove (`secrets.delete` after a confirm).
- Claude's tools: the `servers` of the root `app.ts`, read by importing it.
- Connect something new: one tile per file in `.ravel/connect/`, the ones `about.md` lists under its Tools heading first; a tile opens a chat with "Connect my <Platform>".
- Home card (`home.ts`): shows only while a connection needs the owner, and links here.
- `catalog.ts` holds the grouping, names, status and platform order (tested in `catalog.test.ts`); `pane.ts` draws the page body and exports `remove`.
