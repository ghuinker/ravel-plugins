import { action } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { live } from "@ravel/job.ts";
import type { Ctx } from "@ravel/types.ts";
import { accountSections } from "./api.ts";

export function refresh() {}

export const actions = { refresh };

/** The count on the avatar: the sum of every section's badge. It re-fetches on every page change and when a job run changes. */
export default async (ctx: Ctx) => {
  const count = (await accountSections()).reduce((sum, section) => sum + (section.badge?.() ?? 0), 0);
  return html`<span style="display:contents" ${live(ctx)} data-on:ravel-navigated__window="${action(ctx, "refresh")}">${count ? html`<span class="ac-badge">${count > 9 ? "9+" : count}</span>` : ""}</span>`;
};
