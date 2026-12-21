# ravel-plugins

Archived. Ravel no longer installs or updates from this repo: the base apps are SDK pieces with thin owned folders, and new sites get their copies from Ravel's setup. What is here stays as copy-once examples.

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
- `settings-page`: the `/settings` hub.
- `connections`: the `/connections` page and the Connections section of `/settings`: services, saved logins, email and Claude's tools the site is connected to (no secret values shown), plus tiles to connect something new.
- `gallery`: `/gallery`, "What Ravel can do": examples grouped by what people do, each with a picture and a button that opens a new chat with the sentence that asks for it.
- `start`: a "Start here" card on Home with four to six next steps for the member looking at it, each with their own ticks.
- `checks`: marks next to the numbers on a page that show whether each matches its source, a panel with the source, definition and totals, a `/checks` page, and a Settings switch to turn them off (needs `settings`).
- `snow`: ski resorts' forecasts, snowpack, runs open, parking and a run map, refreshed at 5am, noon and 5pm, with powder alerts and ski checklists (needs `notes`). Reads ski trips from a `calendar` app and ski days from a `workouts` app when those exist.

## lib

Empty: plugs, dates and time zones, tag picking and the Home card helpers are in the SDK (`@ravel/plugs.ts`, `@ravel/date.ts`, `@ravel/ui/tag_pick.ts`, `@ravel/ui/home_card.ts`).
