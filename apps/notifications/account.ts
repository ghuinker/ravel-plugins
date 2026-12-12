import { action } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { ref } from "@ravel/slot.ts";
import { group, row, sectionLabel } from "@ravel/ui/list.ts";
import { chevron } from "@ravel/ui/list.ts";
import type { AccountSection } from "@app/shell/api.ts";
import { inbox, markRead, unreadCount, unreadIds } from "./db.ts";
import { inboxRows } from "./inbox.ts";

const SHOWN = 5;
const SELF = ref(import.meta, "./account");

export function markShown() {
  markRead(unreadIds());
}

export const actions = { markShown };

export const sections: AccountSection[] = [{
  id: "inbox",
  order: 10,
  badge: unreadCount,
  opened: `${action(SELF, "markShown")}.then(() => document.querySelectorAll('.ac-badge').forEach((el) => el.remove()))`,
  render: () => {
    const rows = inbox(SHOWN);
    const unread = unreadCount();
    return html`<div>${sectionLabel("Inbox", { trail: unread ? html`<span class="text-[var(--ui-accent)]">${unread} new</span>` : undefined })}${rows.length
      ? group([...inboxRows(rows), html`<a href="/notifications" class="block no-underline">${row({ title: "See all", trail: chevron() })}</a>`], { flat: true })
      : html`<p class="px-2 py-2 text-[13px] text-[var(--ui-mute)]">Nothing yet.</p>`}</div>`;
  },
}];
