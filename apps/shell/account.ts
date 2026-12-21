import { action } from "@ravel/action.ts";
import { account } from "@ravel/account.ts";
import { raw } from "@ravel/html.ts";
import { ref, slot } from "@ravel/slot.ts";
import type { Ctx } from "@ravel/types.ts";
import type { Content } from "@ravel/ui/base.ts";
import { accountMenu } from "@ravel/ui/site_shell.ts";
import { accountSections } from "./api.ts";

const SELF = ref(import.meta, "./account");
const BADGE = ref(import.meta, "./account-badge");

export function refresh() {}

export const actions = { refresh };

export default async (ctx: Ctx) => {
  const [who, sections] = await Promise.all([account().catch(() => null), accountSections()]);
  const email = who?.email ?? ctx.person?.email ?? "";
  const name = who?.username || ctx.person?.name || email.split("@")[0] || "Account";
  const chain = [...sections.flatMap((section) => section.opened ? [section.opened] : []), action(SELF, "refresh")];
  const onOpen = chain.map((step, i) => i ? `.then(() => ${step})` : step).join("");
  return accountMenu(ctx, {
    name,
    email,
    url: who?.url,
    sections: (await Promise.all(sections.map((section) => section.render(ctx)))) as Content[],
    badge: slot(BADGE, {}, { skeleton: raw("") }),
    onOpen,
  });
};
