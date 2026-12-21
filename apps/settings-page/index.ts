import { component } from "@ravel/component.ts";
import { html, raw } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { skeletonRows } from "@ravel/ui/skeleton.ts";
import { sectionById, sections, type SettingsSection } from "./sections.ts";
import { backTo } from "./ui.ts";

const HOME = raw(`<div data-settings-home hidden></div>`);

const skeleton = html`<div class="${k.card} overflow-hidden">${skeletonRows({ count: 4, avatar: false })}</div>`;

/** A section's heading (on a phone, where the list is hidden), then what it draws. */
const sectionPage = (section: SettingsSection, pane = slot(section.slot, {}, { skeleton }), back: string | null = "/settings") => html`
  <header class="space-y-1">
    ${back ? backTo(back) : ""}<h2 class="${k.title} md:hidden">${section.label}</h2>
  </header>
  ${pane}`;

const notFound = html`<p class="${k.mute}">No such section.</p>`;

/** On a phone /settings is only the list; from md up it shows the first section beside it. The app never shows that pane, so it isn't drawn there. */
export default async (ctx: Ctx) => html`${HOME}${ctx.client === "ios" ? "" : sectionPage((await sections())[0], undefined, null)}`;

export const Section = component(async (ctx: Ctx) => {
  const section = await sectionById(ctx.params.section);
  return section ? sectionPage(section) : notFound;
});

export const JobRuns = component(async () => sectionPage((await sectionById("background"))!, slot(ref(import.meta, "./job-runs"), {}, { skeleton })));
