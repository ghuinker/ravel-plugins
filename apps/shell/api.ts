import type { Ctx } from "@ravel/types.ts";
import { plugModules } from "../../lib/plugs.ts";

/** What an app puts in the account menu: list `account: "./account"` in its `plugs` and export `sections` from that file. A section draws its own heading (`sectionLabel`). */
export type AccountSection = {
  id: string;
  /** Sort key; the plugins use 10, 20, 30. */
  order: number;
  render: (ctx: Ctx) => unknown | Promise<unknown>;
  /** Adds to the count on the avatar. */
  badge?: () => number;
  /** A browser expression (usually an `action()`) that runs each time the menu opens. */
  opened?: string;
};

/** What an app puts beside the avatar in the top-right group: list `top: "./top"` in its `plugs` and export `buttons` from that file. */
export type TopButton = {
  id: string;
  order: number;
  render: (ctx: Ctx) => unknown | Promise<unknown>;
};

export const byOrder = <T extends { order: number }>(items: T[]): T[] => [...items].sort((a, b) => a.order - b.order);

export async function accountSections(): Promise<AccountSection[]> {
  const found = await plugModules<{ sections?: AccountSection[] }>("account");
  return byOrder(found.flatMap(({ mod }) => mod.sections ?? []));
}

export async function topButtons(): Promise<TopButton[]> {
  const found = await plugModules<{ buttons?: TopButton[] }>("top");
  return byOrder(found.flatMap(({ mod }) => mod.buttons ?? []));
}
