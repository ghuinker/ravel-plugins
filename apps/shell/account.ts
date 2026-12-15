import { action } from "@ravel/action.ts";
import { account } from "@ravel/account.ts";
import { styles } from "@ravel/client.ts";
import { html, raw } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import { avatar } from "@ravel/ui/controls.ts";
import { icon } from "@ravel/ui/icons.ts";
import { group, leadIcon, row, sectionLabel } from "@ravel/ui/list.ts";
import { accountSections } from "./api.ts";

const SELF = ref(import.meta, "./account");
const BADGE = ref(import.meta, "./account-badge");
const KEY = "account";

export const initials = (name: string, email: string): string => {
  const words = (name || email.split("@")[0] || "?").split(/[\s._-]+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
};

export function refresh() {}

export const actions = { refresh };

const open = `$menu === '${KEY}'`;

export default async (ctx: Ctx) => {
  const [who, sections] = await Promise.all([account().catch(() => null), accountSections()]);
  const email = who?.email ?? ctx.member?.email ?? "";
  const name = who?.username || ctx.member?.name || email.split("@")[0] || "Account";
  const chain = [...sections.flatMap((section) => section.opened ? [section.opened] : []), action(SELF, "refresh")];
  const onOpen = chain.map((step, i) => i ? `.then(() => ${step})` : step).join("");
  const body = await Promise.all(sections.map((section) => section.render(ctx)));
  const links = group([
    ...(who?.url ? [html`<a href="${who.url}" class="block no-underline">${row({ title: "Your public site", sub: who.url.replace(/^https?:\/\//, ""), lead: leadIcon("globe", { tone: "mute" }), trail: icon("external", "", 14) })}</a>`] : []),
    html`<button type="button" class="block w-full cursor-pointer text-left" data-on:click="ravel.haptic('warning'); ravel.logout()">${row({ title: "Log out", lead: leadIcon("logout", { tone: "bad" }) })}</button>`,
  ], { flat: true });
  return html`${styles(import.meta.resolve("./account.css"))}
    <div class="ac" data-signals__ifmissing="{menu: ''}" data-on:click__outside="${open} && ($menu = '')" data-on:keydown__window="evt.key === 'Escape' && ${open} && ($menu = '')">
      <button type="button" class="ac-btn" aria-label="Account" aria-haspopup="menu" data-attr:aria-expanded="${open} ? 'true' : 'false'" data-on:click__stop="ravel.haptic('tap'); $menu = ${open} ? '' : '${KEY}'; if (${open}) ${raw(onOpen)}">
        ${avatar({ initials: initials(who?.username ?? "", email), tone: "info", size: 34 })}${slot(BADGE, {}, { skeleton: raw("") })}
      </button>
      <div role="menu" popover="manual" class="ac-pop" data-effect="${open} ? (el.matches(':popover-open') || el.showPopover()) : (el.matches(':popover-open') && el.hidePopover())" data-on:click="(evt.target === el || evt.target.closest('a')) && ($menu = '')">
        <div class="ac-body">
          <div class="ac-head"><b>${name}</b><span>${email}</span></div>
          ${body}
          <div>${sectionLabel("Account")}${links}</div>
        </div>
      </div>
    </div>`;
};
