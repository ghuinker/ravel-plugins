import { html } from "@ravel/html.ts";
import { bar, barButton } from "@ravel/nav.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { button } from "@ravel/ui/controls.ts";
import { group } from "@ravel/ui/list.ts";
import { INPUT, inScreen, note } from "./ui.ts";

// Password text stays in these inputs and goes straight to the core: no signals, actions, database or chat.
const save = `const f = el.closest('form'); const cur = f.elements.current.value, next = f.elements.next.value; if (next !== f.elements.again.value) { $pwerror = 'The new passwords do not match.'; return } $pwbusy = true; ravel.account.changePassword(cur, next).then(() => { f.reset(); ravel.haptic('success'); $pwdone = true }).catch((e) => { ravel.haptic('warning'); $pwerror = e.message }).finally(() => { $pwbusy = false })`;

const field = (name: string, placeholder: string, autocomplete: string) =>
  html`<div class="p-2"><input type="password" name="${name}" placeholder="${placeholder}" autocomplete="${autocomplete}" required data-on:input="$pwerror = ''" class="${INPUT}" /></div>`;

/** The password sheet: current, new, repeat. Changing it logs out the other devices. */
export default (_ctx: Ctx) => inScreen(html`
  <section class="space-y-4 px-[var(--ui-gutter)] pt-6" data-signals__ifmissing="{pwerror: '', pwbusy: false, pwdone: false}">
    ${bar({ title: "Password", toolbar: [barButton({ label: "Close", icon: "x-mark", on: "ravel.haptic('tap'); ravel.close()" })] })}
    <form class="space-y-3" data-show="!$pwdone" data-on:submit__prevent="${save}">
      ${group([field("current", "Current password", "current-password"), field("next", "New password", "new-password"), field("again", "Repeat new password", "new-password")])}
      <p data-show="$pwerror" style="display:none" data-text="$pwerror" class="px-4 ${k.small} ${k.bad}"></p>
      ${note("Changing your password logs out every other device and keeps this one signed in.")}
      <button type="submit" data-attr:disabled="$pwbusy" class="block w-full cursor-pointer border-0 bg-transparent p-0 disabled:opacity-50">${button({ kind: "primary", size: "lg", block: true, label: "Change password" })}</button>
    </form>
    <div data-show="$pwdone" style="display:none" class="space-y-3">
      <p class="px-4 ${k.body}">Password changed. Other devices were logged out.</p>
      <button type="button" data-on:click="ravel.haptic('tap'); ravel.close()" class="block w-full cursor-pointer border-0 bg-transparent p-0">${button({ kind: "primary", size: "lg", block: true, label: "Done" })}</button>
    </div>
  </section>`);
