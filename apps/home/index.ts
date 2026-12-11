import { clientScript, styles } from "@ravel/client.ts";
import { html } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { screen } from "@ravel/ui/base.ts";
import { pageHeader } from "@ravel/ui/shell.ts";
import { ref, slot } from "@ravel/slot.ts";
import { askBox } from "./ask.ts";
import { homeCards } from "./cards.ts";
import { hello } from "./hello.ts";

// The shell app of a site may offer a Today popover (`shell/today.ts`); the iOS app has no native button for it, so Home shows it at the top right.
const TODAY = ref(import.meta, "../shell/today");
const hasToday = (() => { try { return Deno.statSync(new URL("../shell/today.ts", import.meta.url)).isFile; } catch { return false; } })();

/** Home: a RavelUI greeting header with the date, the ask box, and a grid of cards that the installed apps put there (`cards.ts`, `api.ts`). */
export default async (ctx: Ctx) => {
  if (!ctx.owner) return html``;
  const top = hello();
  const cards = await homeCards();
  const cells = await Promise.all(cards.map(async (card, index) => {
    try {
      return html`<div class="h2-cell" data-card="${card.id}" style="--span:${card.size};--rows:${card.tall ? 2 : 1}">${await card.render(ctx, index)}</div>`;
    } catch (error) {
      console.error(`home card ${card.id} not drawn:`, error);
      return html``;
    }
  }));
  return html`
    ${styles(import.meta.resolve("./home.css"))}
    ${await clientScript(import.meta.resolve("../ai/loader.client.ts"), {}, { always: true })}
    ${screen({ kind: "desktop", inline: true, bg: "wash", children: html`<div data-ui="home" class="relative mx-auto flex w-full max-w-[78rem] flex-col gap-6 px-4 pb-8 pt-16 md:px-8 md:pt-10">
      ${ctx.client === "ios" && hasToday ? html`<div class="h2-today">${slot(TODAY, {}, { skeleton: html`` })}</div>` : ""}
      ${pageHeader({
        title: top.greeting,
        sub: top.date,
        lead: html`<canvas class="h2-mark" data-ravel-loader="idle" data-key="hello" data-ignore-morph aria-hidden="true"></canvas>`,
      })}
      ${askBox(ctx)}
      ${cells.length ? html`<div class="h2-grid">${cells}</div>` : ""}
    </div>` })}`;
};
