import { aiPanel, chatButton } from "@app/ai/api.ts";
import { clientScript } from "@ravel/client.ts";
import { html, raw } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { LayoutCtx } from "@ravel/types.ts";
import { backPill, shellInsets, shellScripts, siteSidebar, spaceBar, subRows, tabBar, topGroup } from "@ravel/ui/site_shell.ts";
import { ordered } from "./order.ts";

const TOP = ref(import.meta, "./top");
const ACCOUNT = ref(import.meta, "./account");

const native = html`<style>main#page { max-width: none; padding: 0 !important; } [data-ravel-bar] [data-ravel-leading]:empty { display: none; } body:has([data-immersive]) [data-page-pane] { padding: 0; min-height: 100dvh; }</style>`;

// Visitors get the page alone. In the iOS app the tab bar and the chat are native, so the kit parts render nothing there.
export default async (base: LayoutCtx) => {
  const ctx = { ...base, nav: ordered(base.nav) };
  if (!ctx.owner) return ctx.page;
  const app = ctx.client === "ios";
  const top = ctx.page.theme.nav === "tabs";
  return html`
    ${app ? native : ""}${shellInsets(ctx)}
    <div data-page-pane class="min-h-dvh bg-[var(--ui-canvas,var(--ui-wash))] text-[var(--ui-ink)] ${app ? "" : "p-4 pb-32 md:pb-8"}">${subRows(ctx)}${ctx.page}</div>
    ${top ? "" : siteSidebar(ctx)}${tabBar(ctx, { look: "floating", wide: top ? "top" : "hidden" })}${spaceBar(ctx)}${topGroup(ctx, { items: [chatButton(), slot(TOP, {}, { skeleton: raw("") }), slot(ACCOUNT, {}, { skeleton: raw("") })] })}${backPill(ctx)}${await shellScripts(ctx)}
    ${app ? "" : slot(aiPanel, {}, { skeleton: raw("") })}
    ${await clientScript(import.meta.resolve("./canvas.client.ts"))}
  `;
};
