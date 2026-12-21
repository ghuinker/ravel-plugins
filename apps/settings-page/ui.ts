import { html, raw, type Raw } from "@ravel/html.ts";
import { type Content, k, screen } from "@ravel/ui/base.ts";
import type { IconName } from "@ravel/ui/icons.ts";
import { row, value } from "@ravel/ui/list.ts";
import { narrowAsPhone } from "@ravel/ui/venue.ts";

/** The RavelUI scale for a piece of Settings that is drawn outside the frame (a sheet). Inside the frame it is already there. */
export const inScreen = (children: Content): Raw =>
  html`${narrowAsPhone()}${screen({ kind: "desktop", bg: "wash", inline: true, children: children })}`;

/** Registers the page's parent for the shell's Back button. */
export const backTo = (href: string): Raw => html`<span data-back-to="${href}" hidden></span>`;

const ICONS: Record<string, IconName> = {
  "user-circle": "user", "adjustments-horizontal": "sliders", "light-bulb": "bookmark", "document-text": "note", "cog-6-tooth": "gear",
  bell: "bell", shield: "shield", tag: "tag", "paint-brush": "palette", "device-phone-mobile": "phone", cloud: "cloud", sparkles: "sparkle", "clock": "clock",
};

/** The RavelUI icon for a Settings section's icon name; unknown names get the gear. */
export const iconFor = (name: string): IconName => ICONS[name] ?? "gear";

/** A whole row that is a button: title at the left, a value (with a chevron when it opens something) at the right. */
export const tapRow = (attrs: string, title: Content, trail?: Content, chevron = false): Raw =>
  html`<button type="button" class="block w-full cursor-pointer text-left disabled:opacity-50" ${raw(attrs)}>${row({ title: title, trail: trail == null ? undefined : value(trail, { chevron }) })}</button>`;

/** A centred accent line that acts as a button, the way the last rows of a group do. */
export const actionRow = (attrs: string, label: Content, type = "button"): Raw =>
  html`<button type="${type}" class="flex min-h-[var(--ui-row)] w-full cursor-pointer items-center justify-center font-medium ${k.accent} ${k.body} disabled:opacity-50" ${raw(attrs)}>${label}</button>`;

export const note = (text: Content): Raw => html`<p class="px-4 pt-2 ${k.tiny} ${k.mute}">${text}</p>`;

export const INPUT = `block h-[44px] w-full min-w-0 appearance-none rounded-[var(--ui-control-r,8px)] border bg-transparent px-3 outline-none focus:border-[var(--ui-accent)] ${k.line} ${k.body} ${k.ink}`;
export const TEXTAREA = `block w-full rounded-[var(--ui-control-r,8px)] border bg-transparent p-3 font-mono text-[12px] leading-[1.5] outline-none focus:border-[var(--ui-accent)] ${k.line} ${k.ink}`;
