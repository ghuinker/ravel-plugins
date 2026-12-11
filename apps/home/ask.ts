import { html } from "@ravel/html.ts";
import { icon } from "@ravel/ui/icons.ts";
import type { Ctx } from "@ravel/types.ts";

/** The line under the greeting: type and press Enter to start a chat. It sends to a new chat tab and opens the panel (`$chatOpen`), so the answer streams in there. `todo:` still adds tasks without the AI. */
export function askBox(ctx: Ctx) {
  const send = `evt.preventDefault(); const input = el.querySelector('input'); const text = input.value.trim(); if (text && window.ravelChat) { ravel.haptic('tap'); input.value = ''; input.blur(); $chatOpen = true; const id = ${ctx.client === "ios" ? "ravelChat.ask('')" : "ravelChat.newTab()"}; ravelChat.send(id, text); setTimeout(() => document.querySelector('#claude-panel ravel-chat')?.focus(), 50); }`;
  return html`<form data-ui="ask-box" class="bt-ask mx-auto flex h-[52px] w-full max-w-[44rem] items-center gap-2 rounded-[var(--ui-pill-r,9999px)] bg-[var(--ui-card)] py-1 pl-5 pr-1.5 shadow-[0_0_0_1px_var(--ui-line),0_8px_28px_rgba(var(--ui-shadow),.10)]" data-on:submit="${send}">
    <input type="text" name="ask" autocomplete="off" enterkeyhint="send" placeholder="How can I help?" aria-label="Ask or add a task" class="min-w-0 flex-1 bg-transparent text-[var(--ui-ink)] outline-none placeholder:text-[var(--ui-faint)]" style="font-size:16px" />
    <button type="submit" aria-label="Send" class="grid size-[40px] shrink-0 place-items-center rounded-full bg-[var(--ui-accent)] text-white">${icon("arrowUp", "", 18)}</button>
  </form>`;
}
