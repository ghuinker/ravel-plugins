# chats

`/chats`: past chats from `chats/*.jsonl`. The page, list, preview, usage card, summary job body and `chats_meta` table are the SDK's (`@ravel/chats.ts`, `@ravel/ui/chats.ts`); this folder mounts them. The dashboard (hero stats, heatmap, "Most changed" panel) is this folder's own code and is passed to `chatsList` as `hero` and `aside`.

- `page.ts`: `chatsPage(import.meta)`, the route. `index.ts`: the list, with the tags app, the dashboard and its side panel passed in (`chatsList({ tags, hero, aside })`; add `usage: false` to drop the usage card, or drop `hero`/`aside` to drop the dashboard).
- `dashboard.ts`, `heat.ts`: `hero`, `heatmap`, `appsAside` and their date math; edit freely, the move scripts keep them.
- `summary.ts`: job `chat-summaries` (schedule here, hourly); a tag sweep is queued when summaries were written. `app.ts` watches `chats`.
- `tag-items.ts`: chats as a taggable kind (plug `tags`).
- `api.ts`: what other apps import (`recentChats`, `allMeta`, `setHidden`).
- Requires `tags` and `settings` (`enabledJobs`).
