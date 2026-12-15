import { aiPanel, topGroup } from "@app/ai/api.ts";
import { clientScript, styles } from "@ravel/client.ts";
import { html, raw } from "@ravel/html.ts";
import { icon } from "@ravel/icons.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { LayoutCtx } from "@ravel/types.ts";
import { backPill } from "./back.ts";
import { side, spaceBar, subRows, tabs } from "./frame.ts";
import { canvasScript, navScript } from "./nav.ts";
import { ordered } from "./order.ts";

const TOP = ref(import.meta, "./top");
const ACCOUNT = ref(import.meta, "./account");

// Shown only on pages with data-immersive (frame.css): back in history after in-site navigation, otherwise home.
const immersiveBack = html`<button type="button" data-immersive-back aria-label="Back" class="ai-btn" data-on:click="ravel.haptic('tap'); document.referrer.startsWith(location.origin) && history.length > 1 ? history.back() : (location.href = '/')">${icon("chevron-left", "size-5")}</button>`;

// Visitors get the page alone. In the iOS app the tab bar and the chat are native, so the page leaves out its own.
export default async (base: LayoutCtx) => {
  const ctx = { ...base, nav: ordered(base.nav) };
  if (!ctx.owner) return ctx.page;
  const inApp = ctx.client === "ios";
  const style = ctx.page.theme.nav === "tabs" ? "tabs" : "sidebar";
  return html`
    ${inApp
      ? html`<style>[data-page-pane] { padding: var(--ravel-inset-top) calc(var(--ravel-inset-right) + var(--ui-gutter, 16px)) calc(var(--ravel-inset-bottom) + 1rem) calc(var(--ravel-inset-left) + var(--ui-gutter, 16px)); } [data-page-pane]:has([data-bleed]) { padding-top: 0; } [data-page-pane]:has([data-ui=fab]) { padding-bottom: calc(var(--ravel-inset-bottom) + 5rem); }</style>`
      : html`<style>@media (max-width: 767px) { [data-page-pane] { --ravel-inset-bottom: calc(env(safe-area-inset-bottom, 0px) + 5.25rem); } }</style>`}
    ${styles(import.meta.resolve("./frame.css"))}
    <div data-page-pane data-tab-style="${style}" class="min-h-dvh bg-[var(--ui-canvas,var(--ui-wash))] text-[var(--ui-ink)] ${inApp ? "" : "p-4 pb-32 md:pb-8"}">${inApp ? "" : subRows(ctx)}${ctx.page}</div>
    ${inApp ? "" : html`${style === "sidebar" ? side(ctx) : ""}${tabs(ctx)}${spaceBar(ctx)}${topGroup(immersiveBack, slot(TOP, {}, { skeleton: raw("") }), slot(ACCOUNT, {}, { skeleton: raw("") }))}${await backPill()}${await navScript()}`}
    ${inApp ? "" : slot(aiPanel, {}, { skeleton: raw("") })}
    ${await canvasScript()}
    ${styles(import.meta.resolve("./sheet-drag.css"))}${await clientScript(import.meta.resolve("./sheet-drag.client.ts"))}
  `;
};
