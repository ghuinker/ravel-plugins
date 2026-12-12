import { html, type Raw } from "@ravel/html.ts";
import { icon } from "@ravel/icons.ts";
import type { LayoutCtx } from "@ravel/types.ts";
import { menu, type MenuOption } from "@ravel/ui/menu.ts";
import { sidebar } from "@ravel/ui/shell.ts";
import { spaceSwitcher } from "@ravel/ui/space_switcher.ts";

type Node = LayoutCtx["nav"][number];

const PHONE_TABS = 4;
const under = (path: string, base: string) => path === base || (base !== "/" && path.startsWith(`${base}/`));
const own = (n: Node): string[] => (n.path ? [n.path, ...(n.also ?? [])] : []);
const kids = (n: Node): string[] => (n.children ?? []).flatMap(within);
const within = (n: Node): string[] => [...own(n), ...kids(n)];
const hit = (ctx: LayoutCtx, paths: string[]) => paths.some((p) => under(ctx.path, p));
/** page: this node's own page; true: a page under it (a link parent whose child is open); a group has no page, so it is page when a child is open. */
const state = (ctx: LayoutCtx, n: Node) => {
  const k = hit(ctx, kids(n));
  if (!n.path) return k ? "page" : "";
  return hit(ctx, own(n)) && !k ? "page" : hit(ctx, own(n)) || k ? "true" : "";
};
const mark = (ctx: LayoutCtx, n: Node) => html`data-nav-also="${(n.also ?? []).join(" ")}" data-nav-kids="${kids(n).join(" ")}" data-nav-within="${within(n).join(" ")}" ${state(ctx, n) ? html`aria-current="${state(ctx, n)}"` : ""}`;
const switcher = (ctx: LayoutCtx, kind: "menu" | "segment") => spaceSwitcher({ spaces: ctx.spaces, current: ctx.page.space?.id, kind });

type SideItem = { lead?: Raw; label: Raw; children?: SideItem[]; open?: boolean };
const sideItem = (ctx: LayoutCtx) => (n: Node): SideItem => ({
  lead: n.icon ? html`<span class="grid size-4 place-items-center text-[var(--ui-mute)]">${icon(n.icon, "size-4")}</span>` : undefined,
  label: n.path ? html`<a href="${n.path}" data-nav ${mark(ctx, n)}>${n.label}</a>` : html`<span data-nav-group ${mark(ctx, n)}>${n.label}</span>`,
  children: n.children?.map(sideItem(ctx)),
  open: hit(ctx, within(n)),
});

/** The desktop sidebar: the space switcher on top, then the nav tree; a node with children folds open when the page is inside it. */
export const side = (ctx: LayoutCtx): Raw => html`<div class="fixed inset-y-0 left-0 z-20 hidden w-[var(--shell-w)] md:block" data-shell-side>${sidebar({
  width: "fill",
  header: html`<div class="px-2 pt-3">${switcher(ctx, "menu")}</div>`,
  sections: [{ items: ctx.nav.map(sideItem(ctx)) }],
})}</div>`;

const tab = (ctx: LayoutCtx, n: Node, i: number, extra: Raw | "" = "") =>
  html`<a href="${n.path}" data-nav data-tab-node="${i}" ${extra} ${mark(ctx, n)}>${n.icon ? icon(n.icon, "size-5") : ""}<span>${n.label}</span></a>`;

/** menu() icons come from RavelUI's own set, so a nav Heroicon goes into the label. */
const link = (c: Node, pad = false): MenuOption => ({ label: c.icon ? html`<span class="flex items-center gap-2.5"><span class="text-[var(--ui-mute)]">${icon(c.icon, "size-5")}</span>${c.label}</span>` : pad ? html`<span class="pl-[30px]">${c.label}</span>` : c.label, href: c.path! });

const options = (n: Node): MenuOption[] =>
  (n.children ?? []).flatMap((c): MenuOption[] =>
    c.children?.length ? [{ heading: c.label }, link(c), ...c.children.map((x) => link(x, true))] : [link(c, !!n.path && !!n.icon)]);

