import { action, selfURL } from "@ravel/action.ts";
import { html, raw } from "@ravel/html.ts";
import { renderMarkdown } from "@ravel/ui/rich_markdown.ts";
import { k } from "@ravel/ui/base.ts";
import { button } from "@ravel/ui/controls.ts";
import { TEXTAREA } from "./ui.ts";
import type { Ctx } from "@ravel/types.ts";
import { backupInstructions, INSTRUCTIONS_FILE, readInstructions, restoreInstructions, writeInstructions } from "./instructions-file.ts";

// Shown once on the next render.
let notice = "";

export function save(ctx: Ctx) {
  const text = String(ctx.signals.claudemd ?? "");
  notice = writeInstructions(text) ? "Saved. The previous version is kept for Revert." : "That couldn't be saved (empty or too long).";
}

export function revert() {
  notice = restoreInstructions() ? "Reverted to the version before your last save." : "No earlier version to go back to.";
}

const ASK_REVIEW = "Read my CLAUDE.md and suggest what to add, tighten or remove. Only propose changes; do not edit it until I say which ones.";
const ASK_CHANGE = "Change my CLAUDE.md: ";

const askButton = (label: string, text: string, primary = false) => html`
  <button type="button" data-on:click="ravel.haptic('tap'); ravelChat.ask('${text}')" class="cursor-pointer border-0 bg-transparent p-0">${button({ kind: primary ? "primary" : "outline", label })}</button>`;

export default (ctx: Ctx) => {
  const message = notice;
  notice = "";
  const hasBackup = backupInstructions() !== undefined;
  return html`
    <div class="space-y-4" data-signals="{editinstr: false}">
      <div class="flex flex-wrap items-center gap-2">
        ${askButton("Ask Claude to improve it", ASK_REVIEW, true)}
        ${askButton("Ask for a change…", ASK_CHANGE)}
        <button type="button" data-on:click="$editinstr = !$editinstr" class="ml-auto min-h-6 cursor-pointer border-0 bg-transparent ${k.small} ${k.mute} underline" data-text="$editinstr ? 'Back to read-only' : 'Edit by hand'"></button>
      </div>
      ${message ? html`<p class="${k.small} ${k.accent}">${message}</p>` : ""}
      <div data-show="!$editinstr" class="rui-md ${k.card} p-5">${raw(renderMarkdown(readInstructions()))}</div>
      <div data-show="$editinstr" style="display:none" class="space-y-3">
        <textarea data-bind:_claudemd rows="26" spellcheck="false" class="${TEXTAREA}">${readInstructions()}</textarea>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" data-on:click="@post('${selfURL(ctx, { action: "save" })}', {payload: {claudemd: $_claudemd}})" class="cursor-pointer border-0 bg-transparent p-0">${button({ kind: "primary", label: "Save" })}</button>
          ${hasBackup ? html`<button type="button" data-on:click="confirm('Go back to the version before your last save?') && ${action(ctx, "revert")}" class="cursor-pointer border-0 bg-transparent p-0">${button({ kind: "outline", label: "Revert last save" })}</button>` : ""}
        </div>
      </div>
    </div>`;
};

export const actions = { revert, save };
