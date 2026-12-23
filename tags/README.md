# tags

The engine behind tags. A tag has a name and color (`hue`). Each thing on the site (a task, a note, a chat, an app) can carry several, up to `tags.max` (the Tags section of Settings, default 3). There are no pages here: apps show the chips and pickers for their own items, and the Settings pane (`pane.ts`, declared in `settings.ts`) renames, recolors, merges, deletes and adds tags.

Tags knows nothing about particular apps. An app offers its items through the `tags` plug and reads tags through `api.ts`.

Setting keys and the job names below are written short. From outside this plugin, put `ghuinker__ravel_plugins__` in front: `ghuinker__ravel_plugins__tags.max`, and the job `ghuinker__ravel_plugins__tags/tag-sweep`.

## Offering items

In the app's `app.ts`:

```ts
export const plugs = { tags: "./tag-items" };
```

In its `tag-items.ts`:

```ts
import { db, table } from "@ravel/db.ts";

const CHORES = table(import.meta, "", "id TEXT PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL");

export const tagKinds = {
  chore: {
    label: "Chore",
    plural: "Chores",
    icon: "check",
    list: () =>
      (db.prepare(`SELECT * FROM ${CHORES}`).all() as { id: string; title: string; done: number; updated_at: number }[])
        .map((row) => ({ kind: "chore", id: row.id, title: row.title, text: "", done: row.done === 1, open: row.done !== 1, href: `/chores/${row.id}`, at: row.updated_at })),
  },
};
```

An item is `{ kind, id, title, text, done, open?, href, at }`; `at` is when it last moved, in milliseconds. Set `open` only on things that get finished: `true` until it is done, then `false`. Tags counts and names a tag's open items and calls the tag quiet when none of those has moved in 10 days. Leave `open` out on notes, chats and the like. Two apps may give the same kind; their items are listed together.

Don't import tags' types in `tag-items.ts`, and don't load tags at its top level (`await pluginApi("ghuinker/ravel-plugins/tags")` there waits on itself).

## Using tags from a page

A page that should keep working with tags off asks for the api when it renders, and passes its own type:

```ts
import { pluginApi } from "@ravel/plugins.ts";
import { html } from "@ravel/html.ts";

type Tags = { tagsOf: (kind: string, id: string) => { id: number; name: string }[]; queueSweep: () => Promise<void> };

export default async () => {
  const tags = await pluginApi<Tags>("ghuinker/ravel-plugins/tags");
  return html`<ul>${(tags?.tagsOf("chore", "42") ?? []).map((tag) => html`<li>${tag.name}</li>`)}</ul>`;
};
```

Call `queueSweep()` after adding or editing items, so new ones get tagged.

## api.ts

Code that can't work without tags, such as another plugin, imports it directly:

```ts
import { listTags, tagsOf, toggleTag } from "@plugins/ghuinker/ravel-plugins/tags/api.ts";
```

That import fails while tags is off. `api.ts` is the contract with every site that uses tags, so keep its names and shapes.

- Tags: `listTags`, `recentTags`, `getTag`, `addTag`, `isDormant`, `tagLabel`, `maxTags`.
- An item's tags: `tagsOf`, `tagItem` (false when unknown or at the limit), `untagItem` (0 removes all), `toggleTag`, `attach`, `detachAll`, `dismiss`, `canOfferTag`, `checkOf`, `linksIn`.
- Ideas for new tags: `proposals`, `acceptIdea`, `declineIdea`.
- Everything taggable: `allItems`. `tagLines` is a line per live tag for an assistant. `queueSweep`.

## Tagging

Items are tagged **by Claude**, and the owner can always tag by hand:
- `matcher.ts`: Haiku sorts items never looked at before and answers with zero to `tags.max` tags each. The best match attaches when confident and is "suggested" when unsure; a second or third tag attaches only when it is very confident (0.85) and the best one attached; no fit is just "looked at". **Each item is judged once**; any row in the checks table means "looked at", so editing an item never triggers another check. Items with under 4 characters wait. With no tags, nothing is judged.
- `sweep.ts` (job `tag-sweep`): runs the matcher. `queueSweep()` in `queue.ts` schedules it a minute out, once per burst. Adding a tag does too.
- `suggest.ts` (job `tag-suggest`, nightly): sweeps, then Sonnet looks at loose items for groups of 3+ that deserve a tag (`proposals.ts`). `ideas.ts` draws an idea with Yes and No. The step runs one at a time and re-reads the queue after Sonnet answers, so the 3-idea limit and the repeat check hold; Sonnet is also told which apps are already built. No is remembered: the same name, or mostly the same items, is never proposed again.
- The owner always wins: tagging or untagging by hand writes a `manual` row and marks the item looked at, and the AI never touches it again.

## Ranking

Tags are ordered by how alive they are. `rank.ts` gives each tag a `heat`: every item under it counts for how recently it moved (half-life 3 weeks); unfinished items count fully and never fade below a floor, finished ones count for 30%. The nightly job `tag-rank` (`rank-job.ts`) saves it. `listTags()` returns pinned tags first, then by heat, then by name. A tag is dormant when its heat is under `DORMANT_BELOW` (0.3) and it isn't pinned. New tags start hot.

## Tables

`ghuinker__ravel_plugins__tags`, `ghuinker__ravel_plugins__tags_items` (one row per item and tag: `state` attached or suggested, `source` ai or manual, `confidence`), `ghuinker__ravel_plugins__tags_checks` (one row per item looked at: `checked`, or `dismissed` when the owner said no to a suggestion) and `ghuinker__ravel_plugins__tags_proposals`.
