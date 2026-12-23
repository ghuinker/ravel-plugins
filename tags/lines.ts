import { linksIn, listTags } from "./db.ts";
import { allItems, keyOf } from "./items.ts";

const DAY_MS = 86_400_000;
const QUIET_AFTER_DAYS = 10;
const TAGS_SEEN = 6;
const OPEN_NAMED = 2;

export function tagLines(now = Date.now()): string[] {
  const items = allItems();
  const lines = listTags().map((tag) => {
    const tracked = linksIn(tag.id).flatMap((link) => {
      const item = items.get(keyOf({ kind: link.kind, id: link.item_id }));
      return item?.open === undefined ? [] : item;
    });
    const open = tracked.filter((item) => item.open);
    const touched = Math.max(tag.created_at, ...tracked.map((item) => item.at));
    const quietDays = Math.floor((now - touched) / DAY_MS);
    const named = open.slice(0, OPEN_NAMED).map((item) => item.title).join("; ");
    const state = !open.length ? "nothing open" : `${open.length} open${named ? ` (e.g. ${named})` : ""}`;
    const quiet = quietDays >= QUIET_AFTER_DAYS ? `, QUIET for ${quietDays} days` : "";
    return { quietDays, line: `[${tag.id}] ${tag.name}: ${state}${quiet}` };
  });
  return lines.sort((first, second) => second.quietDays - first.quietDays).slice(0, TAGS_SEEN).map((entry) => entry.line);
}
