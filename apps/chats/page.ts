import { bar } from "@ravel/nav.ts";
import { html } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { screen } from "@ravel/ui/base.ts";
import { largeTitle } from "@ravel/ui/phone.ts";
import { skeletonRows } from "@ravel/ui/skeleton.ts";

const FRAME = { kind: "desktop", bg: "wash", inline: true } as const; // inline keeps the palette and scale inside the site frame

/** A plain wide page; the list itself is `index.ts`. The iOS app draws the title in its native bar. */
export default (ctx: Ctx) => screen({
  ...FRAME,
  children: html`
    <section class="space-y-5">
      ${ctx.client === "ios" ? bar({}) : html`<div class="max-md:pr-14">${largeTitle("Chats", { sub: "Your past chats: search, tag, pin and pick one to continue." })}</div>`}
      <div class="min-w-0 space-y-6">${slot(ref(import.meta, "./index"), {}, { skeleton: html`<div class="overflow-hidden rounded-[var(--ui-card-r)] bg-[var(--ui-card)]">${skeletonRows({ count: 6 })}</div>` })}</div>
    </section>`,
});
