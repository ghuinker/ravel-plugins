import { html, type Raw } from "@ravel/html.ts";
import { icon } from "@ravel/icons.ts";
import type { LayoutCtx } from "@ravel/types.ts";
import { sidebar } from "@ravel/ui/shell.ts";
import { spaceSwitcher } from "@ravel/ui/space_switcher.ts";

type Entry = LayoutCtx["nav"][number];

const PHONE_TABS = 4;
const under = (path: string, base: string) => path === base || (base !== "/" && path.startsWith(`${base}/`));
const current = (ctx: LayoutCtx, e: Entry) => [e.path, ...(e.also ?? [])].some((p) => under(ctx.path, p));
const switcher = (ctx: LayoutCtx, kind: "menu" | "segment") => spaceSwitcher({ spaces: ctx.spaces, current: ctx.page.space?.id, kind });
const mark = (ctx: LayoutCtx, e: Entry) => html`data-nav-also="${(e.also ?? []).join(" ")}" ${current(ctx, e) ? html`aria-current="page"` : ""}`;

/** The desktop sidebar: the space switcher on top, every tab, then the More entries under their own heading. */
export const side = (ctx: LayoutCtx): Raw => {
  const item = (e: Entry) => ({
    lead: html`<span class="grid size-4 place-items-center text-[var(--ui-mute)]">${icon(e.icon, "size-4")}</span>`,
    label: html`<a href="${e.path}" data-nav ${mark(ctx, e)}>${e.label}</a>`,
  });
  const main = ctx.nav.filter((e) => !e.extra), more = ctx.nav.filter((e) => e.extra);
  return html`<div class="fixed inset-y-0 left-0 z-20 hidden w-[var(--shell-w)] md:block" data-shell-side>${sidebar({
    width: "fill",
    header: html`<div class="px-2 pt-3">${switcher(ctx, "menu")}</div>`,
    sections: [{ items: main.map(item) }, ...(more.length ? [{ rule: true, heading: { label: "More", upper: true }, items: more.map(item) }] : [])],
  })}</div>`;
};

const tab = (ctx: LayoutCtx, e: Entry, over: boolean) => html`
  <a href="${e.path}" data-nav ${over ? html`data-over` : ""} ${mark(ctx, e)}>${icon(e.icon, "size-5")}<span>${e.label}</span></a>`;

/** Phone: a floating bar of the first tabs plus More (the rest and the extra entries). On a wide screen it becomes the top pill when the space's theme asks for tabs. */
export const tabs = (ctx: LayoutCtx): Raw => {
  const main = ctx.nav.filter((e) => !e.extra), extra = ctx.nav.filter((e) => e.extra);
  const fits = main.length + extra.length <= PHONE_TABS + 1;
  const shown = fits ? [...main, ...extra] : main.slice(0, PHONE_TABS);
  const over = fits ? [] : [...main.slice(PHONE_TABS).map((e) => ({ e, over: true })), ...extra.map((e) => ({ e, over: false }))];
  const moreOn = over.some(({ e }) => current(ctx, e));
  return html`<nav data-ui="tab-bar" data-tab-bar data-tab-style="${ctx.page.theme.nav ?? "sidebar"}" data-signals="{moreOpen: false}" aria-label="Pages">
    ${shown.map((e) => tab(ctx, e, false))}
    ${over.length ? html`<div data-on:click__outside="$moreOpen = false" data-more-wrap class="relative flex flex-1">
      <button type="button" data-more ${moreOn ? html`aria-current="page"` : ""} data-on:click="ravel.haptic('tap'); $moreOpen = !$moreOpen">${icon("ellipsis-horizontal", "size-5")}<span>More</span></button>
      <div data-menu data-show="$moreOpen" data-on:click="$moreOpen = false" style="display:none">${over.map(({ e, over }) => tab(ctx, e, over))}</div>
    </div>` : ""}
  </nav>`;
};

export const spaceBar = (ctx: LayoutCtx): Raw => ctx.spaces.length > 1 ? html`<div data-space-bar>${switcher(ctx, "segment")}</div>` : html``;
