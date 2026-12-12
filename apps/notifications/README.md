# notifications

Every notification passes the root `app.ts`'s `notify` hook (`gate.ts`). The gate logs it, then lets it through to push or drops it: the master switch, quiet hours and the per-type switches decide only the push. Types are declared by each app in `plugs.notifications` (`types.ts`); anything unregistered is dropped.

## Inbox

Every notification lands in the inbox, whatever the push settings. The `log` table (`db.ts`) keeps the last 300 with `title`, `body`, `path`, `sent`, `reason` and `read_at` (null = unread). `inbox(limit)`, `unreadCount()` and `markRead(ids)` read and update it.

- `inbox.ts` is the `/notifications` page with all 300; `inboxRows(rows)` draws the rows (unread ones carry the RavelUI dot) and the account menu reuses it.

## Files

- `gate.ts`, `rules.ts` (the pure verdict), `db.ts` (log, inbox, per-type switches), `types.ts`, `send.ts` (`send(type, ...)`), `settings.ts` (master switch and quiet hours), `index.ts` (the settings pane at `/settings/notifications`), `view.ts`, `inbox.ts`.
- Tests: `gate.test.ts`, `rules.test.ts`, `inbox.test.ts`.
