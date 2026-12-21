import { clientScript, styles } from "@ravel/client.ts";
import { html } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { screen } from "@ravel/ui/base.ts";
import { pageHeader } from "@ravel/ui/shell.ts";
import { topButtons } from "@app/shell/api.ts";
import { askBox } from "./ask.ts";
import { homeCards } from "./cards.ts";
import { hello } from "./hello.ts";

/** Home: a RavelUI greeting header with the date, the ask box, and a grid of cards that the installed apps put there (`cards.ts`; the card type and `homeCard` are in `@ravel/ui/home_card.ts`). */
export default async (ctx: Ctx) => {
  if (!ctx.owner) return html``;
  const top = hello();
  const cards = await homeCards();
  // The iOS app has no top-right group, so Home shows the buttons apps plug into it (a Today popover, say) at the top right.
  const buttons = ctx.client === "ios" ? await Promise.all((await topButtons()).map((button) => button.render(ctx))) : [];
  const cells = await Promise.all(cards.map(async (card, index) => {
    try {
      return html`<div class="h2-cell" data-card="${card.id}" style="--span:${card.size};--rows:${card.tall ? 2 : 1}">${await card.render(ctx, index)}</div>`;
    } catch (error) {
      console.error(`home card ${card.id} not drawn:`, error);
      return html``;
    }
  }));
  // why: the app's page pane already pads the sides and top, so Home adding its own doubled the space
  const pad = ctx.client === "ios" ? "pt-2" : "px-4 pt-16 md:px-8 md:pt-10";
  return html`
    ${styles(import.meta.resolve("@ravel/ui/home_card.css"))}
    ${styles(import.meta.resolve("./home.css"))}
    ${await clientScript(import.meta.resolve("../ai/loader.client.ts"), {}, { always: true })}
    ${screen({ kind: "desktop", inline: true, bg: "wash", children: html`<div data-ui="home" class="relative mx-auto flex w-full max-w-[78rem] flex-col gap-6 pb-8 ${pad}">
      ${buttons.length ? html`<div class="h2-today">${buttons}</div>` : ""}
      ${pageHeader({
        title: top.greeting,
        sub: top.date,
        lead: html`<canvas class="h2-mark" data-ravel-loader="idle" data-key="hello" data-ignore-morph aria-hidden="true"></canvas>`,
      })}
      ${askBox(ctx)}
      ${cells.length ? html`<div class="h2-grid">${cells}</div>` : ""}
    </div>` })}`;
};
