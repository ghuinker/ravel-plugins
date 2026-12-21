# notifications

Thin folder over the SDK's notifications (`@ravel/notifications.ts`). Every notification passes the root `app.ts`'s `notify` hook (`gate.ts`), which logs it and lets it through to push or drops it: the master switch, quiet hours and the per-type switches decide only the push. Apps declare types in `plugs.notifications`; anything unregistered is dropped. The log is the `notifications_log` table in main.

- `app.ts`: the `/notifications` route and the `settings` and `account` plugs.
- `settings.ts`, `index.ts` (pane at `/settings/notifications`), `inbox.ts` (the page), `account.ts` (Inbox in the account menu), `gate.ts`: each mounts a piece from `@ravel/notifications.ts`, `@ravel/ui/notifications.ts` or `@ravel/ui/notifications_pane.ts`.
- Other apps import `send`, `canSendNow` and `NotificationSpec` from `@ravel/notifications.ts`.
