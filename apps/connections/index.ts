import { html } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { screen } from "@ravel/ui/base.ts";
import { pageHeader } from "@ravel/ui/shell.ts";
import { skeletonRows } from "@ravel/ui/skeleton.ts";
import { k } from "@ravel/ui/base.ts";

const skeleton = html`<div class="${k.card} overflow-hidden">${skeletonRows({ count: 4, avatar: false })}</div>`;

/** /connections: what the site is connected to, and how to connect more. */
export default (ctx: Ctx) => {
  if (!ctx.owner) return html``;
  return screen({ kind: "desktop", inline: true, bg: "wash", children: html`<div class="mx-auto flex w-full max-w-[56rem] flex-col gap-4 px-4 pb-10 pt-16 md:px-8 md:pt-10">
    ${pageHeader({ title: "Connections", sub: "The services this site reads from, the logins Claude can use and the tools it can call." })}
    ${slot(ref(import.meta, "./pane"), {}, { skeleton })}
  </div>` });
};
