import { component } from "@ravel/component.ts";
import { html } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { homeCard, type HomeCard } from "@ravel/ui/home_card.ts";
import { k } from "@ravel/ui/base.ts";
import { badge } from "@ravel/ui/controls.ts";
import { row, group } from "@ravel/ui/list.ts";
import { nameOf, needsOwner, statusOf } from "./catalog.ts";
import { listSecrets } from "./facts.ts";

/** Draws only while a connection needs the owner: a key waiting to be filled in, one to enter again, or one whose last use failed. */
export const NeedsYou = component(async (ctx: Ctx) => {
  if (!ctx.owner) return html``;
  const waiting = (await listSecrets()).filter(needsOwner);
  if (!waiting.length) return html``;
  const rows = waiting.slice(0, 4).map((info) => {
    const status = statusOf(info);
    return row({ title: nameOf(info), trail: badge({ label: status.label, tone: status.tone, size: "sm" }) });
  });
  const more = waiting.length > 4 ? html`<p class="${k.tiny} ${k.mute}">and ${waiting.length - 4} more</p>` : "";
  return homeCard(Number(ctx.props.i ?? 0), "Connections", html`<a href="/connections" class="block no-underline">${group(rows, { flat: true })}</a>${more}`, { href: "/connections", count: `${waiting.length} need you` });
});

export const cards: HomeCard[] = [
  { id: "connections", order: 6, size: 12, render: (_ctx, index) => slot(ref(import.meta, "./home.NeedsYou"), { i: String(index) }) },
];
