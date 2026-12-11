import { html, raw } from "@ravel/html.ts";
import { styles } from "@ravel/client.ts";
import type { LayoutCtx } from "@ravel/types.ts";
import { bar } from "@ravel/nav.ts";
import { k } from "@ravel/ui/base.ts";
import { chevron, group, leadIcon, row } from "@ravel/ui/list.ts";
import { sections, type SettingsSection } from "./sections.ts";
import { iconFor, inScreen } from "./ui.ts";

const railLink = (section: SettingsSection, index: number) => html`
  <a href="/settings/${section.id}" class="block no-underline" ${index === 0 ? raw("data-default") : ""}>${row({ title: section.label, lead: leadIcon(iconFor(section.icon), { filled: true }), trail: chevron() })}</a>`;

/** Settings around every section: the list at /settings on a phone with one section per page, the list beside the pane from md up. The router keeps it in place and swaps only the pane. */
export default async (ctx: LayoutCtx) => inScreen(html`
  ${styles(import.meta.resolve("./settings.css"))}
  <section class="settings-page mx-auto w-full max-w-[1100px] px-[var(--ui-gutter)] pb-12 pt-4 ${k.ink}">
    <header class="mb-5">
      <div class="hidden ${k.tiny} font-semibold uppercase tracking-widest ${k.accent} md:block">My workspace</div>
      ${bar({ title: "Settings" })}
    </header>
    <div class="grid gap-5 md:grid-cols-[15rem_minmax(0,1fr)]">
      <div class="settings-rail md:sticky md:top-4 md:self-start" data-ravel-keep-scroll>${group((await sections()).map(railLink))}</div>
      <div class="settings-pane min-w-0 space-y-6">${ctx.page}</div>
    </div>
  </section>`);
