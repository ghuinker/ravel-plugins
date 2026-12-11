import { account } from "@ravel/account.ts";
import { html } from "@ravel/html.ts";
import { bar, barButton } from "@ravel/nav.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { button } from "@ravel/ui/controls.ts";
import { group } from "@ravel/ui/list.ts";
import { USERNAME_PATTERN } from "./username.ts";
import { INPUT, inScreen, note } from "./ui.ts";

const done = (ownPage: boolean) => `ravel.haptic('tap'); ravel.close()${ownPage ? "" : "; location.reload()"}`;

// The pattern is a fixed regex; the typed name only ever reaches the core call, never an attribute value.
const save = `const n = $newusername.trim(); if (!/${USERNAME_PATTERN.source}/.test(n) || n.length > 30) { $usernameerror = 'Use lowercase letters, digits and inner dashes (30 at most).'; return } $usernamebusy = true; ravel.account.setUsername(n).then((r) => { ravel.haptic('success'); $usernamedone = r.url }).catch((e) => { ravel.haptic('warning'); $usernameerror = e.message }).finally(() => { $usernamebusy = false })`;

const submit = (label: string, attrs = "") => html`<button type="submit" class="block w-full cursor-pointer border-0 bg-transparent p-0 disabled:opacity-50" ${attrs ? html`data-attr:disabled="${attrs}"` : ""}>${button({ kind: "primary", size: "lg", block: true, label })}</button>`;

/** The username sheet: one field, the cost of renaming in a line, one button. */
export default async (ctx: Ctx) => {
  const { username } = await account();
  return inScreen(html`
    <section class="space-y-4 px-[var(--ui-gutter)] pt-6" data-signals__ifmissing="{newusername: '', usernameerror: '', usernamebusy: false, usernamedone: ''}">
      ${bar({ title: "Username", toolbar: [barButton({ label: "Close", icon: "x-mark", on: "ravel.haptic('tap'); ravel.close()" })] })}
      <form data-show="!$usernamedone" class="space-y-3" data-on:submit__prevent="${save}">
        ${group([html`<div class="p-2"><input data-bind:newusername data-on:input="$usernameerror = ''" value="" placeholder="${username || "new-name"}" maxlength="30" autocomplete="off" autocapitalize="none" class="${INPUT}" /></div>`])}
        <p data-show="$usernameerror" style="display:none" data-text="$usernameerror" class="px-4 ${k.small} ${k.bad}"></p>
        ${note("Every link shared under the old name stops working: shared pages, webhook URLs you gave other services and QR codes. Custom domains keep working.")}
        ${submit("Change username", "$usernamebusy")}
      </form>
      <div data-show="$usernamedone" style="display:none" class="space-y-3">
        <p class="px-4 ${k.body}">Your address is now <span class="${k.accent}" data-text="$usernamedone"></span></p>
        <button type="button" data-on:click="${done(!!ctx.ownPage)}" class="block w-full cursor-pointer border-0 bg-transparent p-0">${button({ kind: "primary", size: "lg", block: true, label: "Done" })}</button>
      </div>
    </section>`);
};
