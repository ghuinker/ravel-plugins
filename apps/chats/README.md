# chats

`/chats`: past chats from `chats/*.jsonl`. The page, list, hero, preview, usage card, summary job body and `chats_meta` table are the SDK's (`@ravel/chats.ts`, `@ravel/ui/chats.ts`); this folder mounts them.

- `page.ts`: `chatsPage(import.meta)`, the route. `index.ts`: the list, with the tags app passed in (`chatsList({ tags })`; add `usage: false` to drop the usage card).
- `summary.ts`: job `chat-summaries` (schedule here, hourly); a tag sweep is queued when summaries were written. `app.ts` watches `chats`.
- `tag-items.ts`: chats as a taggable kind (plug `tags`).
- `api.ts`: what other apps import (`recentChats`, `allMeta`, `setHidden`).
- Requires `tags` and `settings` (`enabledJobs`).
