import { action, argNumber, argText } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { k } from "@ravel/ui/base.ts";
import { badge, button } from "@ravel/ui/controls.ts";
import type { Ctx } from "@ravel/types.ts";
import { type Proposal } from "./db.ts";
import { acceptProposal, declineProposal } from "./proposals.ts";
import { allItems } from "./items.ts";

const TITLES_SHOWN = 4;


const ID = /^[0-9]+$/;
const ideaId = (ctx: Ctx) => (ID.test(argText(ctx, "id")) ? argNumber(ctx, "id") : 0);

// Actions for the Yes/No on a recommended tag; both fragments that show ideas re-export them.
export const acceptIdea = (ctx: Ctx) => void (ideaId(ctx) && acceptProposal(ideaId(ctx)));
export const declineIdea = (ctx: Ctx) => void (ideaId(ctx) && declineProposal(ideaId(ctx)));

/** A recommended tag from the nightly job, with Yes / No. */
export function ideaCard(ctx: Ctx, idea: Proposal, index = 0) {
  const known = allItems();
  const titles = idea.items.map((item) => known.get(`${item.kind}:${item.id}`)?.title).filter(Boolean) as string[];
  return html`
    <div class="${k.card} min-w-0 space-y-3 p-4" style="--i: ${index}; border-left: 4px solid hsl(${(idea.id * 47) % 360} 85% 62%)">
      <div class="min-w-0">
        <div class="${k.tiny} font-semibold uppercase tracking-[.08em] ${k.accent}">✦ Tag idea</div>
        <div class="${k.body} font-semibold ${k.ink}">${idea.name}</div>
        ${idea.description ? html`<p class="m-0 ${k.small} ${k.mute}">${idea.description}</p>` : ""}
      </div>
      <div class="flex flex-wrap gap-1.5">
        ${titles.slice(0, TITLES_SHOWN).map((title) => html`<span class="max-w-full">${badge({ label: title, tone: "neutral", pill: true })}</span>`)}
        ${titles.length > TITLES_SHOWN ? badge({ label: `+${titles.length - TITLES_SHOWN}`, tone: "neutral", pill: true }) : ""}
      </div>
      <div class="flex gap-2">
        <button type="button" class="flex-1 border-0 bg-transparent p-0" data-on:click="ravel.haptic('success'); ${action(ctx, "acceptIdea", { id: idea.id })}">${button({ kind: "primary", label: "Yes, make it", block: true })}</button>
        <button type="button" class="border-0 bg-transparent p-0" data-on:click="ravel.haptic('tap'); ${action(ctx, "declineIdea", { id: idea.id })}">${button({ kind: "soft", label: "No" })}</button>
      </div>
    </div>`;
}
