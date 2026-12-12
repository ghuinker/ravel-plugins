import type { Ctx } from "@ravel/types.ts";

/** Click handler that opens a new chat and sends the text held in the element's data-ask. */
export const ask = (ctx: Ctx) =>
  `ravel.haptic('tap'); $chatOpen = true; const id = ${ctx.client === "ios" ? "ravelChat.ask('')" : "ravelChat.newTab()"}; ravelChat.send(id, el.dataset.ask); setTimeout(() => document.querySelector('#claude-panel ravel-chat')?.focus(), 50)`;
