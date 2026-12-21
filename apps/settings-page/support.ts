import { action, argText } from "@ravel/action.ts";
import { account, isSiteOwner, setSupportAccess } from "@ravel/account.ts";
import { html } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { icon } from "@ravel/ui/icons.ts";
import { group, row } from "@ravel/ui/list.ts";
import { LEVELS, levelOf } from "./support-levels.ts";
import { note } from "./ui.ts";

export async function set(ctx: Ctx) {
  if (!isSiteOwner(ctx)) throw new Error("only a team owner can change support access");
  const level = levelOf(argText(ctx, "level"));
  if (level === undefined) throw new Error("level must be 0, 1 or 2");
  await setSupportAccess(level);
}

export default async (ctx: Ctx) => {
  const { supportAccess } = await account();
  const owner = isSiteOwner(ctx);
  const rows = LEVELS.map(({ level, title, sub }) => {
    const on = supportAccess === level;
    const body = row({ title, sub, trail: on ? icon("check", k.accent, 20) : undefined });
    if (!owner) return html`<div class="${on ? "" : "opacity-60"}">${body}</div>`;
    return html`<button type="button" class="block w-full cursor-pointer text-left" data-on:click="ravel.haptic('select'); ${action(ctx, "set", { level })}">${body}</button>`;
  });
  return html`
    <div class="space-y-3">
      ${group(rows)}
      ${note(owner ? "Only change this when you want Ravel's help. You can switch it off again here at any time." : "A team owner sets this for the whole team.")}
    </div>`;
};

export const actions = { set };
