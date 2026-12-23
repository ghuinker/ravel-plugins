import { settings } from "./settings.ts";
import { attach, checkOf, detach, detachAll, getTag, linksOf, type Tag } from "./db.ts";

export const tagLabel = (tag?: Pick<Tag, "emoji" | "name">) => tag ? tag.name.trim() : "";

export const maxTags = () => settings.get("max");

export function tagsOf(kind: string, itemId: string): Tag[] {
  return linksOf(kind, itemId, "attached").map((link) => getTag(link.tag_id)).filter((tag): tag is Tag => tag !== undefined);
}

export function tagItem(kind: string, itemId: string, tagId: number): boolean {
  if (!Number.isInteger(tagId) || !getTag(tagId)) return false;
  const have = linksOf(kind, itemId, "attached");
  if (have.some((link) => link.tag_id === tagId)) return true;
  if (have.length >= maxTags()) return false;
  attach(kind, itemId, tagId);
  return true;
}

export function untagItem(kind: string, itemId: string, tagId: number) {
  if (tagId === 0) detachAll(kind, itemId);
  else if (Number.isInteger(tagId)) detach(kind, itemId, tagId);
}

export function canOfferTag(kind: string, itemId: string): boolean {
  if (linksOf(kind, itemId, "attached").length) return false;
  const check = checkOf(kind, itemId);
  return !check || (check.source === "ai" && check.state === "checked");
}

export function toggleTag(kind: string, itemId: string, tagId: number, on: boolean): boolean {
  if (on) return tagItem(kind, itemId, tagId);
  untagItem(kind, itemId, tagId);
  return true;
}

