import { ref } from "@ravel/slot.ts";
import { account } from "@ravel/account.ts";
import { auth } from "@ravel/claude.ts";
import { html } from "@ravel/html.ts";
import { openSheet } from "@ravel/nav.ts";
import type { Ctx } from "@ravel/types.ts";
import { avatar, button } from "@ravel/ui/controls.ts";
import { k } from "@ravel/ui/base.ts";
import { group, row } from "@ravel/ui/list.ts";
import zoneBlock from "./zone.ts";
import { actionRow, INPUT, tapRow } from "./ui.ts";

const hero = (username: string, url: string) => group([row({
  lead: avatar({ initials: (username || "?").slice(0, 1).toUpperCase(), size: 56 }),
  title: username || "No username yet",
  sub: url ? html`<a href="${url}" class="${k.accent} no-underline" target="_blank" rel="noopener">${url.replace(/^https?:\/\/[^.]+\./, `${username}@`)}</a>` : "Pick one to get a public address.",
})]);

/** The core ends the other sessions; the count is shown in place so the page behind stays put. */
const logoutOthers = `ravel.haptic('warning'); $othersbusy = true; ravel.account.logoutAll().then((r) => { $othersdone = r.ended === 0 ? 'No other devices were logged in.' : 'Logged out ' + r.ended + (r.ended === 1 ? ' other device.' : ' other devices.') }).catch((e) => { $othersdone = e.message }).finally(() => { $othersbusy = false })`;

const claudeStatus = async () => {
  try {
    const { loggedIn, email, subscriptionType } = await auth();
    return { loggedIn, email: email ?? "", plan: subscriptionType ?? "" };
  } catch {
    return { loggedIn: false, email: "", plan: "" };
  }
};

/** Step 1 gets the sign-in link; step 2 sends the code it shows. The code stays in the page's own script. */
const claudeStart = `ravel.haptic('tap'); $cbusy = true; $cerr = ''; ravel.claude.login().then((r) => { $curl = r.url; $cstep = 1 }).catch((e) => { $cerr = e.message }).finally(() => { $cbusy = false })`;
const claudeSend = `ravel.haptic('tap'); $cbusy = true; $cerr = ''; ravel.claude.submitCode(document.getElementById('claude-code').value.trim()).then((r) => { document.getElementById('claude-code').value = ''; ravel.haptic('success'); $cstep = 0; $cok = r.loggedIn ? 'Logged in' + (r.email ? ' as ' + r.email : '') + '.' : 'Not logged in.' }).catch((e) => { ravel.haptic('warning'); $cerr = e.message }).finally(() => { $cbusy = false })`;

export default async (ctx: Ctx) => {
  const [{ email, username, url }, claude] = await Promise.all([account(), claudeStatus()]);
  const sheet = (name: string) => `ravel.haptic('tap'); ${openSheet(ref(import.meta, name), {}, "large")}`;
  return html`
    <div class="space-y-5" data-signals="{othersbusy: false, othersdone: '', cstep: 0, curl: '', cerr: '', cok: '', cbusy: false}">
      ${hero(username, url)}
      ${group([
        row({ title: "Email", trail: email }),
        tapRow(`data-on:click="${sheet("./account-username")}"`, "Username", username || "Not set", true),
        tapRow(`data-on:click="${sheet("./account-password")}"`, "Password", "", true),
      ])}
      ${zoneBlock(ctx)}
      <div>
        <div ${claude.loggedIn ? "" : html`data-init="${claudeStart}"`}>${group([
          row({ title: "Claude", trail: html`<span class="${claude.loggedIn ? "" : k.accent}">${claude.loggedIn ? [claude.email, claude.plan].filter(Boolean).join(" · ") || "Logged in" : "Not logged in"}</span>` }),
          html`<div data-show="$cstep === 0">${actionRow(`data-on:click="${claudeStart}" data-attr:disabled="$cbusy"`, claude.loggedIn ? "Log in to Claude again" : "Log in to Claude")}</div>`,
          html`<div data-show="$cstep === 1" style="display:none" class="space-y-3 px-4 py-3">
            <p class="${k.small} ${k.mute}">Sign in on the page that opens, then paste the code it shows.</p>
            <a data-attr:href="$curl" target="_blank" rel="noopener" class="block ${k.small} font-medium ${k.accent}">Open Claude sign-in</a>
            <input id="claude-code" autocomplete="off" placeholder="Code" class="${INPUT}" />
            <button type="button" data-on:click="${claudeSend}" data-attr:disabled="$cbusy" class="cursor-pointer border-0 bg-transparent p-0 disabled:opacity-50">${button({ kind: "primary", label: "Submit code" })}</button>
          </div>`,
        ])}</div>
        <p data-show="$cerr" style="display:none" data-text="$cerr" class="px-4 pt-2 ${k.tiny} ${k.accent}"></p>
        <p data-show="$cok" style="display:none" data-text="$cok" class="px-4 pt-2 ${k.tiny} ${k.mute}"></p>
      </div>
      <div>
        ${group([
          html`<form method="POST" action="/_logout" class="m-0">${actionRow(`data-on:click="ravel.haptic('warning')"`, "Log out of this device", "submit")}</form>`,
          actionRow(`data-on:click="${logoutOthers}" data-attr:disabled="$othersbusy"`, "Log out of other devices"),
        ])}
        <p data-show="$othersdone" style="display:none" data-text="$othersdone" class="px-4 pt-2 ${k.tiny} ${k.mute}"></p>
      </div>
    </div>`;
};
