import { html } from "@ravel/html.ts";
import { ref } from "@ravel/slot.ts";

/** The chat panel. */
export const aiPanel = ref(import.meta, "./index");

/** The round chat button for the top-right group (`topGroup` in `@ravel/ui/site_shell.ts`, which also carries the .ai-btn and .fab-* rules). Opens the panel; its mark shows when the chat is working. */
export const chatButton = () => html`<button type="button" id="claude-fab" aria-label="Open chat" data-on:click="ravel.haptic('tap'); $chatOpen = true, setTimeout(() => document.querySelector('#claude-panel ravel-chat')?.focus(), 50)" class="ai-btn">
  <span class="fab-busy"><canvas data-ravel-loader="knot" data-key="fab" data-ignore-morph class="fab-loader"></canvas></span>
  <span class="fab-idle"><canvas data-ravel-loader="idle" data-key="fab-idle" data-ignore-morph class="fab-idle-loader"></canvas></span>
</button>`;

