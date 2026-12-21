import { recentChats as recent, type RecentSource } from "@ravel/chats.ts";
import { tagsOf } from "@app/tags/api.ts";

export { allMeta, setHidden } from "@ravel/chats.ts";
export type { ChatMeta, RecentChat } from "@ravel/chats.ts";

export const recentChats = (since: number, limit: number, source: RecentSource = {}) => recent(since, limit, { tags: { tagsOf }, ...source });
