import { html } from "@ravel/html.ts";
import { group, leadIcon, row } from "@ravel/ui/list.ts";
import { chevron } from "@ravel/ui/list.ts";
import type { AccountSection } from "@app/shell/api.ts";

export const sections: AccountSection[] = [{
  id: "settings",
  order: 30,
  render: () => group([html`<a href="/settings" class="block no-underline">${row({ title: "Settings", lead: leadIcon("gear", { tone: "mute" }), trail: chevron() })}</a>`], { flat: true }),
}];