/** A bar entry that opens a menu: a bottom sheet on a phone, a popover under the top bar. An app with children lists itself first. */
const popTab = (ctx: LayoutCtx, n: Node, i: number, extra: Raw | "") => html`
  <span data-tab-wrap data-on:click="$menu = ''" ${extra}>${menu({
    key: `nav-${i}`,
    title: n.label,
    label: n.label,
    kind: "auto",
    align: "left",
    options: n.path ? [link(n), ...options(n)] : options(n),
    trigger: html`<span data-tab-node="${i}" class="contents" ${mark(ctx, n)}>${n.icon ? icon(n.icon, "size-5") : ""}<span>${n.label}</span><span data-caret>${icon("chevron-down", "size-3.5")}</span></span>`,
  })}</span>`;

const barItem = (ctx: LayoutCtx, n: Node, i: number, beyond: boolean) => {
  const extra = beyond ? html`data-beyond` : "";
  if (!n.children?.length) return tab(ctx, n, i, extra);
  if (!n.path) return popTab(ctx, n, i, extra);
  return html`${tab(ctx, n, i, html`data-phone-only ${extra}`)}${popTab(ctx, n, i, html`data-wide-only ${extra}`)}`;
};

const overflowItem = (ctx: LayoutCtx, n: Node, i: number) => n.path ? tab(ctx, n, i) : html`
  <span data-menu-heading>${n.label}</span>${(n.children ?? []).map((c) => tab(ctx, c, i))}`;

/** Phone: a floating bar of the first tabs plus More (the rest). On a wide screen it becomes the top pill when the space's theme asks for tabs, with every entry in the bar. */
export const tabs = (ctx: LayoutCtx): Raw => {
  const fits = ctx.nav.length <= PHONE_TABS + 1;
  const over = fits ? [] : ctx.nav.slice(PHONE_TABS);
  const moreOn = over.some((n) => state(ctx, n));
  return html`<nav data-ui="tab-bar" data-tab-bar data-tab-style="${ctx.page.theme.nav ?? "sidebar"}" data-signals="{moreOpen: false}" aria-label="Pages">
    ${ctx.nav.map((n, i) => barItem(ctx, n, i, i >= PHONE_TABS && !fits))}
    ${over.length ? html`<div data-on:click__outside="$moreOpen = false" data-more-wrap class="relative flex flex-1">
      <button type="button" data-more ${moreOn ? html`aria-current="page"` : ""} data-on:click="ravel.haptic('tap'); $moreOpen = !$moreOpen">${icon("ellipsis-horizontal", "size-5")}<span>More</span></button>
      <div data-menu data-show="$moreOpen" data-on:click="$moreOpen = false" style="display:none">${over.map((n, j) => overflowItem(ctx, n, PHONE_TABS + j))}</div>
    </div>` : ""}
  </nav>`;
};

const pill = (ctx: LayoutCtx, n: Node) => html`<a href="${n.path}" data-nav ${mark(ctx, n)}>${n.label}</a>`;

const withKids = (n: Node): Node[] => [...(n.path && n.children?.length ? [n] : []), ...(n.children ?? []).flatMap(withKids)];

/** Phone: under an app with children the page pane starts with a row of pills (the app first, then its children). One row per such app; nav.client.ts shows the row of the app the page is in. */
export const subRows = (ctx: LayoutCtx): Raw => html`${ctx.nav.flatMap(withKids).map((n) => html`
  <nav data-sub-row data-sub-within="${within(n).join(" ")}" aria-label="${n.label}" ${hit(ctx, within(n)) ? "" : html`hidden`}>${[n, ...(n.children ?? [])].map((c) => pill(ctx, c))}</nav>`)}`;

export const spaceBar = (ctx: LayoutCtx): Raw => ctx.spaces.length > 1 ? html`<div data-space-bar>${switcher(ctx, "segment")}</div>` : html``;
